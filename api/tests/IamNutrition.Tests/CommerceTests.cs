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

/// <summary>Admin › sales: what Stripe confirmed, once each, Premium and the shop apart. Its own database, so the counts are exact.</summary>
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
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        async Task<JsonElement> View(int days = 30) => await admin.GetFromJsonAsync<JsonElement>($"/api/admin/commerce?days={days}");
        static int[] Journey(JsonElement v, string k) => new[] { "started", "finished", "purchases", "collectedCents", "refundedCents" }.Select(x => v.GetProperty(k).GetProperty(x).GetInt32()).ToArray();
        static int N(JsonElement v, string k) => v.GetProperty(k).GetInt32();

        var empty = await View();
        Assert.Equal([0, 0, 0, 0, 0], Journey(empty, "premium"));
        Assert.Equal(JsonValueKind.Null, empty.GetProperty("since").ValueKind);

        // A opens the payment page for two durations and pays the yearly plan (tax included, amounts shown before tax). Every notice comes twice.
        var (a, aCustomer, aId) = await MemberAsync();
        await DbAsync(async db =>
        {
            await Commerce.StartedAsync(db, "cs_a1", aId, false, "monthly", DateTimeOffset.UtcNow);
            await Commerce.StartedAsync(db, "cs_a2", aId, false, "yearly", DateTimeOffset.UtcNow);
            await Commerce.StartedAsync(db, "cs_a2", aId, false, "yearly", DateTimeOffset.UtcNow);
        });
        var sub = factory.Billing.AddSubscription(aCustomer, $"sub_{Guid.NewGuid():N}");
        await NoticeAsync("customer.subscription.created", Sub(sub), 2);
        await NoticeAsync("invoice.paid", Invoice("in_a1", aCustomer, 9197, "subscription_create", tax: 1198), 2);
        // B opens the page and leaves. A visitor buys at the shop, another leaves the cart; B buys in one click.
        var (_, bCustomer, bId) = await MemberAsync();
        await DbAsync(async db =>
        {
            await Commerce.StartedAsync(db, "cs_b", bId, false, "yearly", DateTimeOffset.UtcNow);
            await Commerce.StartedAsync(db, "cs_v1", null, true, null, DateTimeOffset.UtcNow);
            await Commerce.StartedAsync(db, "cs_v2", null, true, null, DateTimeOffset.UtcNow);
        });
        await NoticeAsync("checkout.session.completed", new { id = "cs_v1", @object = "checkout.session", mode = "payment", payment_status = "paid", amount_subtotal = 5000, amount_total = 6200, metadata = new Dictionary<string, string> { ["kind"] = "shop" } }, 2);
        await NoticeAsync("invoice.paid", Invoice("in_b1", bCustomer, 3000, "manual", shop: true));
        // A tester does everything: never counted. Nor is a customer who is not a member.
        var (_, tCustomer, tId) = await MemberAsync(tester: true);
        await DbAsync(db => Commerce.StartedAsync(db, "cs_t", tId, false, "yearly", DateTimeOffset.UtcNow));
        await NoticeAsync("customer.subscription.created", Sub(factory.Billing.AddSubscription(tCustomer, $"sub_{Guid.NewGuid():N}")));
        await NoticeAsync("invoice.paid", Invoice("in_t", tCustomer, 7999, "subscription_create"));
        await NoticeAsync("invoice.paid", Invoice("in_x", "cus_unknown", 7999, "subscription_create"));

        var v = await View();
        Assert.Equal([2, 1, 1, 7999, 0], Journey(v, "premium"));
        Assert.Equal([2, 1, 2, 9200, 0], Journey(v, "shop"));
        Assert.Equal("yearly", v.GetProperty("plans")[0].GetProperty("plan").GetString());
        Assert.Equal(1, N(v, "subscribers"));
        Assert.Equal(6.67m, v.GetProperty("mrr").GetDecimal());
        Assert.Equal(6.67m, (await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard")).GetProperty("premium").GetProperty("mrr").GetDecimal());

        // Renewal, plan change, two declined attempts of the same invoice.
        await NoticeAsync("invoice.paid", Invoice("in_a2", aCustomer, 7999, "subscription_cycle"), 2);
        await NoticeAsync("invoice.paid", Invoice("in_a3", aCustomer, 1000, "subscription_update"));
        await NoticeAsync("invoice.payment_failed", Invoice("in_a4", aCustomer, 0, "subscription_cycle", attempts: 1), 2);
        await NoticeAsync("invoice.payment_failed", Invoice("in_a4", aCustomer, 0, "subscription_cycle", attempts: 2));
        v = await View();
        Assert.Equal([2, 1, 1, 7999 + 7999 + 1000, 0], Journey(v, "premium"));
        Assert.Equal([1, 1, 2], new[] { N(v, "renewals"), N(v, "changes"), N(v, "failedPayments") });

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
}
