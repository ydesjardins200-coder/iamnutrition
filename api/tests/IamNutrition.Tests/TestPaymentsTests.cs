using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Shop;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Stripe for the test-button tests: what was asked is recorded, and the shop sees the saved test card.</summary>
public sealed class FakeTestPayments : ITestPayments
{
    public List<string> Cards { get; } = [];
    public List<(string Customer, string Card, string Price, Guid User)> Subscriptions { get; } = [];
    public TestShopGateway? Shop { get; set; }
    /// <summary>Where the subscription is then found, as in Stripe.</summary>
    public FakeBilling? Billing { get; set; }

    public Task<string> UseTestCardAsync(string customerId, CancellationToken ct = default)
    {
        lock (Cards) Cards.Add(customerId);
        if (Shop is not null)
            lock (Shop.Profiles) Shop.Profiles[customerId] = new QuickProfile("pm_test_4242", new QuickCard("visa", "4242"),
                new QuickAddress(StripeTestPayments.TestName, StripeTestPayments.TestAddress.Line1, null, StripeTestPayments.TestAddress.City, StripeTestPayments.TestAddress.State, StripeTestPayments.TestAddress.PostalCode, StripeTestPayments.TestAddress.Country));
        return Task.FromResult("pm_test_4242");
    }

    public Task<Stripe.Subscription> SubscribeAsync(string customerId, string paymentMethodId, string priceId, Guid userId, bool automaticTax, CancellationToken ct = default)
    {
        lock (Subscriptions) Subscriptions.Add((customerId, paymentMethodId, priceId, userId));
        var sub = new Stripe.Subscription
        {
            Id = $"sub_test_{Guid.NewGuid():N}", CustomerId = customerId, Status = "active", Metadata = new() { ["userId"] = userId.ToString() },
            Items = new Stripe.StripeList<Stripe.SubscriptionItem> { Data = [new Stripe.SubscriptionItem { Price = new Stripe.Price { Id = priceId }, CurrentPeriodEnd = DateTime.UtcNow.AddMonths(1) }] },
        };
        if (Billing is not null) Billing.Subscriptions[sub.Id] = sub;
        return Task.FromResult(sub);
    }
}

