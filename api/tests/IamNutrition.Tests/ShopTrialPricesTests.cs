using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Shop;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Invented shop prices: only in Stripe's test mode, never over a real price, gone without a trace. And the sums they give.</summary>
public sealed class ShopTrialPricesTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private const string Url = "/api/admin/shop/trial-prices";

    private static async Task<HttpClient> AdminAsync(WebApplicationFactory<Program> f)
    {
        var c = f.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        return c;
    }
    private static async Task<string> SetAsync(HttpClient admin, bool on)
    {
        var r = await admin.PutAsJsonAsync(Url, new { on });
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        return Read(await r.Content.ReadFromJsonAsync<JsonElement>());
    }
    private static string Read(JsonElement s) => $"{s.GetProperty("allowed").GetBoolean()} {s.GetProperty("count").GetInt32()} {s.GetProperty("shipping").GetBoolean()}";
    private async Task DbAsync(Func<AppDbContext, Task> work)
    {
        using var scope = factory.Services.CreateScope();
        await work(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }
    private Task ResetAsync() => DbAsync(async db =>
    {
        await db.ShopProducts.ExecuteUpdateAsync(x => x.SetProperty(p => p.PriceCents, (long?)null));
        await db.ShopSettings.ExecuteUpdateAsync(x => x.SetProperty(s => s.ShippingCents, (long?)null).SetProperty(s => s.FreeShippingFromCents, (long?)null));
    });

    [Fact]
    public async Task They_fill_only_what_is_empty_and_leave_real_prices_alone()
    {
        await ResetAsync();
        var admin = await AdminAsync(factory);
        // A real price and real delivery already entered.
        await DbAsync(db => db.ShopProducts.Where(p => p.Id == "creatine").ExecuteUpdateAsync(x => x.SetProperty(p => p.PriceCents, 3999L)));
        Assert.Equal("True 8 True", await SetAsync(admin, true));
        var catalog = await factory.NewClient().GetFromJsonAsync<JsonElement>("/api/shop/catalog");
        long Price(string id) => catalog.GetProperty("products").EnumerateArray().Single(p => p.GetProperty("id").GetString() == id).GetProperty("priceCents").GetInt64();
        Assert.Equal((5497L, 3999L, 997L), (Price("proteine"), Price("creatine"), catalog.GetProperty("shippingCents").GetInt64()));

        // A real price typed over an invented one is real from then on, and so is the delivery.
        await DbAsync(db => db.ShopProducts.Where(p => p.Id == "greens").ExecuteUpdateAsync(x => x.SetProperty(p => p.PriceCents, 4499L)));
        await DbAsync(db => db.ShopSettings.ExecuteUpdateAsync(x => x.SetProperty(s => s.ShippingCents, 1200L)));
        Assert.Equal("True 0 False", await SetAsync(admin, false));
        await DbAsync(async db =>
        {
            Assert.Equal(["creatine 3999", "greens 4499"], await db.ShopProducts.Where(p => p.PriceCents != null).OrderBy(p => p.Id).Select(p => p.Id + " " + p.PriceCents).ToListAsync());
            Assert.Equal(1200, (await db.ShopSettings.SingleAsync()).ShippingCents);
        });
    }

    [Fact]
    public async Task With_a_live_key_none_can_be_added_but_those_left_can_go()
    {
        await ResetAsync();
        await SetAsync(await AdminAsync(factory), true);
        await using var live = factory.WithWebHostBuilder(b => b.UseSetting("Stripe:SecretKey", "sk_live_fake_never_called"));
        var admin = await AdminAsync(live);
        Assert.Equal("False 9 True", Read(await admin.GetFromJsonAsync<JsonElement>(Url)));
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PutAsJsonAsync(Url, new { on = true })).StatusCode);
        Assert.Equal("False 0 False", await SetAsync(admin, false));
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync(Url)).StatusCode);
    }

    [Fact]
    public async Task With_a_live_key_nobody_can_pay_an_invented_price()
    {
        await ResetAsync();
        await SetAsync(await AdminAsync(factory), true);
        await DbAsync(db => db.ShopProducts.Where(p => p.Id == "creatine").ExecuteUpdateAsync(x => x.SetProperty(p => p.PriceCents, 3999L)));
        await using var live = factory.WithWebHostBuilder(b => b.UseSetting("Stripe:SecretKey", "sk_live_fake_never_called"));
        var visitor = live.CreateClient();
        async Task<(long? Invented, long? Real, long? Shipping)> CatalogAsync()
        {
            var c = await visitor.GetFromJsonAsync<JsonElement>("/api/shop/catalog");
            long? Cents(JsonElement e) => e.ValueKind == JsonValueKind.Null ? null : e.GetInt64();
            long? Price(string id) => Cents(c.GetProperty("products").EnumerateArray().Single(p => p.GetProperty("id").GetString() == id).GetProperty("priceCents"));
            return (Price("proteine"), Price("creatine"), Cents(c.GetProperty("shippingCents")));
        }
        Assert.Equal((null, 3999L, null), await CatalogAsync());
        // The price sent by an old page is refused too, and Stripe is never called.
        foreach (var (id, unitPriceCents) in new[] { ("proteine", 5497L), ("creatine", 3999L) })
            Assert.NotEqual(HttpStatusCode.OK, (await visitor.PostAsJsonAsync("/api/shop/checkout", new { items = new[] { new { id, qty = 1, unitPriceCents } } })).StatusCode);

        // The admin still sees what is left, and real delivery opens the shop again for the real price only.
        var admin = await AdminAsync(live);
        Assert.Equal("False 8 True", Read(await admin.GetFromJsonAsync<JsonElement>(Url)));
        (await admin.PutAsJsonAsync("/api/admin/shop/settings", new { shippingCents = 1200, freeShippingFromCents = (long?)null })).EnsureSuccessStatusCode();
        Assert.Equal((null, 3999L, 1200L), await CatalogAsync());
    }

    [Fact]
    public async Task The_launch_list_says_what_is_missing_product_by_product()
    {
        await ResetAsync();
        var admin = await AdminAsync(factory);
        await SetAsync(admin, true);
        async Task<JsonElement> ListAsync() => await admin.GetFromJsonAsync<JsonElement>("/api/admin/shop/readiness");
        static string Missing(JsonElement s, string id) => string.Join(" ", s.GetProperty("products").EnumerateArray().Single(p => p.GetProperty("id").GetString() == id).GetProperty("missing").EnumerateArray().Select(x => x.GetString()));
        var state = await ListAsync();
        Assert.Equal((9, true, false), (state.GetProperty("trialPrices").GetInt32(), state.GetProperty("trialShipping").GetBoolean(), state.GetProperty("stripeLive").GetBoolean()));
        Assert.Equal("trial-price format photo sheet ingredients directions warnings", Missing(state, "greens"));

        await DbAsync(db => db.ShopProducts.Where(p => p.Id == "greens").ExecuteUpdateAsync(x => x.SetProperty(p => p.PriceCents, 4500L).SetProperty(p => p.Format, "300 g").SetProperty(p => p.ImageUrl, "/api/images/x")
            .SetProperty(p => p.Description, "Texte").SetProperty(p => p.SheetOn, true).SetProperty(p => p.Ingredients, "a").SetProperty(p => p.Directions, "b").SetProperty(p => p.Warnings, "c")));
        state = await ListAsync();
        Assert.Equal("", Missing(state, "greens")); // the NPN is told apart: a food has none
        Assert.False(state.GetProperty("products").EnumerateArray().Single(p => p.GetProperty("id").GetString() == "greens").GetProperty("npn").GetBoolean());
        Assert.Equal(8, state.GetProperty("trialPrices").GetInt32());
        // What is configured is said, never its value; and only to an admin.
        Assert.DoesNotContain("sk_", state.GetRawText());
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync("/api/admin/shop/readiness")).StatusCode);
    }

    private static readonly ShopOptions Shop = new()
    {
        ShippingCents = ShopTrialPrices.Shipping, FreeShippingFromCents = ShopTrialPrices.FreeFrom,
        Products = ShopTrialPrices.Prices.ToDictionary(p => p.Key, p => new ShopProduct { Name = p.Key, PriceCents = p.Value }),
    };

    /// <summary>Sums worked out by hand, in cents.</summary>
    [Theory]
    [InlineData("synermag:1", 2797, 997)]
    [InlineData("electrolytes:3", 8991, 997)]
    [InlineData("proteine:1 greens:1", 9994, 997)] // six cents short of the free delivery
    [InlineData("proteine:2", 10994, 0)]
    [InlineData("proteine:1 greens:1 synermag:1", 12791, 0)]
    [InlineData("proteine:1 greens:1 electrolytes:1 pre-entrainement:1 creatine:1 esto-control:1 probio-7:1 cool-down:1 synermag:1", 35873, 0)]
    [InlineData("proteine:10", 54970, 0)]
    public void The_sums_are_right(string cart, long subtotal, long shipping)
    {
        var items = cart.Split(' ').Select(x => x.Split(':')).Select(x => new CartItem(x[0], int.Parse(x[1]), ShopTrialPrices.Prices[x[0]])).ToList();
        var (priced, error) = ShopPricing.Price(Shop, items);
        Assert.Equal(ShopPricing.Error.None, error);
        Assert.Equal((subtotal, shipping), (priced!.SubtotalCents, priced.ShippingCents));
    }

    [Fact]
    public void Exactly_the_limit_is_free() =>
        Assert.Equal(0, ShopPricing.Price(new ShopOptions { ShippingCents = 997, FreeShippingFromCents = 10_994, Products = Shop.Products }, [new("proteine", 2, 5497)]).Cart!.ShippingCents);
}
