using System.Globalization;
using System.Text;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Shop;

/// <summary>
/// Public catalog (what the site shows) and Admin › Boutique (admin role only: these are prices).
/// A product is never deleted, only hidden: carts and pros' recommendations keep its identifier.
/// Every change is written to the action log, prices with the old and the new value.
/// </summary>
public static class ShopAdminEndpoints
{
    public sealed record PublicProduct(string Id, string Name, string Brand, string? Format, long? PriceCents, string? ImageUrl, bool HasSheet = false);
    /// <summary>The product's own page. Only for a product on sale whose sheet is switched on and written.</summary>
    public sealed record PublicSheet(string Id, string Name, string Brand, string? Format, long? PriceCents, string? ImageUrl,
        string Description, string? Ingredients, string? Directions, string? Warnings, string? Npn);
    public sealed record PublicCatalog(List<PublicProduct> Products, long? ShippingCents, long? FreeShippingFromCents, int MaxQty);
    public sealed record AdminProduct(string Id, string Name, string Brand, string? Format, long? PriceCents, string? ImageUrl, bool IsActive, int Position, Sheet? Sheet = null);
    /// <summary>Edited apart from the price and the photo: saving one never touches the other.</summary>
    public sealed record Sheet(string? Description, string? Ingredients, string? Directions, string? Warnings, string? Npn, bool On);
    public sealed record AdminShop(List<AdminProduct> Products, long? ShippingCents, long? FreeShippingFromCents, bool StripeReady);
    public sealed record ProductEdit(string? Name, string? Brand, string? Format, long? PriceCents, string? ImageUrl, bool IsActive);
    public sealed record SettingsEdit(long? ShippingCents, long? FreeShippingFromCents);
    public sealed record OrderEdit(List<string>? Ids);

    public static void MapShopAdmin(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/shop/catalog", async (ShopCatalog catalog, Microsoft.Extensions.Options.IOptions<ShopOptions> o) =>
        {
            var s = await catalog.AllAsync();
            return Results.Ok(new PublicCatalog(
                s.Products.Where(p => p.IsActive).Select(p => new PublicProduct(p.Id, p.Name, p.Brand, p.Format, p.PriceCents, p.ImageUrl, p.HasSheet)).ToList(),
                s.Settings.ShippingCents, s.Settings.FreeShippingFromCents, o.Value.MaxQuantityPerItem));
        }).AllowAnonymous().WithTags("Shop");

        app.MapGet("/api/shop/products/{id}", async (string id, ShopCatalog catalog) =>
            (await catalog.AllAsync()).Products.FirstOrDefault(p => p.Id == id) is { IsActive: true, HasSheet: true } p
                ? Results.Ok(new PublicSheet(p.Id, p.Name, p.Brand, p.Format, p.PriceCents, p.ImageUrl, p.Description!, p.Ingredients, p.Directions, p.Warnings, p.Npn))
                : Results.NotFound()).AllowAnonymous().WithTags("Shop");

        var g = app.MapGroup("/api/admin/shop").WithTags("Admin").RequireAuthorization(Policies.Admin);

        g.MapGet("/", async (AppDbContext db, Microsoft.Extensions.Options.IOptions<IamNutrition.Api.Billing.StripeOptions> stripe, CancellationToken ct) =>
        {
            var products = await db.ShopProducts.AsNoTracking().OrderBy(p => p.Position).ThenBy(p => p.Name).ToListAsync(ct);
            var s = await db.ShopSettings.AsNoTracking().FirstOrDefaultAsync(ct) ?? new ShopSettingsRow();
            return Results.Ok(new AdminShop(products.Select(Row).ToList(), s.ShippingCents, s.FreeShippingFromCents, stripe.Value.IsConfigured));
        });

