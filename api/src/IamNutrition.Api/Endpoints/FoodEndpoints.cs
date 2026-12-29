using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Foods;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

public static partial class FoodEndpoints
{
    public sealed record FoodDto(int Id, string Name, FoodGroup Group, FoodUnit Unit, double Portion,
        double Kcal, double ProteinG, double CarbG, double FatG, double? FibreG, bool Mine = false, bool Recipe = false,
        double? ServingQuantity = null, string? ServingLabel = null, double? SodiumMg = null, double? SatFatG = null, double? SugarG = null, int? GlycemicIndex = null, string? ImageUrl = null);

    private const int MaxFavorites = 300;
    /// <summary>Matches read for the ranking of one search.</summary>
    private const int MaxRanked = 600;

    public sealed record ComputeItem(int FoodId, double Quantity);

    internal static FoodDto ToDto(Food f) => new(f.Id, f.Name, f.Group, f.Unit, f.Portion, f.Kcal, f.ProteinG, f.CarbG, f.FatG, f.FibreG, f.OwnerProfileId != null, f.Source == "recipe",
        f.ServingQuantity > 0 ? f.ServingQuantity : null, f.ServingQuantity > 0 ? f.ServingLabel : null, f.SodiumMg, f.SatFatG, f.SugarG, f.GlycemicIndex, f.ImageUrl);

    /// <summary>Profile of the signed-in member (null for an account without profile).</summary>
    internal static Task<Guid?> CallerProfileIdAsync(AppDbContext db, HttpContext http)
    {
        var uid = http.User.UserId();
        return db.Profiles.Where(p => p.UserId == uid).Select(p => (Guid?)p.Id).FirstOrDefaultAsync();
    }

    /// <summary>Active foods of the shared database, plus the member's own foods and recipes. Nobody sees another member's foods.</summary>
    internal static IQueryable<Food> Visible(this IQueryable<Food> q, Guid? profileId) =>
        q.Where(f => f.IsActive && (f.OwnerProfileId == null || f.OwnerProfileId == profileId));

