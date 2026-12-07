namespace IamNutrition.Api.Shop;

/// <summary>
/// Supplements shop. The SERVER prices are the only authority at checkout (a different price shown is refused, 409).
/// Since Admin › Boutique, products, prices and shipping live in the database (<see cref="ShopCatalog"/>); the config
/// section "Shop" gives the first content, the delivery countries and the maximum quantity.
/// </summary>
public sealed class ShopOptions
{
    /// <summary>Products by identifier (same id as web/src/lib/supplements.ts).</summary>
    public Dictionary<string, ShopProduct> Products { get; set; } = new();
    /// <summary>Flat shipping fee in cents. null = not configured (checkout refused).</summary>
    public long? ShippingCents { get; set; }
    /// <summary>Free shipping from this subtotal (cents). null = never free.</summary>
    public long? FreeShippingFromCents { get; set; }
    /// <summary>Delivery countries accepted by Stripe (ISO-2).</summary>
    public string[] ShippingCountries { get; set; } = ["CA"];
    public int MaxQuantityPerItem { get; set; } = 10;
    /// <summary>Where the team is told about each paid order (Shop__OrdersEmail). Empty: nobody is emailed; Admin › Commandes still lists it.</summary>
    public string? OrdersEmail { get; set; }
}

public sealed class ShopProduct
{
    public string Name { get; set; } = "";
    /// <summary>Price in cents CAD before tax. null = price to be confirmed (product not purchasable).</summary>
    public long? PriceCents { get; set; }
}