        g.MapPost("/products", async (ProductEdit r, HttpContext http, AppDbContext db, ShopCatalog catalog, TimeProvider clock) =>
        {
            if (Invalid(r) is { } err) return Results.Problem(err, statusCode: 400);
            var id = Slug(r.Name!);
            if (id.Length < 2) return Results.Problem("Nom : au moins 2 lettres ou chiffres.", statusCode: 400);
            if (await db.ShopProducts.AnyAsync(p => p.Id == id)) return Results.Problem("Un produit porte déjà ce nom.", statusCode: 409);
            var p = new ShopProductRow { Id = id, Position = (await db.ShopProducts.MaxAsync(x => (int?)x.Position) ?? -1) + 1 };
            Apply(p, r, clock);
            db.ShopProducts.Add(p);
            await db.SaveChangesAsync();
            catalog.Invalidate();
            await AdminEndpoints.AuditAsync(db, http, "shop.product.create", p.Name, p.PriceCents is { } c ? Money(c) : "prix à venir");
            return Results.Created($"/api/admin/shop/products/{p.Id}", Row(p));
        });

        g.MapPut("/products/{id}", async (string id, ProductEdit r, HttpContext http, AppDbContext db, ShopCatalog catalog, TimeProvider clock) =>
        {
            if (Invalid(r) is { } err) return Results.Problem(err, statusCode: 400);
            var p = await db.ShopProducts.FirstOrDefaultAsync(x => x.Id == id);
            if (p is null) return Results.NotFound();
            var before = Row(p);
            Apply(p, r, clock);
            var after = Row(p);
            var changed = new List<string>();
            if (before.Name != after.Name) changed.Add("nom");
            if (before.Brand != after.Brand) changed.Add("marque");
            if (before.Format != after.Format) changed.Add("format");
            if (before.PriceCents != after.PriceCents) changed.Add($"prix {(before.PriceCents is { } a ? Money(a) : "à venir")} → {(after.PriceCents is { } b ? Money(b) : "à venir")}");
            if (before.ImageUrl != after.ImageUrl) changed.Add("photo");
            if (before.IsActive != after.IsActive) changed.Add(after.IsActive ? "remis en vente" : "retiré de la vente");
            if (changed.Count == 0) return Results.Ok(after);
            await db.SaveChangesAsync();
            catalog.Invalidate();
            await AdminEndpoints.AuditAsync(db, http, "shop.product.edit", p.Name, string.Join(", ", changed));
            return Results.Ok(after);
        });

        g.MapPut("/products/{id}/sheet", async (string id, Sheet r, HttpContext http, AppDbContext db, ShopCatalog catalog, TimeProvider clock) =>
        {
            var s = new Sheet(Clean(r.Description), Clean(r.Ingredients), Clean(r.Directions), Clean(r.Warnings), Clean(r.Npn)?.Replace(" ", ""), r.On);
            if (s.Description?.Length > 2000 || s.Ingredients?.Length > 2000) return Results.Problem("Description et ingrédients : 2 000 caractères au plus.", statusCode: 400);
            if (s.Directions?.Length > 1000 || s.Warnings?.Length > 1000) return Results.Problem("Mode d'emploi et mises en garde : 1 000 caractères au plus.", statusCode: 400);
            if (s.Npn is { } n && (n.Length != 8 || !n.All(char.IsAsciiDigit))) return Results.Problem("NPN : 8 chiffres (vide si le produit n'en a pas).", statusCode: 400);
            if (s.On && s.Description is null) return Results.Problem("Écris la description avant d'afficher la fiche.", statusCode: 400);
            var p = await db.ShopProducts.FirstOrDefaultAsync(x => x.Id == id);
            if (p is null) return Results.NotFound();
            var was = p.SheetOn;
            (p.Description, p.Ingredients, p.Directions, p.Warnings, p.Npn, p.SheetOn, p.UpdatedAt) = (s.Description, s.Ingredients, s.Directions, s.Warnings, s.Npn, s.On, clock.GetUtcNow());
            await db.SaveChangesAsync();
            catalog.Invalidate();
            await AdminEndpoints.AuditAsync(db, http, "shop.product.edit", p.Name, was == s.On ? "fiche" : s.On ? "fiche affichée" : "fiche cachée");
            return Results.Ok(Row(p));
        });

