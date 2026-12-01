using System.Text.RegularExpressions;
using IamNutrition.Api.Data;
using IamNutrition.Api.Foods;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// "Mon frigo": the member's food at home (fridge, freezer, pantry), what expires soon, what has not been used
/// for a while, and "À racheter" (finished items). Dates come from the member's device (its local day).
/// </summary>
public static partial class FridgeEndpoints
{
    public const int MaxItems = 300;
    public const int UnusedDays = 14;
    public const int SoonDays = 2;

    /// <param name="Out">Add straight to "À racheter" (e.g. a missing recipe ingredient).</param>
    public sealed record ItemInput(string? Name, int? FoodId, double? Quantity, string? Unit, FridgeLocation Location, DateOnly? ExpiresOn, bool Out = false);
    public sealed record BulkInput(DateOnly Today, List<ItemInput>? Items);
    public sealed record DayInput(DateOnly Today, DateOnly? ExpiresOn = null);
    public sealed record ItemDto(Guid Id, string Name, int? FoodId, double? Quantity, string? Unit, FridgeLocation Location,
        DateOnly AddedOn, DateOnly? ExpiresOn, DateOnly? LastUsedOn, bool Out, int? DaysLeft, int DaysUnused, string Status);
    public sealed record FridgeDto(List<ItemDto> Items, List<ItemDto> ToBuy, int ExpiringSoon, int Unused);
    public sealed record ScanInput(DateOnly Today, string Code);
    /// <param name="Status">added, restocked (was in "À racheter") or more (already in stock: quantity added).</param>
    public sealed record ScanDto(ItemDto Item, string Status);
    public sealed record QuantityInput(DateOnly Today, double Quantity);
    public sealed record LinkInput(DateOnly Today, int FoodId);
    /// <summary>What logging a food did to "Mon frigo": Before/After in the item's unit (null = not deducted, only marked used).</summary>
    public sealed record FridgeUse(Guid Id, string Name, double? Before, double? After, string? Unit);

