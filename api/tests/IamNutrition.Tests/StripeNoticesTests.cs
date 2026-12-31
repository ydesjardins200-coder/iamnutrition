using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Email;
using IamNutrition.Api.Endpoints;
using IamNutrition.Api.Shop;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;

namespace IamNutrition.Tests;

/// <summary>Stripe's notices when they are delivered several times, at the same moment or late, and what a member keeps after cancelling.</summary>
public sealed class StripeNoticesTests : IClassFixture<ApiFactory>, IAsyncDisposable
{
    /// <summary>An email takes a moment to leave: long enough for the same notice to be handled a second time.</summary>
    private sealed class SlowEmail : IEmailService
    {
        public System.Collections.Concurrent.ConcurrentQueue<EmailMessage> Sent { get; } = new();
        public async Task<bool> SendAsync(EmailMessage message, CancellationToken ct = default) { await Task.Delay(200, ct); Sent.Enqueue(message); return true; }
    }

    private readonly ApiFactory _factory;
    private readonly SlowEmail _emails = new();
    private readonly WebApplicationFactory<Program> _app;

    public StripeNoticesTests(ApiFactory factory)
    {
        _factory = factory;
        _app = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s => { s.RemoveAll<IEmailService>(); s.AddSingleton<IEmailService>(_emails); }));
    }

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    private async Task<T> DbAsync<T>(Func<AppDbContext, Task<T>> work)
    {
        using var scope = _app.Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private async Task<(HttpClient Client, string Customer, Guid UserId)> MemberAsync()
    {
        var email = $"sn{Guid.NewGuid():N}@test.local";
        var c = _app.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        var customer = $"cus_{Guid.NewGuid():N}";
        var id = await DbAsync(async db =>
        {
            var user = await db.Users.SingleAsync(u => u.Email == email);
            db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = customer });
            await db.SaveChangesAsync();
            return user.Id;
        });
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        return (c, customer, id);
    }

    /// <summary>The member was brought by a pro, at 20 % on subscriptions and 10 % in the shop.</summary>
    private async Task ReferAsync(Guid member)
    {
        var (_, _, pro) = await MemberAsync();
        await DbAsync(async db =>
        {
            if (!await db.ReferralSettings.AnyAsync()) db.ReferralSettings.Add(new ReferralSettings());
            await db.SaveChangesAsync();
            await db.ReferralSettings.ExecuteUpdateAsync(x => x.SetProperty(s => s.SubscriptionRatePct, 20m).SetProperty(s => s.ShopRatePct, 10m));
            db.Referrals.Add(new Referral { UserId = member, ProUserId = pro });
            return await db.SaveChangesAsync();
        });
    }

    /// <summary>One notice of Stripe: the same event, with the same number, however many times it is delivered.</summary>
    private static string Notice(string type, object obj) => JsonSerializer.Serialize(new
    {
        id = $"evt_{Guid.NewGuid():N}", @object = "event", api_version = "2025-01-01", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(), type, livemode = false, pending_webhooks = 1, data = new { @object = obj },
    });

    private async Task<HttpStatusCode> DeliverAsync(string payload)
    {
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var sig = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(ApiFactory.WebhookSecret), Encoding.UTF8.GetBytes($"{ts}.{payload}"))).ToLowerInvariant();
        var req = new HttpRequestMessage(HttpMethod.Post, "/api/billing/webhook") { Content = new StringContent(payload, Encoding.UTF8, "application/json") };
        req.Headers.Add("Stripe-Signature", $"t={ts},v1={sig}");
        return (await _app.CreateClient().SendAsync(req)).StatusCode;
    }

    /// <summary>Six times at the same moment, then once more later.</summary>
    private async Task DeliverManyAsync(string payload)
    {
        Assert.All(await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => DeliverAsync(payload))), s => Assert.Equal(HttpStatusCode.OK, s));
        Assert.Equal(HttpStatusCode.OK, await DeliverAsync(payload));
    }

    private static object SubscriptionOf(Stripe.Subscription s) => new { id = s.Id, @object = "subscription", customer = s.CustomerId, status = s.Status, metadata = new Dictionary<string, string>() };

    private static object InvoiceOf(string id, string customer, string subscription) => new
    {
        id, @object = "invoice", customer, amount_paid = 7999, total = 7999, total_excluding_tax = 7999, subtotal = 7999, billing_reason = "subscription_create", metadata = new Dictionary<string, string>(),
        parent = new { type = "subscription_details", subscription_details = new { subscription } },
    };

    private static async Task<bool> PremiumAsync(HttpClient c) => (await c.GetFromJsonAsync<JsonElement>("/api/billing/status")).GetProperty("premium").GetBoolean();
    /// <summary>The rights themselves, not what the page says: a Premium route of the API.</summary>
    private static async Task<HttpStatusCode> PremiumRouteAsync(HttpClient c) => (await c.GetAsync("/api/journal/photo/status")).StatusCode;

    [Fact]
    public async Task A_payment_told_many_times_is_one_sale_and_one_commission()
    {
        var (c, customer, userId) = await MemberAsync();
        await ReferAsync(userId);
        var sub = _factory.Billing.AddSubscription(customer, $"sub_{Guid.NewGuid():N}");
        await DeliverManyAsync(Notice("customer.subscription.created", SubscriptionOf(sub)));
        var invoice = $"in_{Guid.NewGuid():N}";
        await DeliverManyAsync(Notice("invoice.paid", InvoiceOf(invoice, customer, sub.Id)));

        var sale = Assert.Single(await DbAsync(db => db.CommerceEvents.AsNoTracking().Where(e => e.UserId == userId).ToListAsync()));
        Assert.Equal((CommerceEvent.PremiumPurchase, 7999L), (sale.Name, sale.AmountCents));
        var earned = Assert.Single(await DbAsync(db => db.ReferralEarnings.AsNoTracking().Where(e => e.UserId == userId).ToListAsync()));
        Assert.Equal(1600, earned.CommissionCents);
        Assert.Single(await DbAsync(db => db.Subscriptions.AsNoTracking().Where(s => s.UserId == userId).ToListAsync()));
        Assert.True(await PremiumAsync(c));
    }

    [Fact]
    public async Task A_shop_order_told_many_times_at_once_is_confirmed_once()
    {
        var id = $"cs_test_{Guid.NewGuid():N}";
        var buyer = $"acheteur-{Guid.NewGuid():N}@exemple.com";
        _factory.Shop.Paid.Add(new ShopOrder(id, DateTimeOffset.UtcNow, null, "Julie Tremblay", buyer, new QuickAddress("Julie Tremblay", "12, rue des Érables", null, "Québec", "QC", "G1R 2B5", "CA"),
            [new OrderLine("Protéine", 2)], 11998, 1200, 1976, 15174, null, null, false));
        await DeliverManyAsync(Notice("checkout.session.completed", new { id, @object = "checkout.session", mode = "payment", payment_status = "paid", amount_subtotal = 11998, amount_total = 15174, metadata = new Dictionary<string, string> { ["kind"] = "shop" } }));
        Assert.Single(_emails.Sent, m => m.To == buyer);
        Assert.Single(await DbAsync(db => db.CommerceEvents.AsNoTracking().Where(e => e.Source == id).ToListAsync()));
    }

    [Fact]
    public async Task Cancelled_at_the_end_of_the_period_keeps_premium_until_then_and_no_longer()
    {
        var (c, customer, userId) = await MemberAsync();
        var sub = _factory.Billing.AddSubscription(customer, $"sub_{Guid.NewGuid():N}");
        await DeliverAsync(Notice("customer.subscription.created", SubscriptionOf(sub)));
        Assert.Equal(HttpStatusCode.OK, await PremiumRouteAsync(c));

        sub.CancelAtPeriodEnd = true;
        await DeliverManyAsync(Notice("customer.subscription.updated", SubscriptionOf(sub)));
        Assert.Equal(HttpStatusCode.OK, await PremiumRouteAsync(c)); // paid until then

        // The end is reached and Stripe's notice is late, or lost: the date alone is enough.
        await DbAsync(db => db.Subscriptions.Where(s => s.UserId == userId).ExecuteUpdateAsync(x => x.SetProperty(s => s.CurrentPeriodEnd, DateTimeOffset.UtcNow.AddSeconds(-1))));
        Assert.Equal(HttpStatusCode.Forbidden, await PremiumRouteAsync(c));

        sub.Status = "canceled";
        await DeliverManyAsync(Notice("customer.subscription.deleted", SubscriptionOf(sub)));
        Assert.False(await PremiumAsync(c));
        var facts = await DbAsync(db => db.CommerceEvents.AsNoTracking().Where(e => e.UserId == userId).OrderBy(e => e.At).Select(e => e.Name).ToListAsync());
        Assert.Equal([CommerceEvent.Cancelled, CommerceEvent.Expired], facts); // each told seven times, each counted once
    }

    [Fact]
    public async Task Cancelled_at_once_ends_the_rights_at_the_next_request_and_a_new_payment_brings_them_back()
    {
        var (c, customer, _) = await MemberAsync();
        var sub = _factory.Billing.AddSubscription(customer, $"sub_{Guid.NewGuid():N}");
        var created = Notice("customer.subscription.created", SubscriptionOf(sub));
        await DeliverAsync(created);
        Assert.Equal(HttpStatusCode.OK, await PremiumRouteAsync(c));

        // Same session, no new sign-in: the rights are read at each request.
        sub.Status = "canceled";
        var ended = Notice("customer.subscription.deleted", SubscriptionOf(sub));
        await Task.WhenAll(DeliverAsync(ended), DeliverAsync(created), DeliverAsync(ended), DeliverAsync(created)); // the old notice comes back at the same moment
        Assert.Equal(HttpStatusCode.Forbidden, await PremiumRouteAsync(c));

        // Subscribed again: the late end of the old subscription does not take the new one away.
        var again = _factory.Billing.AddSubscription(customer, $"sub_{Guid.NewGuid():N}");
        await DeliverAsync(Notice("customer.subscription.created", SubscriptionOf(again)));
        await DeliverManyAsync(ended);
        Assert.Equal(HttpStatusCode.OK, await PremiumRouteAsync(c));
    }

    /// <summary>The database refuses one save for a reason that has nothing to do with a repeated notice.</summary>
    private sealed class RefuseSave : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData e, InterceptionResult<int> r, CancellationToken ct = default) =>
            throw new DbUpdateException("connexion perdue", new NpgsqlException("connexion perdue"));
    }

    [Fact]
    public async Task A_commission_the_database_could_not_write_is_not_taken_for_a_repeat()
    {
        var (_, customer, userId) = await MemberAsync();
        await ReferAsync(userId);
        var invoice = $"in_{Guid.NewGuid():N}";
        await using (var broken = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(_factory.ConnectionString).AddInterceptors(new RefuseSave()).Options))
            // Thrown, so that the webhook answers an error and Stripe sends its notice again. Swallowed, the pro would never be paid.
            await Assert.ThrowsAsync<DbUpdateException>(() => ReferralEndpoints.RecordAsync(broken, customer, ReferralKind.Subscription, invoice, 7999, DateTimeOffset.UtcNow));
        await DbAsync(async db => { await ReferralEndpoints.RecordAsync(db, customer, ReferralKind.Subscription, invoice, 7999, DateTimeOffset.UtcNow); return 0; });
        Assert.Equal(1600, (await DbAsync(db => db.ReferralEarnings.AsNoTracking().SingleAsync(e => e.SourceId == invoice))).CommissionCents);
    }
}
