using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Stripe;

namespace IamNutrition.Tests;

/// <summary>Runs only when STRIPE_SANDBOX_KEY holds a test key (GitHub secret of the same name). Skipped, and said so, everywhere else.</summary>
public sealed class SandboxFactAttribute : FactAttribute
{
    public static string? Key => Environment.GetEnvironmentVariable("STRIPE_SANDBOX_KEY") is { Length: > 0 } k ? k.Trim() : null;
    public SandboxFactAttribute() { if (Key is null) Skip = "STRIPE_SANDBOX_KEY is not set: nothing was checked against Stripe."; }
}

/// <summary>
/// The whole path, from our API to the real Stripe sandbox: deleting an account, resuming, refunding. A live key is refused before any call.
/// The customers made here carry no userId and no email, so the site's own webhook ignores them; they are deleted at the end.
/// </summary>
public sealed class StripeSandboxTests(ApiFactory factory) : IClassFixture<ApiFactory>, IAsyncLifetime
{
    /// <summary>"IAM nutrition sandbox" (docs/BACKLOG.md, section 4). An account number is not a secret.</summary>
    private const string Sandbox = "acct_1Ujey1BMJMjRnKuv";
    private readonly List<string> _customers = [];
    private readonly List<string> _clocks = [];
    private StripeClient _stripe = null!;
    private WebApplicationFactory<Program> _app = null!;
    private string _price = "";

