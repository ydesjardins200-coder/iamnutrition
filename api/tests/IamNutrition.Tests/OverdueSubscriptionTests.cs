using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>A declined renewal, a second attempt to subscribe, late notices from Stripe: never two charges, never Premium by mistake.</summary>
public sealed class OverdueSubscriptionTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<(HttpClient Client, string Email, string Customer, Guid UserId)> MemberAsync()
    {
        var email = $"od{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var userId = await db.Users.Where(u => u.Email == email).Select(u => u.Id).SingleAsync();
        var customer = $"cus_{Guid.NewGuid():N}";
        db.Subscriptions.Add(new Subscription { UserId = userId, StripeCustomerId = customer });
        await db.SaveChangesAsync();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        return (c, email, customer, userId);
    }

    private Stripe.Subscription Add(string customer, string status)
    {
        var s = factory.Billing.AddSubscription(customer, $"sub_{Guid.NewGuid():N}");
        s.Status = status;
        return s;
    }

    private async Task NoticeAsync(string type, string id, string customer, string status, Guid? userId = null)
    {
        var payload = JsonSerializer.Serialize(new
        {
            id = $"evt_{Guid.NewGuid():N}", @object = "event", api_version = "2025-01-01", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), type, livemode = false, pending_webhooks = 1,
            data = new { @object = new { id, @object = "subscription", customer, status, cancel_at_period_end = false, metadata = userId is { } u ? new Dictionary<string, string> { ["userId"] = u.ToString() } : new() } },
        });
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var sig = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(ApiFactory.WebhookSecret), Encoding.UTF8.GetBytes($"{ts}.{payload}"))).ToLowerInvariant();
        var req = new HttpRequestMessage(HttpMethod.Post, "/api/billing/webhook") { Content = new StringContent(payload, Encoding.UTF8, "application/json") };
        req.Headers.Add("Stripe-Signature", $"t={ts},v1={sig}");
        (await factory.NewClient().SendAsync(req)).EnsureSuccessStatusCode();
    }

    private static Task<JsonElement> StatusAsync(HttpClient c) => c.GetFromJsonAsync<JsonElement>("/api/billing/status");

    [Theory]
    [InlineData("past_due")]
    [InlineData("unpaid")]
    public async Task A_declined_renewal_asks_for_the_card_and_never_opens_a_second_subscription(string unpaid)
    {
        var (c, _, customer, _) = await MemberAsync();
        // Our copy knows nothing yet: only Stripe says the subscription is overdue.
        var sub = Add(customer, unpaid);
        factory.Billing.AddPage(customer, "subscription");
        var res = await c.PostAsJsonAsync("/api/billing/checkout", new { plan = "yearly", elements = true });
        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        Assert.Contains("Mets ta carte", await res.Content.ReadAsStringAsync());
        Assert.Empty(factory.Billing.OpenPages(customer)); // payment pages left open in another tab are closed first
        Assert.Equal(HttpStatusCode.Conflict, (await c.PostAsJsonAsync("/api/billing/test/subscribe", new { plan = "yearly" })).StatusCode);

        var status = await StatusAsync(c);
        Assert.False(status.GetProperty("premium").GetBoolean());
        Assert.True(status.GetProperty("needsPayment").GetBoolean());

        // Paid after all: Premium is back, nothing left to ask.
        sub.Status = "active";
        await NoticeAsync("customer.subscription.updated", sub.Id, customer, "active");
        status = await StatusAsync(c);
        Assert.True(status.GetProperty("premium").GetBoolean());
        Assert.False(status.GetProperty("needsPayment").GetBoolean());
    }

    [Fact]
    public async Task A_payment_finished_in_another_tab_is_seen_even_before_stripes_notice()
    {
        var (c, _, customer, _) = await MemberAsync();
        Add(customer, "active");
        var res = await c.PostAsJsonAsync("/api/billing/checkout", new { plan = "monthly", elements = true });
        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        Assert.True((await StatusAsync(c)).GetProperty("premium").GetBoolean());
    }

    [Fact]
    public async Task An_old_notice_arriving_late_does_not_give_premium_back()
    {
        var (c, _, customer, _) = await MemberAsync();
        var sub = Add(customer, "active");
        await NoticeAsync("customer.subscription.created", sub.Id, customer, "active");
        sub.Status = "canceled";
        await NoticeAsync("customer.subscription.deleted", sub.Id, customer, "canceled");
        Assert.False((await StatusAsync(c)).GetProperty("premium").GetBoolean());
        await NoticeAsync("customer.subscription.updated", sub.Id, customer, "active"); // sent before the end, delivered after
        Assert.False((await StatusAsync(c)).GetProperty("premium").GetBoolean());
    }

    [Fact]
    public async Task An_unpaid_attempt_never_replaces_the_paid_subscription()
    {
        var (c, _, customer, _) = await MemberAsync();
        var paid = Add(customer, "active");
        await NoticeAsync("customer.subscription.created", paid.Id, customer, "active");
        foreach (var status in new[] { "incomplete", "past_due" })
        {
            var other = Add(customer, status);
            await NoticeAsync("customer.subscription.created", other.Id, customer, status);
            Assert.True((await StatusAsync(c)).GetProperty("premium").GetBoolean());
        }
    }

    [Fact]
    public async Task Ending_on_a_date_reads_as_a_cancellation()
    {
        var (c, _, customer, _) = await MemberAsync();
        var sub = Add(customer, "active");
        sub.CancelAt = DateTime.UtcNow.AddDays(20);
        await NoticeAsync("customer.subscription.updated", sub.Id, customer, "active");
        Assert.True((await StatusAsync(c)).GetProperty("cancelAtPeriodEnd").GetBoolean());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Deleting_an_account_ends_its_overdue_subscription_in_stripe_first(bool byAdmin)
    {
        var (c, _, customer, userId) = await MemberAsync();
        var sub = Add(customer, "past_due");
        await NoticeAsync("customer.subscription.updated", sub.Id, customer, "past_due");
        HttpResponseMessage res;
        if (byAdmin)
        {
            var admin = factory.NewClient();
            (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
            res = await admin.DeleteAsync($"/api/admin/members/{userId}");
        }
        else res = await c.SendAsync(new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "Password123" }) });
        Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
        Assert.Equal("canceled", sub.Status);
        using var scope = factory.Services.CreateScope();
        Assert.False(await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.AnyAsync(u => u.Id == userId));
    }

    private async Task<HttpResponseMessage> DeleteAsync(HttpClient c, Guid userId, bool byAdmin)
    {
        if (!byAdmin) return await c.SendAsync(new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "Password123" }) });
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        return await admin.DeleteAsync($"/api/admin/members/{userId}");
    }

    private async Task<T> DbAsync<T>(Func<AppDbContext, Task<T>> read)
    {
        using var scope = factory.Services.CreateScope();
        return await read(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    [Fact]
    public async Task Requests_at_the_same_time_leave_one_payment_page_and_the_shops_open()
    {
        var (c, _, customer, _) = await MemberAsync();
        factory.Billing.AddPage(customer, "payment");
        factory.Billing.AddPage(customer, "subscription");
        var all = await Task.WhenAll(Enumerable.Range(0, 5).Select(i => c.PostAsJsonAsync("/api/billing/checkout", new { plan = i % 2 == 0 ? "yearly" : "monthly", elements = true })));
        Assert.All(all, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        Assert.Single(factory.Billing.OpenPages(customer), p => p.Mode == "subscription");
        Assert.Single(factory.Billing.OpenPages(customer), p => p.Mode == "payment");
    }

    [Fact]
    public async Task No_payment_page_opens_when_the_others_could_not_be_closed()
    {
        var (c, _, customer, _) = await MemberAsync();
        factory.Billing.AddPage(customer, "subscription");
        factory.Billing.Down.Add((customer, "close"));
        Assert.Equal(HttpStatusCode.BadGateway, (await c.PostAsJsonAsync("/api/billing/checkout", new { plan = "yearly", elements = true })).StatusCode);
        Assert.Single(factory.Billing.OpenPages(customer));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task An_account_renewed_in_stripe_is_not_deleted_on_our_late_copy(bool byAdmin)
    {
        var (c, _, customer, userId) = await MemberAsync();
        var sub = Add(customer, "active");
        await NoticeAsync("customer.subscription.updated", sub.Id, customer, "active");
        // The period is over in our copy; Stripe renewed it and its notice is late.
        await DbAsync(db => db.Subscriptions.Where(x => x.UserId == userId).ExecuteUpdateAsync(x => x.SetProperty(y => y.CurrentPeriodEnd, DateTimeOffset.UtcNow.AddMinutes(-5))));
        Assert.Equal(HttpStatusCode.Conflict, (await DeleteAsync(c, userId, byAdmin)).StatusCode);
        Assert.Equal("active", sub.Status);
        Assert.True((await StatusAsync(c)).GetProperty("premium").GetBoolean()); // and our copy is now right

        // Set to end: the account can go.
        sub.CancelAtPeriodEnd = true;
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteAsync(c, userId, byAdmin)).StatusCode);
    }

    [Theory]
    [InlineData(false, "close")]
    [InlineData(false, "ongoing")]
    [InlineData(false, "void")]
    [InlineData(true, "close")]
    [InlineData(true, "ongoing")]
    [InlineData(true, "void")]
    public async Task Nothing_is_deleted_while_stripe_does_not_confirm(bool byAdmin, string step)
    {
        var (c, _, customer, userId) = await MemberAsync();
        Add(customer, "past_due");
        factory.Billing.AddPage(customer, "subscription");
        factory.Billing.Down.Add((customer, step));
        Assert.Equal(HttpStatusCode.BadGateway, (await DeleteAsync(c, userId, byAdmin)).StatusCode);
        Assert.True(await DbAsync(db => db.Users.AnyAsync(u => u.Id == userId)));
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/api/billing/status")).StatusCode); // still signed in

        // Stripe is back: everything is stopped, then the account goes.
        factory.Billing.Down.Remove((customer, step));
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteAsync(c, userId, byAdmin)).StatusCode);
        Assert.Empty(factory.Billing.OpenPages(customer));
        Assert.Contains(customer, factory.Billing.Voided);
        Assert.DoesNotContain(factory.Billing.Subscriptions.Values, x => x.CustomerId == customer && x.Status != "canceled");
    }

    [Fact]
    public async Task A_notice_after_the_account_was_deleted_brings_nothing_back()
    {
        var (c, _, customer, userId) = await MemberAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteAsync(c, userId, false)).StatusCode);
        var sub = Add(customer, "active");
        sub.Metadata = new() { ["userId"] = userId.ToString() };
        await NoticeAsync("customer.subscription.updated", sub.Id, customer, "active", userId);
        Assert.False(await DbAsync(db => db.Subscriptions.AnyAsync(x => x.StripeCustomerId == customer)));
    }

    [Fact]
    public async Task An_active_notice_about_a_subscription_stripe_no_longer_knows_is_ignored()
    {
        var (c, _, customer, _) = await MemberAsync();
        await NoticeAsync("customer.subscription.updated", $"sub_{Guid.NewGuid():N}", customer, "active");
        Assert.False((await StatusAsync(c)).GetProperty("premium").GetBoolean());
    }

    private async Task<HttpClient> AdminAsync()
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        return admin;
    }

    /// <summary>Starts the requests one after the other while the member's turn is taken, then lets them go: Postgres serves them in that order.</summary>
    private async Task<HttpResponseMessage[]> InOrderAsync(Guid userId, params Func<Task<HttpResponseMessage>>[] requests)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var turn = await MemberLock.TakeAsync(db, userId);
        var running = new List<Task<HttpResponseMessage>>();
        try
        {
            foreach (var start in requests)
            {
                running.Add(start());
                for (var i = 0; await WaitingAsync(db) < running.Count; i++)
                {
                    Assert.True(i < 200, "The request never asked for the member's turn.");
                    await Task.Delay(25);
                }
            }
        }
        finally { await turn!.DisposeAsync(); }
        return await Task.WhenAll(running);
    }

    // The tests of this class run one by one, on a database of their own: whoever waits is ours.
    private static Task<int> WaitingAsync(AppDbContext db) => db.Database.SqlQuery<int>(
        $"select count(*)::int as \"Value\" from pg_locks where locktype = 'advisory' and not granted and database = (select oid from pg_database where datname = current_database())").SingleAsync();

    private async Task<(HttpClient, string, Guid, Stripe.Subscription)> EndingAsync()
    {
        var (c, _, customer, userId) = await MemberAsync();
        var sub = Add(customer, "active");
        sub.CancelAtPeriodEnd = true;
        await NoticeAsync("customer.subscription.updated", sub.Id, customer, "active");
        return (c, customer, userId, sub);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task An_admin_resuming_while_the_account_is_deleted_never_brings_the_subscription_back(bool byAdmin)
    {
        var (c, _, userId, sub) = await EndingAsync();
        var admin = await AdminAsync();
        var r = await InOrderAsync(userId, () => DeleteAsync(c, userId, byAdmin), () => admin.PostAsJsonAsync($"/api/admin/members/{userId}/billing/resume", new { }));
        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.NotFound], r.Select(x => x.StatusCode));
        Assert.False(await DbAsync(db => db.Users.AnyAsync(u => u.Id == userId)));
        Assert.Equal("canceled", sub.Status);
        // Nor from a Stripe page left open: there is nothing left to resume.
        await Assert.ThrowsAsync<Stripe.StripeException>(() => factory.Billing.ResumeAsync(sub.Id));
    }

    [Fact]
    public async Task An_account_is_kept_when_its_subscription_was_resumed_just_before()
    {
        var (c, _, userId, sub) = await EndingAsync();
        var admin = await AdminAsync();
        var r = await InOrderAsync(userId, () => admin.PostAsJsonAsync($"/api/admin/members/{userId}/billing/resume", new { }), () => DeleteAsync(c, userId, false));
        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.Conflict], r.Select(x => x.StatusCode));
        Assert.Equal(("active", false), (sub.Status, sub.CancelAtPeriodEnd));
        Assert.True((await StatusAsync(c)).GetProperty("premium").GetBoolean());
    }

    [Fact]
    public async Task Cancelling_after_the_account_was_deleted_says_so_and_a_refund_still_goes_through()
    {
        var (c, customer, userId, sub) = await EndingAsync();
        var admin = await AdminAsync();
        factory.Billing.AddPayment(customer, "ch_gone_" + userId.ToString("N"), 7999);
        var r = await InOrderAsync(userId, () => DeleteAsync(c, userId, false),
            () => admin.PostAsJsonAsync($"/api/admin/members/{userId}/billing/cancel", new { now = true, reason = "Demande du membre" }),
            () => RefundAsync(admin, userId, "ch_gone_" + userId.ToString("N"), Guid.NewGuid()));
        Assert.Equal([HttpStatusCode.NoContent, HttpStatusCode.NotFound, HttpStatusCode.OK], r.Select(x => x.StatusCode));
        var refund = await r[2].Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(7999, refund.GetProperty("refundedCents").GetInt64());
        Assert.Equal(JsonValueKind.Null, refund.GetProperty("warning").ValueKind); // nothing left to cancel: nothing to warn about
        Assert.Equal("canceled", sub.Status);
    }

    private static Task<HttpResponseMessage> RefundAsync(HttpClient admin, Guid userId, string payment, Guid requestId) =>
        admin.PostAsJsonAsync($"/api/admin/members/{userId}/billing/refund", new { paymentId = payment, amountCents = (long?)null, reason = "Demande du membre", cancelNow = true, requestId });

    [Theory]
    [InlineData(true)] // the member's turn never came
    [InlineData(false)] // Stripe refused to end the subscription
    public async Task A_refund_that_went_through_is_never_answered_as_a_failure(bool busy)
    {
        var (_, _, customer, userId) = await MemberAsync();
        var sub = Add(customer, "active");
        await NoticeAsync("customer.subscription.updated", sub.Id, customer, "active");
        var (admin, payment) = (await AdminAsync(), "ch_" + Guid.NewGuid().ToString("N"));
        factory.Billing.AddPayment(customer, payment, 7999);
        HttpResponseMessage res;
        if (busy)
        {
            using var scope = factory.Services.CreateScope();
            await using var turn = await MemberLock.TakeAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(), userId);
            res = await RefundAsync(admin, userId, payment, Guid.NewGuid());
        }
        else
        {
            factory.Billing.Down.Add((customer, "cancel"));
            res = await RefundAsync(admin, userId, payment, Guid.NewGuid());
        }
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(7999, body.GetProperty("refundedCents").GetInt64());
        Assert.Contains("Le remboursement est fait : ne le refais pas", body.GetProperty("warning").GetString());
        Assert.Equal("active", sub.Status);
        // What is left to do is done with the other button.
        factory.Billing.Down.Remove((customer, "cancel"));
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsJsonAsync($"/api/admin/members/{userId}/billing/cancel", new { now = true, reason = "Demande du membre" })).StatusCode);
        Assert.Equal("canceled", sub.Status);
    }

    [Fact]
    public async Task A_first_payment_still_awaited_is_ended_with_the_account()
    {
        var (c, _, customer, userId) = await MemberAsync();
        var sub = Add(customer, "incomplete");
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteAsync(c, userId, false)).StatusCode);
        Assert.Equal("canceled", sub.Status);
    }
}
