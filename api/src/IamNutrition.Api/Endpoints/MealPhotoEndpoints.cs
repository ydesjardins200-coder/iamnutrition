using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.MealPhoto;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Meal photo (Premium): the photo is analysed, matched to our foods, then discarded. The member confirms the
/// foods and quantities before anything goes to the journal. Explicit consent first (Law 25).
/// </summary>
public static class MealPhotoEndpoints
{
    public sealed record PhotoStatus(bool Enabled, bool Consented, int RemainingToday, int DailyLimit);
    public sealed record ConsentRequest(bool Consent);
    public sealed record PhotoItem(string Label, double Grams, double Confidence, List<FoodEndpoints.FoodDto> Candidates, int? FoodId, double? Quantity);
    public sealed record PhotoAnalysis(List<PhotoItem> Items, int RemainingToday);
    public sealed record LabelReading(LabelValues Values, int RemainingToday);

    private static readonly HashSet<string> MediaTypes = ["image/jpeg", "image/png", "image/webp"];
    private static readonly HashSet<string> StopWords = ["de", "du", "des", "la", "le", "les", "au", "aux", "et", "en", "a", "d", "l", "avec", "sans"];

    public static void MapMealPhoto(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/journal/photo").WithTags("Meal photo").RequireAuthorization(Features.Policy(Features.MealPhoto));

        g.MapGet("/status", async (HttpContext http, AppDbContext db, IMealPhotoAnalyzer analyzer, IOptions<MealPhotoOptions> o, FeatureStore features, TimeProvider clock) =>
        {
            var limit = await features.LimitAsync(Features.MealPhoto, o.Value.DailyLimit);
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Ok(new PhotoStatus(false, false, 0, limit));
            return Results.Ok(new PhotoStatus(analyzer.Enabled, p.PhotoConsentAt is not null, await RemainingAsync(db, p.Id, limit, clock), limit));
        });

        g.MapPut("/consent", async (ConsentRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            p.PhotoConsentAt = r.Consent ? clock.GetUtcNow() : null;
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        g.MapPost("/", async (IFormFile? photo, HttpContext http, AppDbContext db, IMealPhotoAnalyzer analyzer, IOptions<MealPhotoOptions> opt, FeatureStore features, NutritionEngine engine, TimeProvider clock, CancellationToken ct) =>
        {
            var o = opt.Value;
            var limit = await features.LimitAsync(Features.MealPhoto, o.DailyLimit);
            if (!analyzer.Enabled) return Results.Problem("L'analyse de photo n'est pas encore offerte.", statusCode: 404);
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (p.PhotoConsentAt is null) return Results.Problem("Ton consentement est requis avant d'envoyer une photo.", statusCode: 409);
            if (photo is null || photo.Length == 0) return Results.Problem("Aucune photo reçue.", statusCode: 400);
            if (photo.Length > o.MaxBytes) return Results.Problem("Photo trop lourde.", statusCode: 400);
            if (!MediaTypes.Contains(photo.ContentType)) return Results.Problem("Format accepté : JPEG, PNG ou WebP.", statusCode: 400);
            var remaining = await RemainingAsync(db, p.Id, limit, clock);
            if (remaining <= 0) return Results.Problem($"Tu as atteint la limite de {limit} photos aujourd'hui. Ajoute tes aliments par la recherche.", statusCode: 429);

            byte[] bytes;
            using (var ms = new MemoryStream()) { await photo.CopyToAsync(ms, ct); bytes = ms.ToArray(); }
            var (result, items) = await analyzer.AnalyzeAsync(bytes, photo.ContentType, ct);
            bytes = [];
            if (result == PhotoResult.Unavailable) return Results.Problem("L'analyse ne répond pas pour le moment. Ajoute tes aliments par la recherche.", statusCode: 503);

            db.MealPhotoUsages.Add(new MealPhotoUsage { ProfileId = p.Id, CreatedAt = clock.GetUtcNow(), Items = items.Count });
            await db.SaveChangesAsync(ct);
            if (result == PhotoResult.NotFood) return Results.Problem("Aucun aliment reconnu sur cette photo. Essaie une photo plus nette, vue de haut.", statusCode: 422);

            var list = new List<PhotoItem>();
            foreach (var it in items)
            {
                var candidates = await MatchAsync(db, it.Name, 4, p.Id, ct, engine);
                var best = candidates.FirstOrDefault();
                list.Add(new PhotoItem(it.Name, it.Grams, Math.Round(it.Confidence, 2), candidates.Select(FoodEndpoints.ToDto).ToList(),
                    best?.Id, best is null ? null : Quantity(best, it.Grams, engine)));
            }
            return Results.Ok(new PhotoAnalysis(list, remaining - 1));
        }).DisableAntiforgery().RequireRateLimiting("public");

        // Photo of a nutrition facts table ("TVN"): the values for the printed serving, to check and save as one of the
        // member's foods. Same consent and same daily limit as meal photos; the photo is discarded.
        g.MapPost("/label", async (IFormFile? photo, HttpContext http, AppDbContext db, INutritionLabelReader reader, IOptions<MealPhotoOptions> opt, FeatureStore features, TimeProvider clock, CancellationToken ct) =>
        {
            var o = opt.Value;
            var limit = await features.LimitAsync(Features.MealPhoto, o.DailyLimit);
            if (!reader.Enabled) return Results.Problem("La lecture d'étiquette n'est pas encore offerte.", statusCode: 404);
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (p.PhotoConsentAt is null) return Results.Problem("Ton consentement est requis avant d'envoyer une photo.", statusCode: 409);
            if (photo is null || photo.Length == 0) return Results.Problem("Aucune photo reçue.", statusCode: 400);
            if (photo.Length > o.MaxBytes) return Results.Problem("Photo trop lourde.", statusCode: 400);
            if (!MediaTypes.Contains(photo.ContentType)) return Results.Problem("Format accepté : JPEG, PNG ou WebP.", statusCode: 400);
            var remaining = await RemainingAsync(db, p.Id, limit, clock);
            if (remaining <= 0) return Results.Problem($"Tu as atteint la limite de {limit} photos aujourd'hui. Entre les valeurs à la main.", statusCode: 429);

            byte[] bytes;
            using (var ms = new MemoryStream()) { await photo.CopyToAsync(ms, ct); bytes = ms.ToArray(); }
            var (result, values) = await reader.ReadAsync(bytes, photo.ContentType, ct);
            bytes = [];
            if (result == PhotoResult.Unavailable) return Results.Problem("La lecture ne répond pas pour le moment. Entre les valeurs à la main.", statusCode: 503);
            db.MealPhotoUsages.Add(new MealPhotoUsage { ProfileId = p.Id, CreatedAt = clock.GetUtcNow(), Items = values is null ? 0 : 1 });
            await db.SaveChangesAsync(ct);
            if (values is null) return Results.Problem("Aucun tableau de la valeur nutritive lisible. Essaie une photo plus nette, bien droite.", statusCode: 422);
            return Results.Ok(new LabelReading(values, remaining - 1));
        }).DisableAntiforgery().RequireRateLimiting("public");
    }

    private static async Task<int> RemainingAsync(AppDbContext db, Guid profileId, int limit, TimeProvider clock)
    {
        var since = clock.GetUtcNow().AddDays(-1);
        var used = await db.MealPhotoUsages.CountAsync(x => x.ProfileId == profileId && !x.FromText && x.CreatedAt >= since);
        return Math.Max(0, limit - used);
    }

    private static readonly string[] DishWords = [" au ", " aux ", " a la ", " avec ", "sandwich", "sauce", "pane", "frit", "frites"];

    /// <summary>
    /// Foods whose name holds the most words of the label. Whole words count more than parts ("pomme" ≠ "pommes de terre"),
    /// everyday foods and the member's own usual foods come first, prepared dishes ("poulet au beurre") last unless asked for.
    /// </summary>
    internal static async Task<List<Food>> MatchAsync(AppDbContext db, string label, int take, Guid? profileId = null, CancellationToken ct = default, NutritionEngine? engine = null)
    {
        var norm = TextNormalizer.Normalize(label.Replace("'", " ").Replace("’", " "));
        var words = norm.Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(w => w.Length > 1 && !StopWords.Contains(w)).Distinct().ToList();
        if (words.Count == 0) return [];
        var pool = new Dictionary<int, Food>();
        foreach (var w in words)
            foreach (var f in await db.Foods.AsNoTracking().Visible(profileId).Where(f => f.NormalizedName.Contains(w)).Take(200).ToListAsync(ct))
                pool.TryAdd(f.Id, f);
        HashSet<int> usual = [];
        if (profileId is { } pid && pool.Count > 0)
        {
            var ids = pool.Keys.ToList();
            usual = (await db.FoodLog.AsNoTracking().Where(e => e.ProfileId == pid && ids.Contains(e.FoodId)).Select(e => e.FoodId).Distinct().ToListAsync(ct)).ToHashSet();
        }
        var asked = " " + norm + " ";
        double Score(Food f)
        {
            var name = " " + f.NormalizedName.Replace(",", " ").Replace("'", " ").Replace("’", " ").Replace("(", " ").Replace(")", " ") + " ";
            var tokens = name.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            double s = 0;
            foreach (var w in words)
                s += tokens.Contains(w) ? 1 : tokens.Any(t => t.StartsWith(w) && t.Length <= w.Length + 1) ? 0.8 : f.NormalizedName.Contains(w) ? 0.4 : 0;
            if (tokens.Length > 0 && (tokens[0] == words[0] || tokens[0] == words[0] + "s")) s += 0.5;
            if (engine?.IsEveryday(f.NormalizedName) == true) s += 0.6;
            if (usual.Contains(f.Id)) s += 0.8;
            if (DishWords.Any(d => name.Contains(d) && !asked.Contains(d))) s -= 0.6;
            // Compound names: "pomme de terre" is not a "pomme", "beurre d'arachide" is not "beurre".
            foreach (var w in words)
                if ((name.Contains($" {w} de ") || name.Contains($" {w} d ")) && !asked.Contains($" {w} de ") && !asked.Contains($" {w} d ")) s -= 0.7;
            return s;
        }
        return pool.Values
            .Select(f => (f, score: Score(f)))
            .Where(x => x.score >= Math.Max(0.8, words.Count / 2.0))
            .OrderByDescending(x => x.score).ThenBy(x => x.f.Name.Length)
            .Take(take).Select(x => x.f).ToList();
    }

    /// <summary>Quantity in the food's unit from the estimated grams (ml ≈ g; a "unit" food gets the number of portions).</summary>
    internal static double Quantity(Food f, double grams, NutritionEngine engine) => f.Unit switch
    {
        FoodUnit.Unit => engine.RoundPortion(1, FoodUnit.Unit),
        _ => engine.RoundPortion(grams, f.Unit),
    };
}
