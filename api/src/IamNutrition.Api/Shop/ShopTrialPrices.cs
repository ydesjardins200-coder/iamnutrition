using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Shop;

/// <summary>
/// Invented prices, to try the cart and the payment before the real ones are known (asked by Yan, 29 December 2026). Only while Stripe is in
/// test mode, only where nothing was entered, and taken away in one click without touching a real price. All end in 97 cents: easy to spot.
/// Any left with a live key is "price to come" on the site: nobody pays an invented price (<see cref="ShopCatalog"/>).
/// </summary>
public static class ShopTrialPrices
{
    public static readonly IReadOnlyDictionary<string, long> Prices = new Dictionary<string, long>
    {
        ["proteine"] = 5497, ["greens"] = 4497, ["electrolytes"] = 2997, ["pre-entrainement"] = 3997, ["creatine"] = 3497,
        ["esto-control"] = 4997, ["probio-7"] = 3297, ["cool-down"] = 4297, ["synermag"] = 2797,
    };
    /// <summary>Protéine and GREENS make 99,94 $: just under the free delivery, the limit worth trying.</summary>
    public const long Shipping = 997, FreeFrom = 10_000;

    public sealed record Edit(bool On);
    /// <summary>Allowed: Stripe is in test mode. Count: how many products carry an invented price now. Shipping: so does the delivery.</summary>
    public sealed record State(bool Allowed, int Count, bool Shipping);

    internal static bool IsTrial(ShopProductRow p) => p.PriceCents is { } c && Prices.GetValueOrDefault(p.Id) == c;
    internal static bool IsTrial(ShopSettingsRow? s) => s is { ShippingCents: Shipping, FreeShippingFromCents: FreeFrom };

    public static void MapShopTrialPrices(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/admin/shop/trial-prices").WithTags("Admin").RequireAuthorization(Policies.Admin);

        g.MapGet("/", async (AppDbContext db, IOptions<StripeOptions> stripe, CancellationToken ct) => Results.Ok(await StateAsync(db, stripe.Value, ct)));

        g.MapPut("/", async (Edit r, HttpContext http, AppDbContext db, ShopCatalog catalog, IOptions<StripeOptions> stripe, TimeProvider clock) =>
        {
            if (r.On && !stripe.Value.IsTestMode) return Results.Problem("Les prix d'essai servent seulement quand Stripe est en mode test.", statusCode: 409);
            var now = clock.GetUtcNow();
            var changed = 0;
            foreach (var p in await db.ShopProducts.ToListAsync())
            {
                if (r.On ? p.PriceCents is not null || !Prices.ContainsKey(p.Id) : !IsTrial(p)) continue;
                (p.PriceCents, p.UpdatedAt) = (r.On ? Prices[p.Id] : null, now);
                changed++;
            }
            var s = await db.ShopSettings.FirstOrDefaultAsync();
            if (r.On && (s is null || s is { ShippingCents: null, FreeShippingFromCents: null }))
            {
                if (s is null) { s = new ShopSettingsRow(); db.ShopSettings.Add(s); }
                (s.ShippingCents, s.FreeShippingFromCents, s.UpdatedAt) = (Shipping, FreeFrom, now);
                changed++;
            }
            else if (!r.On && IsTrial(s)) { (s!.ShippingCents, s.FreeShippingFromCents, s.UpdatedAt) = (null, null, now); changed++; }
            if (changed > 0)
            {
                await db.SaveChangesAsync();
                catalog.Invalidate();
                await AdminEndpoints.AuditAsync(db, http, "shop.settings", "Boutique", r.On ? "prix d'essai mis" : "prix d'essai retirés");
            }
            return Results.Ok(await StateAsync(db, stripe.Value));
        });
    }

    private static async Task<State> StateAsync(AppDbContext db, StripeOptions stripe, CancellationToken ct = default) =>
        new(stripe.IsTestMode, (await db.ShopProducts.AsNoTracking().ToListAsync(ct)).Count(IsTrial), IsTrial(await db.ShopSettings.AsNoTracking().FirstOrDefaultAsync(ct)));
}