        // Display order on the site: the ids in the wanted order (the ones left out keep their place after).
        g.MapPut("/order", async (OrderEdit r, AppDbContext db, ShopCatalog catalog) =>
        {
            var ids = r.Ids ?? [];
            var all = await db.ShopProducts.OrderBy(p => p.Position).ThenBy(p => p.Name).ToListAsync();
            var ordered = ids.Select(i => all.FirstOrDefault(p => p.Id == i)).OfType<ShopProductRow>().Distinct().ToList();
            ordered.AddRange(all.Except(ordered));
            for (var i = 0; i < ordered.Count; i++) ordered[i].Position = i;
            await db.SaveChangesAsync();
            catalog.Invalidate();
            return Results.NoContent();
        });

        g.MapPut("/settings", async (SettingsEdit r, HttpContext http, AppDbContext db, ShopCatalog catalog, TimeProvider clock) =>
        {
            if (r.ShippingCents is < 0 or > 20_000) return Results.Problem("Livraison : de 0 $ à 200 $.", statusCode: 400);
            if (r.FreeShippingFromCents is < 0 or > 1_000_000) return Results.Problem("Livraison gratuite à partir de : montant invalide.", statusCode: 400);
            var s = await db.ShopSettings.FirstOrDefaultAsync();
            if (s is null) { s = new ShopSettingsRow(); db.ShopSettings.Add(s); }
            static string M(long? c) => c is { } v ? Money(v) : "non défini";
            var details = $"livraison {M(s.ShippingCents)} → {M(r.ShippingCents)}, gratuite dès {M(s.FreeShippingFromCents)} → {M(r.FreeShippingFromCents)}";
            (s.ShippingCents, s.FreeShippingFromCents, s.UpdatedAt) = (r.ShippingCents, r.FreeShippingFromCents, clock.GetUtcNow());
            await db.SaveChangesAsync();
            catalog.Invalidate();
            await AdminEndpoints.AuditAsync(db, http, "shop.settings", "Boutique", details);
            return Results.NoContent();
        });
    }

    private static AdminProduct Row(ShopProductRow p) => new(p.Id, p.Name, p.Brand, p.Format, p.PriceCents, p.ImageUrl, p.IsActive, p.Position,
        new Sheet(p.Description, p.Ingredients, p.Directions, p.Warnings, p.Npn, p.SheetOn));

    private static string Money(long cents) => (cents / 100m).ToString("0.00", CultureInfo.InvariantCulture).Replace('.', ',') + " $";

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    private static void Apply(ShopProductRow p, ProductEdit r, TimeProvider clock)
    {
        p.Name = r.Name!.Trim(); p.Brand = Clean(r.Brand) ?? "I AM NUTRITION"; p.Format = Clean(r.Format);
        p.PriceCents = r.PriceCents; p.ImageUrl = Clean(r.ImageUrl); p.IsActive = r.IsActive; p.UpdatedAt = clock.GetUtcNow();
    }

    private static string? Invalid(ProductEdit r)
    {
        if ((r.Name ?? "").Trim().Length is < 2 or > 80) return "Nom : de 2 à 80 caractères.";
        if (r.Brand?.Trim().Length > 60) return "Marque : 60 caractères au plus.";
        if (r.Format?.Trim().Length > 80) return "Format : 80 caractères au plus.";
        if (r.PriceCents is <= 0 or > 100_000) return "Prix : de 0,01 $ à 1 000 $ (laisse vide si le prix n'est pas décidé).";
        if (Clean(r.ImageUrl) is { } u && !u.StartsWith(ImageEndpoints.Prefix)) return "Photo : téléverse-la.";
        return null;
    }

    /// <summary>"Pré-entraînement" → "pre-entrainement".</summary>
    private static string Slug(string name)
    {
        var sb = new StringBuilder();
        foreach (var c in name.Trim().ToLowerInvariant().Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
            if (c is >= 'a' and <= 'z' or >= '0' and <= '9') sb.Append(c);
            else if (sb.Length > 0 && sb[^1] != '-') sb.Append('-');
        }
        var s = sb.ToString().Trim('-');
        return s.Length > 40 ? s[..40].Trim('-') : s;
    }
}
