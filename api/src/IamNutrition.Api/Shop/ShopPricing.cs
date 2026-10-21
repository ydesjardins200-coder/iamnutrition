namespace IamNutrition.Api.Shop;

public sealed record CartItem(string Id, int Qty, long UnitPriceCents);

public sealed record PricedLine(string Id, string Name, int Qty, long UnitPriceCents);

public sealed record PricedCart(IReadOnlyList<PricedLine> Lines, long SubtotalCents, long ShippingCents);

/// <summary>Cart validation and pricing from the configuration (pure logic, tested).</summary>
public static class ShopPricing
{
    public enum Error { None, Empty, UnknownProduct, BadQuantity, NotConfigured, PriceChanged }

    public static (PricedCart? Cart, Error Error) Price(ShopOptions o, IReadOnlyList<CartItem>? items)
    {
        if (items is null || items.Count == 0) return (null, Error.Empty);
        if (o.ShippingCents is null) return (null, Error.NotConfigured);

        var merged = items.GroupBy(i => i.Id).Select(g => (Id: g.Key, Qty: g.Sum(x => x.Qty), Shown: g.First().UnitPriceCents)).ToList();
        var lines = new List<PricedLine>();
        foreach (var (id, qty, shown) in merged)
        {
            if (!o.Products.TryGetValue(id, out var p)) return (null, Error.UnknownProduct);
            if (qty < 1 || qty > o.MaxQuantityPerItem) return (null, Error.BadQuantity);
            if (p.PriceCents is not { } price || price <= 0) return (null, Error.NotConfigured);
            if (shown != price) return (null, Error.PriceChanged);
            lines.Add(new PricedLine(id, p.Name, qty, price));
        }
        var subtotal = lines.Sum(l => l.UnitPriceCents * l.Qty);
        var shipping = o.FreeShippingFromCents is { } free && subtotal >= free ? 0 : o.ShippingCents.Value;
        return (new PricedCart(lines, subtotal, shipping), Error.None);
    }
}
