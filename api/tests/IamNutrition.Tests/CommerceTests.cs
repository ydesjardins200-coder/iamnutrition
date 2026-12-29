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

/// <summary>Admin › sales: what Stripe confirmed, once each, Premium and the shop apart. Its own database; each test looks at what it changed.</summary>
public sealed class CommerceTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<(HttpClient Client, string Customer, Guid UserId)> MemberAsync(bool tester = false)
    {
        var email = $"ce{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = await db.Users.SingleAsync(u => u.Email == email);
        user.IsTester = tester;
        var customer = $"cus_{Guid.NewGuid():N}";
        db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = customer });
        await db.SaveChangesAsync();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        return (c, customer, user.Id);
    }

    private async Task DbAsync(Func<AppDbContext, Task> work)
    {
        using var scope = factory.Services.CreateScope();
        await work(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private static Task Start(AppDbContext db, string id, Guid? userId, bool shop, string? plan) =>
        Commerce.StartedAsync(db, id, false, userId, shop, plan, DateTimeOffset.UtcNow, Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance);

    private async Task<HttpClient> AdminAsync()
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        return admin;
    }

    private static int[] Journey(JsonElement v, string k) => new[] { "started", "finished", "purchases", "collectedCents", "refundedCents", "failed" }.Select(x => v.GetProperty(k).GetProperty(x).GetInt32()).ToArray();
    /// <summary>What changed between two looks: the tests of this class share a database.</summary>
    private static int[] Change(JsonElement a, JsonElement b, string k) => Journey(b, k).Zip(Journey(a, k), (x, y) => x - y).ToArray();
    private static Task<JsonElement> ViewAsync(HttpClient admin, int days = 30) => admin.GetFromJsonAsync<JsonElement>($"/api/admin/commerce?days={days}");

    private async Task NoticeAsync(string type, object obj, int times = 1)
    {
        var payload = JsonSerializer.Serialize(new { id = $"evt_{Guid.NewGuid():N}", @object = "event", api_version = "2025-01-01", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), type, livemode = false, pending_webhooks = 1, data = new { @object = obj } });
        for (var n = 0; n < times; n++)
        {
            var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            var sig = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(ApiFactory.WebhookSecret), Encoding.UTF8.GetBytes($"{ts}.{payload}"))).ToLowerInvariant();
            var req = new HttpRequestMessage(HttpMethod.Post, "/api/billing/webhook") { Content = new StringContent(payload, Encoding.UTF8, "application/json") };
            req.Headers.Add("Stripe-Signature", $"t={ts},v1={sig}");
            (await factory.NewClient().SendAsync(req)).EnsureSuccessStatusCode();
        }
    }

    private static object Invoice(string id, string customer, long paid, string reason, long tax = 0, bool shop = false, int attempts = 1) => new
    {
        id, @object = "invoice", customer, amount_paid = paid, total = paid, total_excluding_tax = paid - tax, subtotal = paid - tax, billing_reason = reason, attempt_count = attempts,
        metadata = shop ? new Dictionary<string, string> { ["kind"] = "shop" } : new Dictionary<string, string>(),
        lines = new { @object = "list", data = new[] { new { id = "il_1", @object = "line_item", amount = paid - tax, pricing = new { type = "price_details", price_details = new { price = "price_yearly_test", product = "prod_1" } } } } },
    };

    private static object Sub(Stripe.Subscription s) => new { id = s.Id, @object = "subscription", customer = s.CustomerId, status = s.Status, metadata = new Dictionary<string, string>() };

    [Fact]
    public async Task Each_fact_counts_once_premium_and_shop_apart_testers_out()
    {
        await DbAsync(db => db.CommerceEvents.ExecuteDeleteAsync());
        await DbAsync(db => db.Subscriptions.ExecuteDeleteAsync());
        var admin = await AdminAsync();
        async Task<JsonElement> View(int days = 30) => await ViewAsync(admin, days);
        static int N(JsonElement v, string k) => v.GetProperty(k).GetInt32();

        var empty = await View();
        Assert.Equal([0, 0, 0, 0, 0, 0], Journey(empty, "premium"));
        Assert.Equal(JsonValueKind.Null, empty.GetProperty("since").ValueKind);

        // A opens the payment page for two durations and pays the yearly plan (tax included, amounts shown before tax). Every notice comes twice.
        var (a, aCustomer, aId) = await MemberAsync();
        await DbAsync(async db =>
        {
            await Start(db, "cs_a1", aId, false, "monthly");
            await Start(db, "cs_a2", aId, false, "yearly");
            await Start(db, "cs_a2", aId, false, "yearly");
        });
        var sub = factory.Billing.AddSubscription(aCustomer, $"sub_{Guid.NewGuid():N}");
        await NoticeAsync("customer.subscription.created", Sub(sub), 2);
        await NoticeAsync("invoice.paid", Invoice("in_a1", aCustomer, 9197, "subscription_create", tax: 1198), 2);
        // B opens the page and leaves. A visitor buys at the shop, another leaves the cart; B buys in one click.
        var (_, bCustomer, bId) = await MemberAsync();
        await DbAsync(async db =>
        {
            await Start(db, "cs_b", bId, false, "yearly");
            await Start(db, "cs_v1", null, true, null);
            await Start(db, "cs_v2", null, true, null);
        });
        await NoticeAsync("checkout.session.completed", new { id = "cs_v1", @object = "checkout.session", mode = "payment", payment_status = "paid", amount_subtotal = 5000, amount_total = 6200, metadata = new Dictionary<string, string> { ["kind"] = "shop" } }, 2);
        await NoticeAsync("invoice.paid", Invoice("in_b1", bCustomer, 3000, "manual", shop: true));
        // A tester does everything: never counted. Nor is a customer who is not a member.
        var (_, tCustomer, tId) = await MemberAsync(tester: true);
        await DbAsync(db => Start(db, "cs_t", tId, false, "yearly"));
        await NoticeAsync("customer.subscription.created", Sub(factory.Billing.AddSubscription(tCustomer, $"sub_{Guid.NewGuid():N}")));
        await NoticeAsync("invoice.paid", Invoice("in_t", tCustomer, 7999, "subscription_create"));
        await NoticeAsync("invoice.paid", Invoice("in_x", "cus_unknown", 7999, "subscription_create"));

        var v = await View();
        Assert.Equal([2, 1, 1, 7999, 0, 0], Journey(v, "premium"));
        Assert.Equal([2, 1, 2, 9200, 0, 0], Journey(v, "shop"));
        Assert.Equal("yearly", v.GetProperty("plans")[0].GetProperty("plan").GetString());
        Assert.Equal(1, N(v, "subscribers"));
        Assert.Equal(6.67m, v.GetProperty("mrr").GetDecimal());
        Assert.Equal(79.99m, v.GetProperty("arr").GetDecimal()); // from the exact monthly value, not the rounded one
        Assert.Equal(6.67m, (await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard")).GetProperty("premium").GetProperty("mrr").GetDecimal());

        // Renewal, plan change, two declined attempts of the same invoice.
        await NoticeAsync("invoice.paid", Invoice("in_a2", aCustomer, 7999, "subscription_cycle"), 2);
        await NoticeAsync("invoice.paid", Invoice("in_a3", aCustomer, 1000, "subscription_update"));
        await NoticeAsync("invoice.payment_failed", Invoice("in_a4", aCustomer, 0, "subscription_cycle", attempts: 1), 2);
        await NoticeAsync("invoice.payment_failed", Invoice("in_a4", aCustomer, 0, "subscription_cycle", attempts: 2));
        v = await View();
        Assert.Equal([2, 1, 1, 7999 + 7999 + 1000, 0, 2], Journey(v, "premium"));
        Assert.Equal([1, 1], new[] { N(v, "renewals"), N(v, "changes") });

        // A refund in two parts, then a part that fails after all. The tax part is left out.
        factory.Billing.AddPayment(aCustomer, "ch_a1", 9197);
        factory.Billing.Sources["ch_a1"] = "in_a1";
        object charge = new { id = "ch_a1", @object = "charge", customer = aCustomer };
        factory.Billing.SetRefunded("ch_a1", 4000);
        await NoticeAsync("charge.refunded", charge, 2);
        factory.Billing.SetRefunded("ch_a1", 9197);
        await NoticeAsync("charge.refunded", charge, 2);
        Assert.Equal(7999, Journey(await View(), "premium")[4]);
        factory.Billing.SetRefunded("ch_a1", 0);
        await NoticeAsync("refund.failed", new { id = "re_1", @object = "refund", charge = "ch_a1" }, 2);
        Assert.Equal(0, Journey(await View(), "premium")[4]);

        // Asked to stop, changed their mind, stopped again, over.
        foreach (var ending in new[] { true, false, true })
        {
            sub.CancelAtPeriodEnd = ending;
            await NoticeAsync("customer.subscription.updated", Sub(sub), 2);
        }
        sub.Status = "canceled";
        await NoticeAsync("customer.subscription.deleted", Sub(sub), 2);
        v = await View();
        Assert.Equal([2, 1, 1, 0], new[] { N(v, "cancellations"), N(v, "reactivations"), N(v, "expirations"), N(v, "subscribers") });

        // The person leaves, the amounts stay without them.
        (await a.SendAsync(new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "Password123" }) })).EnsureSuccessStatusCode();
        await DbAsync(async db => Assert.Equal(0, await db.CommerceEvents.CountAsync(e => e.UserId == aId)));
        Assert.Equal(7999 + 7999 + 1000, Journey(await View(), "premium")[3]);

        // The period, and who may look.
        await DbAsync(db => db.CommerceEvents.ExecuteUpdateAsync(x => x.SetProperty(e => e.At, DateTimeOffset.UtcNow.AddDays(-10))));
        Assert.Equal(0, Journey(await View(7), "premium")[3]);
        Assert.Equal(7999 + 7999 + 1000, Journey(await View(90), "premium")[3]);
        Assert.Equal(HttpStatusCode.Forbidden, (await (await MemberAsync()).Client.GetAsync("/api/admin/commerce")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync("/api/admin/commerce")).StatusCode);
    }

    private static object Charge(string id, string customer) => new { id, @object = "charge", customer };
    private void Refunded(string payment, string source, string customer, long amount, long refunded)
    {
        factory.Billing.AddPayment(customer, payment, amount);
        factory.Billing.Sources[payment] = source;
        factory.Billing.SetRefunded(payment, refunded);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task A_refund_told_before_its_sale_counts_the_same(bool shop)
    {
        var admin = await AdminAsync();
        var (_, customer, _) = await MemberAsync();
        var (tag, k) = (Guid.NewGuid().ToString("N")[..8], shop ? "shop" : "premium");
        var source = (shop ? "cs_" : "in_") + tag;
        async Task Sale()
        {
            if (shop) await NoticeAsync("checkout.session.completed", new { id = source, @object = "checkout.session", mode = "payment", payment_status = "paid", customer, amount_subtotal = 8000, amount_total = 9197, total_details = new { amount_tax = 1198 }, metadata = new Dictionary<string, string> { ["kind"] = "shop" } });
            else await NoticeAsync("invoice.paid", Invoice(source, customer, 9197, "subscription_create", tax: 1198));
        }
        Refunded("ch_" + tag, source, customer, 9197, 3000);
        var before = await ViewAsync(admin);
        await NoticeAsync("charge.refunded", Charge("ch_" + tag, customer));
        Assert.All(new[] { "premium", "shop" }, j => Assert.Equal(new int[6], Change(before, ViewAsync(admin).Result, j))); // no money back without the money
        await Sale();
        await Sale();
        factory.Billing.SetRefunded("ch_" + tag, 9197);
        await NoticeAsync("charge.refunded", Charge("ch_" + tag, customer));
        var after = await ViewAsync(admin);
        Assert.Equal([0, 0, 1, 7999, 7999, 0], Change(before, after, k));
        Assert.Equal(new int[6], Change(before, after, shop ? "premium" : "shop"));
    }

    [Fact]
    public async Task A_refund_read_early_and_written_late_does_not_undo_the_next_one()
    {
        var admin = await AdminAsync();
        var (_, customer, _) = await MemberAsync();
        var tag = Guid.NewGuid().ToString("N")[..8];
        var before = await ViewAsync(admin);
        await NoticeAsync("invoice.paid", Invoice("in_" + tag, customer, 9197, "subscription_create", tax: 1198));
        Refunded("ch_" + tag, "in_" + tag, customer, 9197, 1000);
        // The first notice reads 1000, then is slow. Meanwhile a second refund brings the total to 2000 and its notice is handled.
        var read = new TaskCompletionSource();
        factory.Billing.AfterRead = async row => { if (row.Id == "ch_" + tag && row.RefundedCents == 1000) { read.TrySetResult(); await Task.Delay(700); } };
        try
        {
            var slow = NoticeAsync("charge.refunded", Charge("ch_" + tag, customer));
            await read.Task;
            factory.Billing.SetRefunded("ch_" + tag, 2000);
            await Task.WhenAll(slow, NoticeAsync("charge.refunded", Charge("ch_" + tag, customer)));
        }
        finally { factory.Billing.AfterRead = null; }
        await DbAsync(async db => Assert.Equal(2000, await db.CommerceEvents.Where(e => e.Payment == "ch_" + tag).SumAsync(e => e.AmountCents)));
    }

    [Fact]
    public async Task Refunds_in_many_parts_give_back_exactly_the_tax()
    {
        var admin = await AdminAsync();
        var (_, customer, _) = await MemberAsync();
        var tag = Guid.NewGuid().ToString("N")[..8];
        var before = await ViewAsync(admin);
        await NoticeAsync("invoice.paid", Invoice("in_" + tag, customer, 9197, "subscription_create", tax: 1198));
        Refunded("ch_" + tag, "in_" + tag, customer, 9197, 0);
        foreach (var total in new long[] { 333, 1000, 2111, 4444, 5555, 7777, 9197 })
        {
            factory.Billing.SetRefunded("ch_" + tag, total);
            await NoticeAsync("charge.refunded", Charge("ch_" + tag, customer));
        }
        Assert.Equal([0, 0, 1, 7999, 7999, 0], Change(before, await ViewAsync(admin), "premium"));
        await DbAsync(async db => Assert.Equal(1198, await db.CommerceEvents.Where(e => e.Payment == "ch_" + tag).SumAsync(e => e.TaxCents)));
    }

    [Fact]
    public async Task Only_what_an_invoice_says_it_is()
    {
        var admin = await AdminAsync();
        var (_, customer, _) = await MemberAsync();
        var tag = Guid.NewGuid().ToString("N")[..8];
        var before = await ViewAsync(admin);
        // Made by hand in the dashboard for a known customer: neither Premium nor the shop, paid or not.
        await NoticeAsync("invoice.paid", Invoice("in_m" + tag, customer, 5000, "manual"));
        await NoticeAsync("invoice.payment_failed", Invoice("in_m2" + tag, customer, 0, "manual"));
        // A one-click order declined belongs to the shop.
        await NoticeAsync("invoice.payment_failed", Invoice("in_q" + tag, customer, 0, "manual", shop: true));
        var after = await ViewAsync(admin);
        Assert.Equal(new int[6], Change(before, after, "premium"));
        Assert.Equal([0, 0, 0, 0, 0, 1], Change(before, after, "shop"));
    }

    [Fact]
    public async Task A_one_click_order_is_not_the_cart_left_the_day_before()
    {
        var admin = await AdminAsync();
        var (_, customer, id) = await MemberAsync();
        var tag = Guid.NewGuid().ToString("N")[..8];
        var before = await ViewAsync(admin);
        await DbAsync(db => Start(db, "cs_l" + tag, id, true, null));
        await NoticeAsync("invoice.paid", Invoice("in_c" + tag, customer, 3000, "manual", shop: true));
        Assert.Equal([1, 0, 1, 3000, 0, 0], Change(before, await ViewAsync(admin), "shop"));
    }

    [Fact]
    public async Task A_pros_purchases_stay_out_after_their_account_is_gone()
    {
        var admin = await AdminAsync();
        var (_, customer, id) = await MemberAsync();
        await DbAsync(async db =>
        {
            var role = await db.Roles.SingleAsync(r => r.Name == "pro");
            db.UserRoles.Add(new() { UserId = id, RoleId = role.Id });
            await db.SaveChangesAsync();
        });
        var before = await ViewAsync(admin);
        await NoticeAsync("invoice.paid", Invoice($"in_{Guid.NewGuid():N}", customer, 7999, "subscription_create"));
        Assert.Equal(new int[6], Change(before, await ViewAsync(admin), "premium"));
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/members/{id}")).StatusCode);
        Assert.Equal(new int[6], Change(before, await ViewAsync(admin), "premium"));
    }

    [Fact]
    public async Task Going_live_leaves_the_sandbox_behind()
    {
        var (_, customer, id) = await MemberAsync();
        await DbAsync(db => Start(db, $"cs_{Guid.NewGuid():N}", id, false, "yearly"));
        await NoticeAsync("customer.subscription.created", Sub(factory.Billing.AddSubscription(customer, $"sub_{Guid.NewGuid():N}")));
        await NoticeAsync("invoice.paid", Invoice($"in_{Guid.NewGuid():N}", customer, 7999, "subscription_create"));
        Assert.True((await ViewAsync(await AdminAsync())).GetProperty("mrr").GetDecimal() > 0);

        // The same database, with a live key.
        using var live = factory.WithWebHostBuilder(b => b.UseSetting("Stripe:SecretKey", "sk_live_fake_never_called"));
        var admin = live.CreateClient(new() { BaseAddress = new Uri("https://localhost") });
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        var v = await ViewAsync(admin);
        Assert.False(v.GetProperty("testMode").GetBoolean());
        Assert.Equal(JsonValueKind.Null, v.GetProperty("since").ValueKind);
        Assert.Equal(0, v.GetProperty("mrr").GetDecimal());
        Assert.Equal(new int[6], Journey(v, "premium"));
        Assert.Equal(new int[6], Journey(v, "shop"));
        Assert.Equal(0, (await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard")).GetProperty("premium").GetProperty("mrr").GetDecimal());
        Assert.Equal(0, (await admin.GetFromJsonAsync<JsonElement>("/api/admin/funnel?days=30")).GetProperty("checkout").GetInt32());
    }

    [Fact]
    public async Task Churn_is_out_of_all_the_subscriptions_that_ran_and_tells_why_they_ended()
    {
        await DbAsync(db => db.CommerceEvents.ExecuteDeleteAsync());
        await DbAsync(db => db.Subscriptions.ExecuteDeleteAsync());
        var admin = await AdminAsync();
        async Task<JsonElement> Churn(int days = 30) => (await ViewAsync(admin, days)).GetProperty("churn");
        static string Read(JsonElement c) => $"{c.GetProperty("ended").GetInt32()} {c.GetProperty("asked").GetInt32()} {c.GetProperty("rate")}";
        static string Yearly(JsonElement c) { var p = c.GetProperty("plans").EnumerateArray().Single(x => x.GetProperty("plan").GetString() == "yearly"); return $"{p.GetProperty("ended").GetInt32()}/{p.GetProperty("running").GetInt32()}"; }
        Assert.Equal("0 0 ", Read(await Churn()));

        async Task<(HttpClient, Guid, Stripe.Subscription)> PayingAsync(bool tester = false)
        {
            var (c, customer, id) = await MemberAsync(tester);
            var s = factory.Billing.AddSubscription(customer, $"sub_{Guid.NewGuid():N}");
            await NoticeAsync("customer.subscription.created", Sub(s));
            await NoticeAsync("invoice.paid", Invoice($"in_{Guid.NewGuid():N}", customer, 7999, "subscription_create"));
            return (c, id, s);
        }
        async Task Change(Stripe.Subscription s, string status, bool ending) { s.Status = status; s.CancelAtPeriodEnd = ending; await NoticeAsync("customer.subscription.updated", Sub(s)); }

        var (_, _, asks) = await PayingAsync();
        var (_, _, unpaid) = await PayingAsync();
        var (leaves, _, gone) = await PayingAsync();
        var (_, _, stays) = await PayingAsync();
        var (_, _, tester) = await PayingAsync(tester: true);
        Assert.Equal(("0 0 0", "0/4"), (Read(await Churn()), Yearly(await Churn())));

        // Asked to stop, still running: not lost yet. Then its period ends.
        await Change(asks, "active", true);
        Assert.Equal("0 0 0", Read(await Churn()));
        await Change(asks, "canceled", false);
        Assert.Equal("1 1 25", Read(await Churn()));
        // Had asked, changed their mind, then the card was declined for good: not asked.
        await Change(unpaid, "active", true);
        await Change(unpaid, "active", false);
        await Change(unpaid, "canceled", false);
        Assert.Equal("2 1 50", Read(await Churn()));
        // The account is deleted after asking to stop: still counted, with its plan, without the person.
        await Change(gone, "active", true);
        Assert.Equal(HttpStatusCode.NoContent, (await leaves.SendAsync(new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "Password123" }) })).StatusCode);
        await Change(tester, "canceled", false); // never counted
        var c = await Churn();
        Assert.Equal(("3 2 75", "3/1"), (Read(c), Yearly(c)));
        Assert.Equal("active", stays.Status);

        // Ended before the period, though asked within the records: out.
        await DbAsync(db => db.CommerceEvents.Where(e => e.Source == asks.Id).ExecuteUpdateAsync(x => x.SetProperty(e => e.At, DateTimeOffset.UtcNow.AddDays(-20))));
        Assert.Equal("2 1 66.7", Read(await Churn(7)));
        Assert.Equal("3 2 75", Read(await Churn(30)));
    }
}