/// <summary>The test-card shortcuts exist only with a Stripe test key, and never with a live one.</summary>
public sealed class TestPaymentsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<(HttpClient Client, string Customer, Guid UserId)> MemberAsync(Func<HttpClient>? newClient = null)
    {
        var email = $"tp{Guid.NewGuid():N}@test.local";
        var c = (newClient ?? factory.NewClient)();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var userId = await db.Users.Where(u => u.Email == email).Select(u => u.Id).SingleAsync();
        var customer = $"cus_{Guid.NewGuid():N}";
        db.Subscriptions.Add(new Subscription { UserId = userId, StripeCustomerId = customer }); // a Stripe customer already exists: no call to Stripe
        await db.SaveChangesAsync();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        return (c, customer, userId);
    }

    [Theory]
    [InlineData("sk_test_abc", true)]
    [InlineData("rk_test_abc", true)]
    [InlineData("sk_live_abc", false)]
    [InlineData("rk_live_abc", false)]
    [InlineData("", false)]
    [InlineData("sk_test", false)]
    public void Test_mode_is_only_a_stripe_test_key(string key, bool expected) =>
        Assert.Equal(expected, new StripeOptions { SecretKey = key }.IsTestMode);

    [Theory]
    [InlineData("sk_test_abc", "pk_test_abc", "pk_test_abc")]
    [InlineData("sk_live_abc", "pk_live_abc", "pk_live_abc")]
    [InlineData("sk_live_abc", "pk_test_abc", null)] // a mixed pair cannot pay: the hosted page is used instead
    [InlineData("sk_test_abc", "pk_live_abc", null)]
    [InlineData("sk_test_abc", "", null)]
    [InlineData("", "pk_test_abc", null)]
    [InlineData("sk_test_abc", "sk_test_abc", null)] // a secret key pasted in the wrong place is never handed to the browser
    public void The_publishable_key_is_given_only_with_a_secret_key_of_the_same_kind(string secret, string publishable, string? expected) =>
        Assert.Equal(expected, new StripeOptions { SecretKey = secret, PublishableKey = publishable }.UsablePublishableKey);

    [Fact]
    public async Task The_payment_setup_is_public_and_holds_nothing_secret()
    {
        var anonymous = await factory.NewClient().GetFromJsonAsync<JsonElement>("/api/billing/config");
        Assert.Equal(JsonValueKind.Null, anonymous.GetProperty("publishableKey").ValueKind); // none set in the tests
        Assert.True(anonymous.GetProperty("testMode").GetBoolean());
        var withKey = factory.WithWebHostBuilder(b => b.UseSetting("Stripe:PublishableKey", "pk_test_for_the_browser"));
        var raw = await withKey.CreateClient().GetStringAsync("/api/billing/config");
        Assert.Contains("pk_test_for_the_browser", raw);
        Assert.DoesNotContain("sk_test", raw);
        Assert.DoesNotContain("whsec", raw);
    }

    [Fact]
    public async Task With_a_test_key_one_touch_starts_premium_on_the_test_card()
    {
        var (c, customer, userId) = await MemberAsync();
        var status = await c.GetFromJsonAsync<JsonElement>("/api/billing/status");
        Assert.True(status.GetProperty("testMode").GetBoolean());
        Assert.False(status.GetProperty("premium").GetBoolean());

        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/billing/test/subscribe", new { plan = "weekly" })).StatusCode);
        var res = await c.PostAsJsonAsync("/api/billing/test/subscribe", new { plan = "monthly" });
        res.EnsureSuccessStatusCode();
        var after = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(after.GetProperty("premium").GetBoolean());
        Assert.Equal("monthly", after.GetProperty("plan").GetString());
        Assert.Contains(factory.TestPayments.Subscriptions, s => s == (customer, "pm_test_4242", "price_monthly_test", userId));
        Assert.True((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());

        // Already Premium: not a second subscription.
        Assert.Equal(HttpStatusCode.Conflict, (await c.PostAsJsonAsync("/api/billing/test/subscribe", new { plan = "yearly" })).StatusCode);
        Assert.Single(factory.TestPayments.Subscriptions, s => s.Customer == customer);

        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().PostAsJsonAsync("/api/billing/test/subscribe", new { plan = "monthly" })).StatusCode);
    }

    [Fact]
    public async Task With_a_test_key_the_test_card_and_address_make_the_one_click_purchase_ready()
    {
        factory.TestPayments.Shop = factory.Shop;
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync("/api/admin/shop/settings", new { shippingCents = 1200, freeShippingFromCents = 20000 })).EnsureSuccessStatusCode();

        var (c, customer, _) = await MemberAsync();
        var before = await c.GetFromJsonAsync<JsonElement>("/api/shop/quick");
        Assert.False(before.GetProperty("ready").GetBoolean());
        Assert.True(before.GetProperty("testMode").GetBoolean());

        Assert.Equal(HttpStatusCode.NoContent, (await c.PostAsync("/api/billing/test/card", null)).StatusCode);
        Assert.Contains(customer, factory.TestPayments.Cards);
        var ready = await c.GetFromJsonAsync<JsonElement>("/api/shop/quick");
        Assert.True(ready.GetProperty("ready").GetBoolean());
        Assert.Equal("4242", ready.GetProperty("card").GetProperty("last4").GetString());
        Assert.Equal("H2X 1Y4", ready.GetProperty("shipping").GetProperty("postalCode").GetString());

        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().PostAsync("/api/billing/test/card", null)).StatusCode);
    }

    [Fact]
    public async Task With_a_live_key_the_test_shortcuts_do_not_exist()
    {
        var live = factory.WithWebHostBuilder(b => b.UseSetting("Stripe:SecretKey", "sk_live_fake_never_called"));
        var (c, customer, _) = await MemberAsync(() => live.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true }));

        Assert.False((await c.GetFromJsonAsync<JsonElement>("/api/billing/status")).GetProperty("testMode").GetBoolean());
        Assert.False((await c.GetFromJsonAsync<JsonElement>("/api/shop/quick")).GetProperty("testMode").GetBoolean());
        Assert.Equal(HttpStatusCode.NotFound, (await c.PostAsJsonAsync("/api/billing/test/subscribe", new { plan = "monthly" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await c.PostAsync("/api/billing/test/card", null)).StatusCode);

        Assert.DoesNotContain(customer, factory.TestPayments.Cards);
        Assert.DoesNotContain(factory.TestPayments.Subscriptions, s => s.Customer == customer);
        Assert.False((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());
    }
}
