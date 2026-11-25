using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// "Mon frigo": the member's food at home (fridge, freezer, pantry), what expires soon, what has not been used
/// for a while, and "À racheter" (finished items). Dates come from the member's device (its local day).
/// </summary>
public static class FridgeEndpoints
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

        // "Utilisé aujourd'hui".
        g.MapPost("/{id:guid}/used", (Guid id, DayInput r, HttpContext http, AppDbContext db, TimeProvider clock) =>
            Change(id, http, db, clock, r.Today, (x, day) => x.LastUsedOn = day));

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
