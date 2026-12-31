using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Shop;

/// <summary>
/// The shop as managed in Admin › Boutique (tables ShopProducts and ShopSettings), cached 30 seconds.
/// The "Shop" configuration only gives the first content (see <see cref="SeedAsync"/>), the delivery countries and
/// the maximum quantity per product. <see cref="OptionsAsync"/> gives the same shape as before to the pricing rules.
/// </summary>
public sealed class ShopCatalog(AppDbContext db, IMemoryCache cache, IOptions<ShopOptions> config, IOptions<Billing.StripeOptions> stripe)
{
    private const string Key = "shop-catalog";
    public sealed record Snapshot(List<ShopProductRow> Products, ShopSettingsRow Settings);

    public async Task<Snapshot> AllAsync()
    {
        if (cache.TryGetValue(Key, out Snapshot? hit) && hit is not null) return hit;
        var snap = new Snapshot(
            await db.ShopProducts.AsNoTracking().OrderBy(p => p.Position).ThenBy(p => p.Name).ToListAsync(),
            await db.ShopSettings.AsNoTracking().FirstOrDefaultAsync() ?? new ShopSettingsRow());
        // Real money: an invented price left behind is no price at all, and an invented delivery fee closes the shop. The rows are not
        // changed: the admin still sees them, and takes them away in one click.
        if (stripe.Value.IsConfigured && !stripe.Value.IsTestMode)
        {
            foreach (var p in snap.Products.Where(ShopTrialPrices.IsTrial)) p.PriceCents = null;
            if (ShopTrialPrices.IsTrial(snap.Settings)) (snap.Settings.ShippingCents, snap.Settings.FreeShippingFromCents) = (null, null);
        }
        cache.Set(Key, snap, TimeSpan.FromSeconds(30));
        return snap;
    }

    public void Invalidate() => cache.Remove(Key);

    /// <summary>What checkout charges: active products only, with the admin's prices and shipping.</summary>
    public async Task<ShopOptions> OptionsAsync()
    {
        var s = await AllAsync();
        return new ShopOptions
        {
            // On the Stripe receipt, another brand's product carries its brand: "Créatine (XPN)".
            Products = s.Products.Where(p => p.IsActive).ToDictionary(p => p.Id, p => new ShopProduct { Name = p.Brand is "" or "I AM NUTRITION" ? p.Name : $"{p.Name} ({p.Brand})", PriceCents = p.PriceCents }),
            ShippingCents = s.Settings.ShippingCents, FreeShippingFromCents = s.Settings.FreeShippingFromCents,
            ShippingCountries = config.Value.ShippingCountries, MaxQuantityPerItem = config.Value.MaxQuantityPerItem,
        };
    }

    /// <summary>Name of a product, hidden ones too (a pro's past recommendation keeps its name).</summary>
    public async Task<Dictionary<string, string>> NamesAsync() => (await AllAsync()).Products.ToDictionary(p => p.Id, p => p.Name);

    /// <summary>The order the site showed before the admin existed; the first four are the house brand, the others XPN.</summary>
    private static readonly string[] FirstOrder = ["proteine", "greens", "electrolytes", "pre-entrainement", "creatine", "esto-control", "probio-7", "cool-down", "synermag"];

    /// <summary>
    /// First start with the tables empty: takes the products, prices and shipping from the configuration
    /// (appsettings + Shop__ variables), so nothing already set on Railway is lost. After that, the admin decides.
    /// </summary>
    public static async Task<int> SeedAsync(AppDbContext db, ShopOptions o)
    {
        if (await db.ShopProducts.AnyAsync()) return 0;
        var now = DateTimeOffset.UtcNow;
        var i = 0;
        foreach (var (id, p) in o.Products.OrderBy(x => Array.IndexOf(FirstOrder, x.Key) is var k and >= 0 ? k : int.MaxValue).ThenBy(x => x.Key))
        {
            var house = Array.IndexOf(FirstOrder, id) is >= 0 and < 4;
            var brand = house ? "I AM NUTRITION" : "XPN";
            // The configuration names end with "(XPN)" for the Stripe receipt; here the brand has its own field.
            var name = p.Name.Length > 0 ? p.Name : id;
            if (name.EndsWith($" ({brand})", StringComparison.OrdinalIgnoreCase)) name = name[..^(brand.Length + 3)];
            db.ShopProducts.Add(new ShopProductRow { Id = id, Name = name, Brand = brand, PriceCents = p.PriceCents, Position = i++, UpdatedAt = now });
        }
        if (!await db.ShopSettings.AnyAsync())
            db.ShopSettings.Add(new ShopSettingsRow { ShippingCents = o.ShippingCents, FreeShippingFromCents = o.FreeShippingFromCents, UpdatedAt = now });
        await db.SaveChangesAsync();
        return i;
    }
}
