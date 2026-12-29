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

    private async Task NoticeAsync(string type, string id, string customer, string status)
    {
        var payload = JsonSerializer.Serialize(new
        {
            id = $"evt_{Guid.NewGuid():N}", @object = "event", api_version = "2025-01-01", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), type, livemode = false, pending_webhooks = 1,
            data = new { @object = new { id, @object = "subscription", customer, status, cancel_at_period_end = false, metadata = new Dictionary<string, string>() } },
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
        var res = await c.PostAsJsonAsync("/api/billing/checkout", new { plan = "yearly", elements = true });
        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
        Assert.Contains("Mets ta carte", await res.Content.ReadAsStringAsync());
        Assert.Contains(customer, factory.Billing.Closed); // payment pages left open in another tab are closed first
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
}
