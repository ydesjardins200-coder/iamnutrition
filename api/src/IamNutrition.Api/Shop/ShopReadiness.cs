using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Email;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Shop;

/// <summary>
/// What is still missing before the shop sells for real (Admin › Boutique, "Prêt pour le lancement"). Says what is done or not, never the
/// value of a setting. What the site itself holds (legal name, refunds…) is added by the page, from web/src/lib/site.ts.
/// </summary>
public static class ShopReadiness
{
    /// <param name="Missing">Among: price, trial-price, format, photo, sheet, ingredients, directions, warnings.</param>
    /// <param name="Npn">Health Canada's number is entered. Apart from the rest: a food has none, only the label tells.</param>
    public sealed record ProductState(string Id, string Name, List<string> Missing, bool Npn);
    public sealed record State(bool Shipping, bool TrialShipping, int TrialPrices, bool StripeLive, bool Webhook, bool Taxes, bool BuyerEmails, bool TeamEmail, List<ProductState> Products);

    public static ProductState Check(ShopProductRow p)
    {
        var missing = new List<string>();
        void Need(bool ok, string what) { if (!ok) missing.Add(what); }
        Need(p.PriceCents is not null, "price");
        Need(!ShopTrialPrices.IsTrial(p), "trial-price");
        Need(!string.IsNullOrWhiteSpace(p.Format), "format");
        Need(!string.IsNullOrWhiteSpace(p.ImageUrl), "photo");
        Need(p.HasSheet, "sheet");
        Need(!string.IsNullOrWhiteSpace(p.Ingredients), "ingredients");
        Need(!string.IsNullOrWhiteSpace(p.Directions), "directions");
        Need(!string.IsNullOrWhiteSpace(p.Warnings), "warnings");
        return new(p.Id, p.Name, missing, !string.IsNullOrWhiteSpace(p.Npn));
    }

    public static void MapShopReadiness(this IEndpointRouteBuilder app) =>
        app.MapGet("/api/admin/shop/readiness", async (AppDbContext db, IOptions<StripeOptions> stripe, IOptions<EmailOptions> mail, IOptions<ShopOptions> shop, CancellationToken ct) =>
        {
            var products = await db.ShopProducts.AsNoTracking().Where(p => p.IsActive).OrderBy(p => p.Position).ThenBy(p => p.Name).ToListAsync(ct);
            var s = await db.ShopSettings.AsNoTracking().FirstOrDefaultAsync(ct);
            return Results.Ok(new State(s?.ShippingCents is not null, ShopTrialPrices.IsTrial(s), products.Count(ShopTrialPrices.IsTrial),
                stripe.Value.IsLive, !string.IsNullOrWhiteSpace(stripe.Value.WebhookSecret), stripe.Value.AutomaticTax,
                mail.Value.IsConfigured, !string.IsNullOrWhiteSpace(shop.Value.OrdersEmail), products.Select(Check).ToList()));
        }).WithTags("Admin").RequireAuthorization(Policies.Admin);
}