    public static void MapFoods(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/foods").WithTags("Foods").RequireAuthorization();

        // Accent-insensitive search; every word must appear. Order: FoodSearchRanking (everyday foods before the rest).
        g.MapGet("/", async (string? q, FoodGroup? group, int? take, HttpContext http, AppDbContext db, NutritionEngine engine) =>
        {
            var n = Math.Clamp(take ?? 20, 1, 50);
            var pid = await CallerProfileIdAsync(db, http);
            var query = db.Foods.AsNoTracking().Visible(pid);
            if (group is { } gr) query = query.Where(f => f.Group == gr);
            var norm = TextNormalizer.Normalize(q);
            foreach (var word in norm.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                query = query.Where(f => f.NormalizedName.Contains(word));
            List<FoodDto> list;
            if (norm.Length == 0 && group is not null)
            {
                var all = await query.Select(f => new FoodSearchRanking.Candidate(f.Id, f.NormalizedName, f.Name, f.OwnerProfileId != null, f.Source == ExtraFoodSeeder.Source)).ToListAsync();
                var ids = FoodSearchRanking.Browse(all, engine.Settings.EverydayFoods, n);
                var rows = await db.Foods.AsNoTracking().Where(f => ids.Contains(f.Id)).ToDictionaryAsync(f => f.Id);
                list = ids.Where(rows.ContainsKey).Select(id => ToDto(rows[id])).ToList();
            }
            else if (norm.Length == 0)
            {
                // No query: the first foods by name, as before.
                list = await query
                    .OrderBy(f => f.OwnerProfileId == null ? 1 : 0)
                    .ThenBy(f => f.Source == ExtraFoodSeeder.Source ? 1 : 0)
                    .ThenBy(f => f.Name.Length).ThenBy(f => f.Name)
                    .Take(n)
                    .Select(f => new FoodDto(f.Id, f.Name, f.Group, f.Unit, f.Portion, f.Kcal, f.ProteinG, f.CarbG, f.FatG, f.FibreG, f.OwnerProfileId != null, f.Source == "recipe",
                        f.ServingQuantity > 0 ? f.ServingQuantity : null, f.ServingQuantity > 0 ? f.ServingLabel : null, f.SodiumMg, f.SatFatG, f.SugarG, f.GlycemicIndex, f.ImageUrl))
                    .ToListAsync();
            }
            else
            {
                // A light copy of the matches (the database holds a few thousand foods), ranked here, then the best ones in full.
                var matches = await query
                    .OrderBy(f => f.NormalizedName.StartsWith(norm) ? 0 : 1).ThenBy(f => f.Name.Length).ThenBy(f => f.Id)
                    .Take(MaxRanked)
                    .Select(f => new FoodSearchRanking.Candidate(f.Id, f.NormalizedName, f.Name, f.OwnerProfileId != null, f.Source == ExtraFoodSeeder.Source))
                    .ToListAsync();
                var ids = FoodSearchRanking.Rank(matches, norm, engine.Settings.EverydayFoods, n);
                var rows = await db.Foods.AsNoTracking().Where(f => ids.Contains(f.Id)).ToDictionaryAsync(f => f.Id);
                list = ids.Where(rows.ContainsKey).Select(id => ToDto(rows[id])).ToList();
            }
            // Nothing found: count the term (no user) so the team knows what to add (Admin › Aliments).
            if (list.Count == 0 && group is null && norm.Length is >= 3 and <= 80 && pid is not null)
            {
                var n2 = await db.FoodSearchMisses.Where(x => x.Term == norm)
                    .ExecuteUpdateAsync(x => x.SetProperty(m => m.Count, m => m.Count + 1).SetProperty(m => m.LastAt, DateTimeOffset.UtcNow));
                if (n2 == 0)
                {
                    db.FoodSearchMisses.Add(new FoodSearchMiss { Term = norm, Count = 1 });
                    try { await db.SaveChangesAsync(); } catch (DbUpdateException) { /* same term saved at the same time */ }
                }
            }
            return Results.Ok(list);
        });

        // Usual foods for a meal, for a member who has no recent food yet (the same for everyone: shared foods only).
        g.MapGet("/starters", async (MealType? meal, AppDbContext db, Microsoft.Extensions.Caching.Memory.IMemoryCache cache) =>
        {
            var m = meal ?? MealType.Breakfast;
            var list = await Microsoft.Extensions.Caching.Memory.CacheExtensions.GetOrCreateAsync(cache, $"food-starters:{m}", async e =>
            {
                e.AbsoluteExpirationRelativeToNow = TimeSpan.FromHours(1);
                var found = new List<FoodDto>();
                foreach (var prefix in FoodSearchRanking.Starters[m])
                {
                    var f = await db.Foods.AsNoTracking()
                        .Where(x => x.IsActive && x.OwnerProfileId == null && x.NormalizedName.StartsWith(prefix))
                        .OrderBy(x => x.Source == ExtraFoodSeeder.Source ? 1 : 0).ThenBy(x => x.Name.Length).ThenBy(x => x.Name)
                        .FirstOrDefaultAsync();
                    if (f is not null && found.All(x => x.Id != f.Id)) found.Add(ToDto(f));
                }
                return found;
            });
            return Results.Ok(list);
        });

        g.MapGet("/{id:int}", async (int id, HttpContext http, AppDbContext db) =>
        {
            var pid = await CallerProfileIdAsync(db, http);
            return await db.Foods.AsNoTracking().Where(f => f.Id == id && (f.OwnerProfileId == null || f.OwnerProfileId == pid))
                .FirstOrDefaultAsync() is { } f ? Results.Ok(ToDto(f)) : Results.NotFound();
        });

        // Favorites: the member's starred foods (active ones only), most recent first.
        g.MapGet("/favorites", async (HttpContext http, AppDbContext db) =>
        {
            var pid = await CallerProfileIdAsync(db, http);
            if (pid is null) return Results.Ok(Array.Empty<FoodDto>());
            var list = await db.FavoriteFoods.AsNoTracking().Where(x => x.ProfileId == pid).OrderByDescending(x => x.CreatedAt)
                .Select(x => x.Food!).Visible(pid).ToListAsync();
            return Results.Ok(list.Select(ToDto));
        });

        g.MapPut("/{id:int}/favorite", async (int id, HttpContext http, AppDbContext db) =>
        {
            var pid = await CallerProfileIdAsync(db, http);
            if (pid is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (!await db.Foods.Visible(pid).AnyAsync(f => f.Id == id)) return Results.NotFound();
            if (await db.FavoriteFoods.CountAsync(x => x.ProfileId == pid) >= MaxFavorites)
                return Results.Problem($"Maximum de {MaxFavorites} favoris.", statusCode: 400);
            if (!await db.FavoriteFoods.AnyAsync(x => x.ProfileId == pid && x.FoodId == id))
            {
                db.FavoriteFoods.Add(new FavoriteFood { ProfileId = pid.Value, FoodId = id });
                await db.SaveChangesAsync();
            }
            return Results.NoContent();
        });

        g.MapDelete("/{id:int}/favorite", async (int id, HttpContext http, AppDbContext db) =>
        {
            var pid = await CallerProfileIdAsync(db, http);
            await db.FavoriteFoods.Where(x => x.ProfileId == pid && x.FoodId == id).ExecuteDeleteAsync();
            return Results.NoContent();
        });

        // Barcode: our database first, then Open Food Facts (the product is saved, so the next scan is local).
        g.MapGet("/barcode/{code}", async (string code, AppDbContext db, IOpenFoodFacts off, CancellationToken ct) =>
        {
            var (food, error) = await BarcodeAsync(code, db, off, ct);
            return food is null ? error! : Results.Ok(ToDto(food));
        }).RequireRateLimiting("public");

        // Totals for a list of foods/quantities (meal, day).
        g.MapPost("/compute", async (List<ComputeItem> items, HttpContext http, AppDbContext db) =>
        {
            if (items.Count > 200) return Results.Problem("Trop d'éléments.", statusCode: 400);
            var ids = items.Select(i => i.FoodId).Distinct().ToList();
            var pid = await CallerProfileIdAsync(db, http);
            var foods = await db.Foods.AsNoTracking().Where(f => ids.Contains(f.Id) && (f.OwnerProfileId == null || f.OwnerProfileId == pid)).ToDictionaryAsync(f => f.Id);
            var missing = ids.Where(id => !foods.ContainsKey(id)).ToList();
            if (missing.Count > 0) return Results.Problem($"Aliment(s) introuvable(s) : {string.Join(", ", missing)}", statusCode: 400);
            return Results.Ok(NutritionEngine.Sum(items.Select(i => (foods[i.FoodId].ToNutrients(), i.Quantity))));
        });
    }

    /// <summary>Barcode: our database first, then Open Food Facts (the product is saved, so the next scan is local).</summary>
    internal static async Task<(Food? Food, IResult? Error)> BarcodeAsync(string code, AppDbContext db, IOpenFoodFacts off, CancellationToken ct)
    {
        if (!BarcodeRx().IsMatch(code)) return (null, Results.Problem("Code-barres invalide.", statusCode: 400));
        // UPC-A (12 digits) is the same product as EAN-13 with a leading 0.
        var codes = code.Length == 12 ? new[] { code, "0" + code } : code.Length == 13 && code[0] == '0' ? new[] { code, code[1..] } : new[] { code };
        var local = await db.Foods.Where(f => f.IsActive && f.OwnerProfileId == null && f.Barcode != null && codes.Contains(f.Barcode)).OrderBy(f => f.Id).FirstOrDefaultAsync(ct);
        if (local is not null)
        {
            // Scanned before the package serving was kept: look it up once (best effort, the food is returned either way).
            if (local.Source == "off" && (local.ServingQuantity is null || local.PackageQuantity is null))
            {
                var (r, prod) = await off.GetAsync(local.Barcode!, ct);
                if (r is OffResult.Found or OffResult.Incomplete or OffResult.NotFound)
                {
                    // Only fill what was never looked up: never overwrite a known serving.
                    if (local.ServingQuantity is null) (local.ServingQuantity, local.ServingLabel) = (prod?.ServingQuantity ?? 0, prod?.ServingLabel);
                    local.PackageQuantity ??= prod?.PackageQuantity ?? 0;
                    await db.SaveChangesAsync(ct);
                }
            }
            return (local, null);
        }

        foreach (var c in codes)
        {
            var (result, product) = await off.GetAsync(c, ct);
            switch (result)
            {
                case OffResult.Found:
                    var food = OpenFoodFactsClient.ToFood(product!);
                    db.Foods.Add(food);
                    await db.SaveChangesAsync(ct);
                    return (food, null);
                case OffResult.Incomplete:
                    return (null, Results.Problem("Produit trouvé, mais ses valeurs nutritives sont incomplètes. Cherche-le par son nom.", statusCode: 422));
                case OffResult.Unavailable:
                    return (null, Results.Problem("La recherche par code-barres est indisponible pour le moment. Cherche l'aliment par son nom.", statusCode: 503));
            }
        }
        return (null, Results.Problem("Produit introuvable. Cherche-le par son nom.", statusCode: 404));
    }

    [System.Text.RegularExpressions.GeneratedRegex(@"^\d{8}$|^\d{12,14}$")]
    private static partial System.Text.RegularExpressions.Regex BarcodeRx();
}
