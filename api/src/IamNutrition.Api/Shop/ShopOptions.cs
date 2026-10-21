namespace IamNutrition.Api.Shop;

/// <summary>
/// Supplements shop (config section "Shop"). The SERVER prices are the only authority at checkout.
/// Keep in sync with web/src/lib/supplements.ts (display); a difference is refused (409).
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
}

public sealed class ShopProduct
{
    public string Name { get; set; } = "";
    /// <summary>Price in cents CAD before tax. null = price to be confirmed (product not purchasable).</summary>
    public long? PriceCents { get; set; }
}
