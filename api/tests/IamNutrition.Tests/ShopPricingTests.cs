using IamNutrition.Api.Shop;

namespace IamNutrition.Tests;

public class ShopPricingTests
{
    private static ShopOptions Opts(long? shipping = 1200, long? free = 10000) => new()
    {
        ShippingCents = shipping,
        FreeShippingFromCents = free,
        Products = new()
        {
            ["proteine"] = new() { Name = "Protéine", PriceCents = 5999 },
            ["greens"] = new() { Name = "GREENS", PriceCents = 3999 },
            ["synermag"] = new() { Name = "Synermag", PriceCents = null },
        },
    };

    [Fact]
    public void Prices_lines_subtotal_and_shipping_from_server_config()
    {
        var (cart, err) = ShopPricing.Price(Opts(), [new("proteine", 1, 5999)]);
        Assert.Equal(ShopPricing.Error.None, err);
        Assert.Equal(5999, cart!.SubtotalCents);
        Assert.Equal(1200, cart.ShippingCents);
    }

    [Fact]
    public void Free_shipping_from_threshold_and_duplicates_merged()
    {
        var (cart, err) = ShopPricing.Price(Opts(), [new("proteine", 1, 5999), new("greens", 1, 3999), new("proteine", 1, 5999)]);
        Assert.Equal(ShopPricing.Error.None, err);
        Assert.Equal(2, cart!.Lines.Count);
        Assert.Equal(2 * 5999 + 3999, cart.SubtotalCents);
        Assert.Equal(0, cart.ShippingCents);
    }

    [Fact]
    public void Client_price_is_never_trusted()
        => Assert.Equal(ShopPricing.Error.PriceChanged, ShopPricing.Price(Opts(), [new("proteine", 1, 1)]).Error);

    [Theory]
    [InlineData("synermag", 1, ShopPricing.Error.NotConfigured)]
    [InlineData("inconnu", 1, ShopPricing.Error.UnknownProduct)]
    [InlineData("proteine", 0, ShopPricing.Error.BadQuantity)]
    [InlineData("proteine", 11, ShopPricing.Error.BadQuantity)]
    public void Rejects_invalid_carts(string id, int qty, ShopPricing.Error expected)
        => Assert.Equal(expected, ShopPricing.Price(Opts(), [new(id, qty, 5999)]).Error);

    [Fact]
    public void Empty_cart_or_unconfigured_shipping_is_refused()
    {
        Assert.Equal(ShopPricing.Error.Empty, ShopPricing.Price(Opts(), []).Error);
        Assert.Equal(ShopPricing.Error.NotConfigured, ShopPricing.Price(Opts(shipping: null), [new("proteine", 1, 5999)]).Error);
    }
}