    public async Task InitializeAsync()
    {
        if (SandboxFactAttribute.Key is not { } key) return;
        if (!key.StartsWith("sk_test_") && !key.StartsWith("rk_test_")) throw new InvalidOperationException("STRIPE_SANDBOX_KEY must be a test key. Nothing was sent to Stripe.");
        var client = new StripeClient(key);
        // Reading only. A test key of another business would create things in the wrong place (it happened on 29 December 2026).
        var account = (await new AccountService(client).GetSelfAsync()).Id;
        if (account != Sandbox) throw new InvalidOperationException($"STRIPE_SANDBOX_KEY opens {account}, not the sandbox of I AM NUTRITION ({Sandbox}). Nothing was created.");
        _stripe = client;
        _app = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s =>
        {
            s.RemoveAll<IBillingGateway>();
            s.AddSingleton<IBillingGateway>(new StripeBillingGateway(_stripe));
        }));
        _price = await PriceAsync();
    }

    public async Task DisposeAsync()
    {
        if (_stripe is null) return;
        // Deleting a clock deletes its customers; deleting a customer ends its subscriptions.
        foreach (var c in _clocks) await new Stripe.TestHelpers.TestClockService(_stripe).DeleteAsync(c);
        foreach (var c in _customers) await new CustomerService(_stripe).DeleteAsync(c);
        await _app.DisposeAsync();
    }

    /// <summary>One price for these tests, made the first time and used again: the real ones can change without breaking this, and nothing piles up in the sandbox.</summary>
    private async Task<string> PriceAsync()
    {
        const string key = "iam_essai_automatique";
        var prices = new PriceService(_stripe);
        async Task<string?> Find() => (await prices.ListAsync(new PriceListOptions { LookupKeys = [key], Active = true })).Data.FirstOrDefault()?.Id;
        if (await Find() is { } id) return id;
        try
        {
            return (await prices.CreateAsync(new PriceCreateOptions
            {
                Currency = "cad", UnitAmount = 999, LookupKey = key, Recurring = new() { Interval = "month" }, ProductData = new() { Name = "Essai automatique (à ignorer)" },
            })).Id;
        }
        catch (StripeException) when (Find().Result is not null) { return (await Find())!; } // another run made it a moment before
    }

    private sealed record Member(HttpClient Client, HttpClient Admin, Guid UserId, string Customer, string Subscription);

    /// <summary>A member of ours, with a real customer and a real subscription paid by Stripe's test card.</summary>
    private async Task<Member> MemberAsync(bool ending, string? clock = null)
    {
        var customer = await new CustomerService(_stripe).CreateAsync(new CustomerCreateOptions
        {
            Name = "Essai automatique", TestClock = clock, PaymentMethod = "pm_card_visa", InvoiceSettings = new() { DefaultPaymentMethod = "pm_card_visa" },
        });
        if (clock is null) _customers.Add(customer.Id);
        var sub = await new SubscriptionService(_stripe).CreateAsync(new SubscriptionCreateOptions { Customer = customer.Id, Items = [new() { Price = _price }], CancelAtPeriodEnd = ending });
        Assert.Equal("active", sub.Status);

        var email = $"sb{Guid.NewGuid():N}@test.local";
        var c = Client();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using var scope = _app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var userId = await db.Users.Where(u => u.Email == email).Select(u => u.Id).SingleAsync();
        db.Subscriptions.Add(new IamNutrition.Api.Data.Subscription
        {
            UserId = userId, StripeCustomerId = customer.Id, StripeSubscriptionId = sub.Id, Status = "active", CancelAtPeriodEnd = ending, CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(20),
        });
        await db.SaveChangesAsync();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        var admin = Client();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        return new(c, admin, userId, customer.Id, sub.Id);
    }

    private HttpClient Client() => _app.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
    private Task<Stripe.Subscription> AtStripeAsync(string id) => new SubscriptionService(_stripe).GetAsync(id);
    private static Task<HttpResponseMessage> DeleteAsync(Member m) =>
        m.Client.SendAsync(new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "Password123" }) });
    private static Task<HttpResponseMessage> ResumeAsync(Member m) => m.Admin.PostAsJsonAsync($"/api/admin/members/{m.UserId}/billing/resume", new { });

    private async Task<bool> ExistsAsync(Guid userId)
    {
        using var scope = _app.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.AnyAsync(u => u.Id == userId);
    }

    [SandboxFact]
    public async Task A_deleted_account_leaves_nothing_to_resume_at_stripe()
    {
        var m = await MemberAsync(ending: true);
        Assert.Equal(HttpStatusCode.NoContent, (await DeleteAsync(m)).StatusCode);
        Assert.Equal("canceled", (await AtStripeAsync(m.Subscription)).Status);
        Assert.Equal(HttpStatusCode.NotFound, (await ResumeAsync(m)).StatusCode);
        // What a Stripe page left open would ask for: Stripe itself refuses.
        await Assert.ThrowsAsync<StripeException>(() => new SubscriptionService(_stripe).UpdateAsync(m.Subscription, new SubscriptionUpdateOptions { CancelAtPeriodEnd = false }));
    }

    [SandboxFact]
    public async Task Deleting_and_resuming_at_the_same_time_never_leaves_a_subscription_without_an_account()
    {
        for (var i = 0; i < 3; i++)
        {
            var m = await MemberAsync(ending: true);
            var delete = i % 2 == 0 ? DeleteAsync(m) : null;
            var resume = ResumeAsync(m);
            await Task.WhenAll(delete ??= DeleteAsync(m), resume);
            var status = (await AtStripeAsync(m.Subscription)).Status;
            // Either one may come first. What may never happen: the account gone and the subscription running.
            if (await ExistsAsync(m.UserId)) Assert.Equal((HttpStatusCode.Conflict, "active"), ((await delete).StatusCode, status));
            else Assert.Equal((HttpStatusCode.NoContent, "canceled"), ((await delete).StatusCode, status));
        }
    }

    [SandboxFact]
    public async Task A_running_subscription_stops_the_deletion()
    {
        var m = await MemberAsync(ending: false);
        Assert.Equal(HttpStatusCode.Conflict, (await DeleteAsync(m)).StatusCode);
        Assert.True(await ExistsAsync(m.UserId));
        Assert.Equal("active", (await AtStripeAsync(m.Subscription)).Status);
    }

    [SandboxFact]
    public async Task A_refund_sent_twice_is_paid_once_and_ends_the_subscription()
    {
        var m = await MemberAsync(ending: false);
        var charge = (await new ChargeService(_stripe).ListAsync(new ChargeListOptions { Customer = m.Customer })).Single();
        var ask = new { paymentId = charge.Id, amountCents = (long?)null, reason = "Essai automatique", cancelNow = true, requestId = Guid.NewGuid() };
        for (var i = 0; i < 2; i++)
        {
            var res = await m.Admin.PostAsJsonAsync($"/api/admin/members/{m.UserId}/billing/refund", ask);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            var body = await res.Content.ReadFromJsonAsync<JsonElement>();
            Assert.Equal(charge.Amount, body.GetProperty("refundedCents").GetInt64());
            Assert.Equal(JsonValueKind.Null, body.GetProperty("warning").ValueKind);
        }
        Assert.Single((await new RefundService(_stripe).ListAsync(new RefundListOptions { Charge = charge.Id })).Data);
        Assert.Equal("canceled", (await AtStripeAsync(m.Subscription)).Status);
    }

    [SandboxFact]
    public async Task An_overdue_subscription_and_its_invoice_end_with_the_account()
    {
        var clocks = new Stripe.TestHelpers.TestClockService(_stripe);
        var clock = await clocks.CreateAsync(new Stripe.TestHelpers.TestClockCreateOptions { FrozenTime = DateTime.UtcNow });
        _clocks.Add(clock.Id);
        var m = await MemberAsync(ending: false, clock.Id);
        // The next renewal is declined.
        var card = await new PaymentMethodService(_stripe).AttachAsync("pm_card_chargeCustomerFail", new PaymentMethodAttachOptions { Customer = m.Customer });
        await new CustomerService(_stripe).UpdateAsync(m.Customer, new CustomerUpdateOptions { InvoiceSettings = new() { DefaultPaymentMethod = card.Id } });
        await clocks.AdvanceAsync(clock.Id, new Stripe.TestHelpers.TestClockAdvanceOptions { FrozenTime = DateTime.UtcNow.AddDays(32).AddHours(2) });
        for (var i = 0; (await clocks.GetAsync(clock.Id)).Status != "ready"; i++) { Assert.True(i < 60, "The test clock did not finish."); await Task.Delay(2000); }
        Assert.Equal("past_due", (await AtStripeAsync(m.Subscription)).Status);

        Assert.Equal(HttpStatusCode.NoContent, (await DeleteAsync(m)).StatusCode);
        Assert.Equal("canceled", (await AtStripeAsync(m.Subscription)).Status);
        Assert.Empty((await new InvoiceService(_stripe).ListAsync(new InvoiceListOptions { Customer = m.Customer, Status = "open" })).Data);
    }

    /// <summary>Stripe's own notice about this customer, as Stripe wrote it, delivered to our webhook (signed with the secret of the tests).</summary>
    private async Task<HttpStatusCode> DeliverAsync(string type, string customer)
    {
        var events = new EventService(_stripe);
        Event? found = null;
        for (var i = 0; found is null; i++)
        {
            Assert.True(i < 20, $"Stripe has no {type} for this customer.");
            if (i > 0) await Task.Delay(1500);
            found = (await events.ListAsync(new EventListOptions { Type = type, Limit = 100 })).Data.FirstOrDefault(e =>
                (e.Data.Object as Stripe.Subscription)?.CustomerId == customer || (e.Data.Object as Invoice)?.CustomerId == customer);
        }
        var payload = (await events.GetAsync(found.Id)).StripeResponse.Content;
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var sig = Convert.ToHexString(System.Security.Cryptography.HMACSHA256.HashData(System.Text.Encoding.UTF8.GetBytes(ApiFactory.WebhookSecret), System.Text.Encoding.UTF8.GetBytes($"{ts}.{payload}"))).ToLowerInvariant();
        var req = new HttpRequestMessage(HttpMethod.Post, "/api/billing/webhook") { Content = new StringContent(payload, System.Text.Encoding.UTF8, "application/json") };
        req.Headers.Add("Stripe-Signature", $"t={ts},v1={sig}");
        return (await _app.CreateClient().SendAsync(req)).StatusCode;
    }

    [SandboxFact]
    public async Task Stripes_own_notices_count_once_and_a_cancelled_member_keeps_premium_until_the_end()
    {
        var clocks = new Stripe.TestHelpers.TestClockService(_stripe);
        var clock = await clocks.CreateAsync(new Stripe.TestHelpers.TestClockCreateOptions { FrozenTime = DateTime.UtcNow });
        _clocks.Add(clock.Id);
        var m = await MemberAsync(ending: false, clock.Id);
        async Task TwiceAsync(string type)
        {
            Assert.Equal(HttpStatusCode.OK, await DeliverAsync(type, m.Customer));
            Assert.Equal(HttpStatusCode.OK, await DeliverAsync(type, m.Customer));
        }
        async Task<List<string>> FactsAsync()
        {
            using var scope = _app.Services.CreateScope();
            return await scope.ServiceProvider.GetRequiredService<AppDbContext>().CommerceEvents.AsNoTracking().Where(e => e.UserId == m.UserId).OrderBy(e => e.At).Select(e => e.Name).ToListAsync();
        }
        async Task<HttpStatusCode> PremiumRouteAsync() => (await m.Client.GetAsync("/api/journal/photo/status")).StatusCode;

        await TwiceAsync("invoice.paid");
        Assert.Equal([CommerceEvent.PremiumPurchase], await FactsAsync());

        (await m.Admin.PostAsJsonAsync($"/api/admin/members/{m.UserId}/billing/cancel", new { now = false, reason = "Essai automatique" })).EnsureSuccessStatusCode();
        await TwiceAsync("customer.subscription.updated");
        Assert.True((await AtStripeAsync(m.Subscription)).CancelAtPeriodEnd);
        Assert.Equal(HttpStatusCode.OK, await PremiumRouteAsync());

        await clocks.AdvanceAsync(clock.Id, new Stripe.TestHelpers.TestClockAdvanceOptions { FrozenTime = DateTime.UtcNow.AddDays(32) });
        for (var i = 0; (await clocks.GetAsync(clock.Id)).Status != "ready"; i++) { Assert.True(i < 60, "The test clock did not finish."); await Task.Delay(2000); }
        await TwiceAsync("customer.subscription.deleted");
        Assert.Equal(HttpStatusCode.Forbidden, await PremiumRouteAsync());
        // Each told twice, each counted once.
        Assert.Equal(new[] { CommerceEvent.PremiumPurchase, CommerceEvent.Cancelled, CommerceEvent.Expired }.Order(), (await FactsAsync()).Order());
    }
}
