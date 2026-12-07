using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Shop;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Stripe for the one-click tests: saved cards and addresses in memory, charges recorded.</summary>
public sealed class TestShopGateway : IShopGateway
{
    public Dictionary<string, QuickProfile> Profiles { get; } = new();
    public List<(string Customer, long TotalCents, string Key)> Charges { get; } = [];
    public List<(string Customer, OrderRow Row)> Orders { get; } = [];
    public Task<List<OrderRow>> OrdersAsync(string customerId, CancellationToken ct = default) => Task.FromResult(Orders.Where(o => o.Customer == customerId).Select(o => o.Row).ToList());
    public bool Decline { get; set; }
    /// <summary>Paid orders as the team reads them (Admin › Commandes), with the notes left on them.</summary>
    public List<ShopOrder> Paid { get; } = [];
    public Task<List<ShopOrder>> AllOrdersAsync(int limit = 50, CancellationToken ct = default) => Task.FromResult(Paid.OrderByDescending(o => o.At).Take(limit).ToList());
    public Task<ShopOrder?> OrderAsync(string id, CancellationToken ct = default) => Task.FromResult(Paid.FirstOrDefault(o => o.Id == id));
    private void Change(string id, Func<ShopOrder, ShopOrder> f) { var i = Paid.FindIndex(o => o.Id == id); if (i >= 0) Paid[i] = f(Paid[i]); }
    public Task ShippedAsync(string id, DateTimeOffset? at, CancellationToken ct = default) { Change(id, o => o with { ShippedAt = at }); return Task.CompletedTask; }
    public Task NoticeSentAsync(string id, CancellationToken ct = default) { Change(id, o => o with { NoticeSent = true }); return Task.CompletedTask; }
    /// <summary>5 % of the subtotal and shipping, to see taxes in the total.</summary>
    private static long Tax(PricedCart c) => (c.SubtotalCents + c.ShippingCents) / 20;

    public Task<QuickProfile> ProfileAsync(string customerId, CancellationToken ct = default) =>
        Task.FromResult(Profiles.GetValueOrDefault(customerId, QuickProfile.None));
    public Task<long> TaxAsync(QuickAddress to, PricedCart cart, bool automaticTax, CancellationToken ct = default) => Task.FromResult(Tax(cart));
    public Task<QuickOrder> ChargeAsync(string customerId, QuickProfile profile, PricedCart cart, bool automaticTax, long expectedTotalCents, string requestKey, CancellationToken ct = default)
    {
        var total = cart.SubtotalCents + cart.ShippingCents + Tax(cart);
        if (total != expectedTotalCents) throw new TotalChangedException();
        if (Decline) throw new PaymentDeclinedException("Ta carte n'a pas pu être débitée.");
        if (Charges.All(c => c.Key != requestKey)) // same request twice: charged once
        {
            Charges.Add((customerId, total, requestKey));
            Orders.Add((customerId, new OrderRow("in_test", DateTimeOffset.UtcNow, total, cart.Lines.Select(l => new OrderLine(l.Name, l.Qty)).ToList(), "IAM-0042", "https://invoice.stripe.test/in_test")));
        }
        return Task.FromResult(new QuickOrder("in_test", "IAM-0042", total, "https://invoice.stripe.test/in_test"));
    }
}