    public static void MapFridge(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/fridge").WithTags("Fridge").RequireAuthorization();

        g.MapGet("/", async (DateOnly? today, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var day = Today(today, clock);
            var all = await db.FridgeItems.AsNoTracking().Where(x => x.ProfileId == p.Id).ToListAsync();
            var items = all.Where(x => !x.Out).Select(x => ToDto(x, day))
                .OrderBy(x => x.DaysLeft ?? int.MaxValue).ThenBy(x => x.Name).ToList();
            var toBuy = all.Where(x => x.Out).OrderBy(x => x.Name).Select(x => ToDto(x, day)).ToList();
            return Results.Ok(new FridgeDto(items, toBuy, items.Count(i => i.Status is "expired" or "soon"), items.Count(i => i.Status == "unused")));
        });

        g.MapPost("/", async (ItemInput r, DateOnly? today, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (await db.FridgeItems.CountAsync(x => x.ProfileId == p.Id) >= MaxItems) return Results.Problem($"Maximum de {MaxItems} articles.", statusCode: 400);
            var day = Today(today, clock);
            var (item, error) = await BuildAsync(db, p.Id, r, day);
            if (item is null) return Results.Problem(error, statusCode: 400);
            db.FridgeItems.Add(item);
            await db.SaveChangesAsync();
            return Results.Ok(ToDto(item, day));
        });

        // Bought groceries: add several at once (from the grocery list). An item already in "À racheter" is restocked.
        g.MapPost("/bulk", async (BulkInput r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var items = r.Items ?? [];
            if (items.Count is 0 or > 100) return Results.Problem("Entre 1 et 100 articles.", statusCode: 400);
            var day = Today(r.Today, clock);
            var existing = await db.FridgeItems.Where(x => x.ProfileId == p.Id).ToListAsync();
            if (existing.Count + items.Count > MaxItems) return Results.Problem($"Maximum de {MaxItems} articles.", statusCode: 400);
            var added = 0;
            foreach (var i in items)
            {
                var (item, error) = await BuildAsync(db, p.Id, i, day);
                if (item is null) return Results.Problem(error, statusCode: 400);
                var out_ = existing.FirstOrDefault(x => x.Out && (item.FoodId != null ? x.FoodId == item.FoodId : x.Name == item.Name));
                if (out_ is not null)
                {
                    (out_.Out, out_.AddedOn, out_.Quantity, out_.Unit, out_.ExpiresOn, out_.LastUsedOn) = (false, day, item.Quantity, item.Unit, item.ExpiresOn, null);
                    out_.UpdatedAt = DateTimeOffset.UtcNow;
                }
                else db.FridgeItems.Add(item);
                added++;
            }
            await db.SaveChangesAsync();
            return Results.Ok(new { added });
        });

        g.MapPut("/{id:guid}", async (Guid id, ItemInput r, DateOnly? today, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var x = await db.FridgeItems.FirstOrDefaultAsync(i => i.Id == id && i.ProfileId == p.Id);
            if (x is null) return Results.NotFound();
            var day = Today(today, clock);
            var (item, error) = await BuildAsync(db, p.Id, r, day);
            if (item is null) return Results.Problem(error, statusCode: 400);
            (x.Name, x.FoodId, x.Quantity, x.Unit, x.Location, x.ExpiresOn) = (item.Name, item.FoodId, item.Quantity, item.Unit, item.Location, item.ExpiresOn);
            x.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync();
            return Results.Ok(ToDto(x, day));
        });

        // "Rentrer l'épicerie": one barcode → into the fridge (package size as quantity when Open Food Facts gives it).
        g.MapPost("/scan", async (ScanInput r, HttpContext http, AppDbContext db, IOpenFoodFacts off, TimeProvider clock, CancellationToken ct) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var (food, error) = await FoodEndpoints.BarcodeAsync(r.Code ?? "", db, off, ct);
            if (food is null) return error!;
            var day = Today(r.Today, clock);
            var (qty, unit) = food.PackageQuantity is > 0 and var pq ? Display(pq, food.Unit) : (1d, Units);
            var existing = await db.FridgeItems.Where(x => x.ProfileId == p.Id && x.FoodId == food.Id).OrderBy(x => x.Out).ThenBy(x => x.AddedOn).ToListAsync(ct);
            var inStock = existing.FirstOrDefault(x => !x.Out);
            string status;
            FridgeItem item;
            if (inStock is not null)
            {
                item = inStock;
                // Same unit family: add the new package to what is left; otherwise just mark it fresh.
                if (item.Quantity is { } q && item.Unit == unit && unit == Units) item.Quantity = q + qty;
                else if (item.Quantity is { } q2 && Factor(item.Unit, food.Unit) is { } f1 && Factor(unit, food.Unit) is { } f2)
                    (item.Quantity, item.Unit) = Display(q2 * f1 + qty * f2, food.Unit);
                item.AddedOn = day;
                status = "more";
            }
            else if (existing.FirstOrDefault() is { } wasOut)
            {
                item = wasOut;
                (item.Out, item.AddedOn, item.LastUsedOn, item.ExpiresOn, item.Quantity, item.Unit) = (false, day, null, null, qty, unit);
                status = "restocked";
            }
            else
            {
                if (await db.FridgeItems.CountAsync(x => x.ProfileId == p.Id, ct) >= MaxItems) return Results.Problem($"Maximum de {MaxItems} articles.", statusCode: 400);
                item = new FridgeItem { ProfileId = p.Id, FoodId = food.Id, Name = food.Name.Length > 120 ? food.Name[..120] : food.Name, Quantity = qty, Unit = unit, Location = GuessLocation(food.Name), AddedOn = day };
                db.FridgeItems.Add(item);
                status = "added";
            }
            item.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync(ct);
            return Results.Ok(new ScanDto(ToDto(item, day), status));
        }).RequireRateLimiting("public");

        // Undo a deduction, or set what is left.
        g.MapPost("/{id:guid}/quantity", (Guid id, QuantityInput r, HttpContext http, AppDbContext db, TimeProvider clock) =>
            r.Quantity is < 0 or > 100000 ? Task.FromResult(Results.Problem("Quantité invalide.", statusCode: 400))
                : Change(id, http, db, clock, r.Today, (x, day) => { x.Quantity = r.Quantity; x.Out = false; }));

        // "Utilisé aujourd'hui".
        g.MapPost("/{id:guid}/used", (Guid id, DayInput r, HttpContext http, AppDbContext db, TimeProvider clock) =>
            Change(id, http, db, clock, r.Today, (x, day) => x.LastUsedOn = day));