/// <summary>One-click purchase: only with a saved card and address, at the server's prices, for the confirmed total.</summary>
public sealed class ShopQuickTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly QuickProfile Saved = new("pm_1", new QuickCard("visa", "4242"), new QuickAddress("Julie Tremblay", "12, rue des Érables", null, "Québec", "QC", "G1R 2B5", "CA"));

    private async Task<(HttpClient Client, string Customer)> MemberAsync(bool withCustomer = true)
    {
        var email = $"s{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true));
        var customer = $"cus_{Guid.NewGuid():N}";
        if (withCustomer)
        {
            db.Subscriptions.Add(new Subscription { UserId = await db.Users.Where(u => u.Email == email).Select(u => u.Id).SingleAsync(), StripeCustomerId = customer });
            await db.SaveChangesAsync();
        }
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        return (c, customer);
    }

    private static object Cart(long price = 5999, int qty = 2) => new[] { new { id = "proteine", qty, unitPriceCents = price } };

    [Fact]
    public async Task One_click_charges_the_saved_card_once_for_the_confirmed_total()
    {
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync("/api/admin/shop/products/proteine", new { name = "Protéine", brand = "I AM NUTRITION", format = "1 kg", priceCents = 5999, imageUrl = (string?)null, isActive = true })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync("/api/admin/shop/settings", new { shippingCents = 1200, freeShippingFromCents = 20000 })).EnsureSuccessStatusCode();

        // Signed out: no one-click.
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync("/api/shop/quick")).StatusCode);

        // No Stripe customer yet, or nothing saved: not ready, and buying is refused.
        var (fresh, _) = await MemberAsync(withCustomer: false);
        Assert.False((await fresh.GetFromJsonAsync<JsonElement>("/api/shop/quick")).GetProperty("ready").GetBoolean());
        Assert.Equal(HttpStatusCode.Conflict, (await fresh.PostAsJsonAsync("/api/shop/quick/preview", new { items = Cart() })).StatusCode);
        var (cardOnly, cardCustomer) = await MemberAsync();
        factory.Shop.Profiles[cardCustomer] = Saved with { Shipping = null };
        Assert.False((await cardOnly.GetFromJsonAsync<JsonElement>("/api/shop/quick")).GetProperty("ready").GetBoolean());
        Assert.Equal(HttpStatusCode.Conflict, (await cardOnly.PostAsJsonAsync("/api/shop/quick/buy", new { items = Cart(), expectedTotalCents = 13828, requestKey = "abcdefgh-1" })).StatusCode);
        // An address in a country we do not deliver to.
        var (abroad, abroadCustomer) = await MemberAsync();
        factory.Shop.Profiles[abroadCustomer] = Saved with { Shipping = Saved.Shipping! with { Country = "FR" } };
        Assert.False((await abroad.GetFromJsonAsync<JsonElement>("/api/shop/quick")).GetProperty("ready").GetBoolean());

        // Ready: the popup shows the card (last 4 only) and the address; the payment method id never leaves the server.
        var (member, customer) = await MemberAsync();
        factory.Shop.Profiles[customer] = Saved;
        var status = await member.GetFromJsonAsync<JsonElement>("/api/shop/quick");
        Assert.True(status.GetProperty("ready").GetBoolean());
        Assert.Equal("4242", status.GetProperty("card").GetProperty("last4").GetString());
        Assert.Equal("G1R 2B5", status.GetProperty("shipping").GetProperty("postalCode").GetString());
        Assert.DoesNotContain("pm_1", status.GetRawText());

        // Preview: 2 × 59,99 $ + 12 $ of shipping + taxes.
        var preview = await (await member.PostAsJsonAsync("/api/shop/quick/preview", new { items = Cart() })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal((11998, 1200, 659, 13857), (preview.GetProperty("subtotalCents").GetInt64(), preview.GetProperty("shippingCents").GetInt64(), preview.GetProperty("taxCents").GetInt64(), preview.GetProperty("totalCents").GetInt64()));

        // Refused: a price that is not the server's, a total that is not the one confirmed, a missing key.
        Assert.Equal(HttpStatusCode.Conflict, (await member.PostAsJsonAsync("/api/shop/quick/buy", new { items = Cart(price: 100), expectedTotalCents = 13857, requestKey = "abcdefgh-2" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await member.PostAsJsonAsync("/api/shop/quick/buy", new { items = Cart(), expectedTotalCents = 100, requestKey = "abcdefgh-3" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await member.PostAsJsonAsync("/api/shop/quick/buy", new { items = Cart(), expectedTotalCents = 13857 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await member.PostAsJsonAsync("/api/shop/quick/buy", new { items = Cart(qty: 99), expectedTotalCents = 13857, requestKey = "abcdefgh-4" })).StatusCode);
        Assert.Empty(factory.Shop.Charges);

        // Card refused: 402, nothing charged.
        factory.Shop.Decline = true;
        Assert.Equal(HttpStatusCode.PaymentRequired, (await member.PostAsJsonAsync("/api/shop/quick/buy", new { items = Cart(), expectedTotalCents = 13857, requestKey = "abcdefgh-5" })).StatusCode);
        factory.Shop.Decline = false;
        Assert.Empty(factory.Shop.Charges);

        // Confirmed, then the same request again (double click): one charge.
        var buy = new { items = Cart(), expectedTotalCents = 13857, requestKey = "abcdefgh-6" };
        var done = await (await member.PostAsJsonAsync("/api/shop/quick/buy", buy)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(13857, done.GetProperty("totalCents").GetInt64());
        Assert.Equal("IAM-0042", done.GetProperty("number").GetString());
        (await member.PostAsJsonAsync("/api/shop/quick/buy", buy)).EnsureSuccessStatusCode();
        var charge = Assert.Single(factory.Shop.Charges);
        Assert.Equal((customer, 13857L), (charge.Customer, charge.TotalCents));

        // "Mes commandes": the member's own orders only.
        var orders = await member.GetFromJsonAsync<JsonElement>("/api/shop/orders");
        var order = Assert.Single(orders.EnumerateArray());
        Assert.Equal((13857, "IAM-0042", 2), (order.GetProperty("totalCents").GetInt64(), order.GetProperty("number").GetString(), order.GetProperty("lines")[0].GetProperty("qty").GetInt32()));
        Assert.Empty((await cardOnly.GetFromJsonAsync<JsonElement>("/api/shop/orders")).EnumerateArray());
        Assert.Empty((await fresh.GetFromJsonAsync<JsonElement>("/api/shop/orders")).EnumerateArray());
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync("/api/shop/orders")).StatusCode);
    }
}