        // "Utilisé" on an item typed by hand: the member says which food of the database it is, so eating it can be logged
        // (and the next times, logging that food counts as a use). The name and the rest stay as the member wrote them.
        g.MapPost("/{id:guid}/link", async (Guid id, LinkInput r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (!await db.Foods.AsNoTracking().Visible(p.Id).AnyAsync(f => f.Id == r.FoodId)) return Results.Problem("Aliment introuvable.", statusCode: 400);
            return await Change(id, http, db, clock, r.Today, (x, _) => x.FoodId = r.FoodId);
        });

        // "Épuisé": goes to "À racheter".
        g.MapPost("/{id:guid}/out", (Guid id, DayInput r, HttpContext http, AppDbContext db, TimeProvider clock) =>
            Change(id, http, db, clock, r.Today, (x, day) => x.Out = true));

        // "Racheté": back in stock, as new.
        g.MapPost("/{id:guid}/restock", (Guid id, DayInput r, HttpContext http, AppDbContext db, TimeProvider clock) =>
            Change(id, http, db, clock, r.Today, (x, day) => { (x.Out, x.AddedOn, x.LastUsedOn, x.ExpiresOn) = (false, day, null, r.ExpiresOn); }));

        g.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            await db.FridgeItems.Where(x => x.Id == id && x.ProfileId == p.Id).ExecuteDeleteAsync();
            return Results.NoContent();
        });
    }

    private static async Task<IResult> Change(Guid id, HttpContext http, AppDbContext db, TimeProvider clock, DateOnly today, Action<FridgeItem, DateOnly> apply)
    {
        var p = await TrackingEndpoints.ProfileAsync(db, http);
        if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
        var x = await db.FridgeItems.FirstOrDefaultAsync(i => i.Id == id && i.ProfileId == p.Id);
        if (x is null) return Results.NotFound();
        var day = Today(today, clock);
        apply(x, day);
        x.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        return Results.Ok(ToDto(x, day));
    }

    public const string Units = "unité(s)";

    /// <summary>Factor from a fridge unit to the food's unit (g, ml or unit); null when they do not match.</summary>
    internal static double? Factor(string? unit, FoodUnit foodUnit) => (unit?.Trim().ToLowerInvariant(), foodUnit) switch
    {
        ("g", FoodUnit.Gram) or ("ml", FoodUnit.Milliliter) or ("unité(s)", FoodUnit.Unit) => 1,
        ("kg", FoodUnit.Gram) or ("l", FoodUnit.Milliliter) => 1000,
        // Package sizes are read as 1 ml ≈ 1 g.
        ("ml", FoodUnit.Gram) or ("g", FoodUnit.Milliliter) => 1,
        ("l", FoodUnit.Gram) or ("kg", FoodUnit.Milliliter) => 1000,
        _ => null,
    };

    /// <summary>An amount in the food's unit, shown in kg/l from 1,000.</summary>
    private static (double, string) Display(double amount, FoodUnit unit) => unit switch
    {
        FoodUnit.Unit => (Math.Round(amount, 2), Units),
        FoodUnit.Milliliter => amount >= 1000 ? (Math.Round(amount / 1000, 2), "l") : (Math.Round(amount), "ml"),
        _ => amount >= 1000 ? (Math.Round(amount / 1000, 2), "kg") : (Math.Round(amount), "g"),
    };

    /// <summary>
    /// Logging a food: every matching item counts as used; when deduct, the quantity eaten is taken off the item
    /// that expires first (if its unit matches). Never below 0, never marked "épuisé" here (the member confirms).
    /// </summary>
    internal static async Task<FridgeUse?> UseAsync(AppDbContext db, Guid profileId, Food food, double quantity, DateOnly date, bool deduct)
    {
        var items = await db.FridgeItems.Where(x => x.ProfileId == profileId && x.FoodId == food.Id && !x.Out).ToListAsync();
        if (items.Count == 0) return null;
        foreach (var x in items) if (x.LastUsedOn is null || x.LastUsedOn < date) x.LastUsedOn = date;
        FridgeUse? use = null;
        var target = items.Where(x => x.Quantity is > 0 && Factor(x.Unit, food.Unit) is not null)
            .OrderBy(x => x.ExpiresOn ?? DateOnly.MaxValue).ThenBy(x => x.AddedOn).FirstOrDefault();
        if (deduct && target is not null)
        {
            var before = target.Quantity!.Value;
            var after = Math.Max(0, Math.Round(before - quantity / Factor(target.Unit, food.Unit)!.Value, 2));
            target.Quantity = after;
            target.UpdatedAt = DateTimeOffset.UtcNow;
            use = new FridgeUse(target.Id, target.Name, before, after, target.Unit);
        }
        else
        {
            var x = items.OrderBy(i => i.ExpiresOn ?? DateOnly.MaxValue).First();
            use = new FridgeUse(x.Id, x.Name, null, null, x.Unit);
        }
        await db.SaveChangesAsync();
        return use;
    }

    /// <summary>Where a scanned product most likely goes (the member can change it).</summary>
    public static FridgeLocation GuessLocation(string name)
    {
        var n = TextNormalizer.Normalize(name);
        if (FreezerRx().IsMatch(n)) return FridgeLocation.Freezer;
        if (FridgeRx().IsMatch(n)) return FridgeLocation.Fridge;
        return FridgeLocation.Pantry;
    }

    [GeneratedRegex(@"\b(surgel|congel|glace|creme glacee|frozen|sorbet|popsicle|pizza congel)")]
    private static partial Regex FreezerRx();

    [GeneratedRegex(@"\b(lait|yogourt|yaourt|yogurt|fromage|cheddar|mozzarella|creme\b|beurre(?! d.arachide)|margarine|oeuf|jambon|bacon|saucisse|saucisson|salami|charcuterie|poulet|boeuf|porc|dinde|veau|agneau|viande|poisson|saumon|thon frais|crevette|tofu|tempeh|houmous|hummus|kefir|cottage|ricotta|feta|salade|laitue|epinard|legume|fruit|jus d.orange|boisson d.amande|boisson de soya|trempette|pesto|pates fraiches|tortellini|ravioli|smoothie)")]
    private static partial Regex FridgeRx();

    /// <summary>The device's day if plausible (±1 day of UTC), else today in UTC.</summary>
    private static DateOnly Today(DateOnly? fromDevice, TimeProvider clock)
    {
        var utc = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        return fromDevice is { } d && Math.Abs(d.DayNumber - utc.DayNumber) <= 1 ? d : utc;
    }

    private static async Task<(FridgeItem? Item, string? Error)> BuildAsync(AppDbContext db, Guid profileId, ItemInput r, DateOnly today)
    {
        string? name = r.Name?.Trim();
        if (r.FoodId is { } fid)
        {
            var food = await db.Foods.AsNoTracking().Visible(profileId).FirstOrDefaultAsync(f => f.Id == fid);
            if (food is null) return (null, "Aliment introuvable.");
            if (string.IsNullOrEmpty(name)) name = food.Name;
        }
        if (string.IsNullOrEmpty(name) || name.Length > 120) return (null, "Nom requis (120 caractères au plus).");
        if (r.Quantity is < 0 or > 100000) return (null, "Quantité invalide.");
        if (r.Unit is { Length: > 20 }) return (null, "Unité invalide.");
        if (!Enum.IsDefined(r.Location)) return (null, "Emplacement invalide.");
        if (r.ExpiresOn is { } e && (e < today.AddDays(-30) || e > today.AddYears(3))) return (null, "Date d'expiration invalide.");
        return (new FridgeItem
        {
            ProfileId = profileId, FoodId = r.FoodId, Name = name, Quantity = r.Quantity, Unit = string.IsNullOrWhiteSpace(r.Unit) ? null : r.Unit.Trim(),
            Location = r.Location, AddedOn = today, ExpiresOn = r.ExpiresOn, Out = r.Out,
        }, null);
    }

    /// <summary>Status: expired, soon (≤ 2 days), unused (14 days without use, freezer excepted), ok.</summary>
    internal static ItemDto ToDto(FridgeItem x, DateOnly today)
    {
        int? left = x.ExpiresOn is { } e ? e.DayNumber - today.DayNumber : null;
        var unused = today.DayNumber - (x.LastUsedOn ?? x.AddedOn).DayNumber;
        var status = left < 0 ? "expired" : left <= SoonDays ? "soon"
            : x.Location != FridgeLocation.Freezer && unused >= UnusedDays ? "unused" : "ok";
        return new ItemDto(x.Id, x.Name, x.FoodId, x.Quantity, x.Unit, x.Location, x.AddedOn, x.ExpiresOn, x.LastUsedOn, x.Out, left, unused, status);
    }
}
