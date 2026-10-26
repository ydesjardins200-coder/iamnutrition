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

    private static readonly HashSet<string> MediaTypes = ["image/jpeg", "image/png", "image/webp"];
    private static readonly HashSet<string> StopWords = ["de", "du", "des", "la", "le", "les", "au", "aux", "et", "en", "a", "d", "l", "avec", "sans"];

    public static void MapMealPhoto(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/journal/photo").WithTags("Meal photo").RequireAuthorization(Policies.Premium);

        g.MapGet("/status", async (HttpContext http, AppDbContext db, IMealPhotoAnalyzer analyzer, IOptions<MealPhotoOptions> o, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Ok(new PhotoStatus(false, false, 0, o.Value.DailyLimit));
            return Results.Ok(new PhotoStatus(analyzer.Enabled, p.PhotoConsentAt is not null, await RemainingAsync(db, p.Id, o.Value, clock), o.Value.DailyLimit));
        });

        g.MapPut("/consent", async (ConsentRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            p.PhotoConsentAt = r.Consent ? clock.GetUtcNow() : null;
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        g.MapPost("/", async (IFormFile? photo, HttpContext http, AppDbContext db, IMealPhotoAnalyzer analyzer, IOptions<MealPhotoOptions> opt, NutritionEngine engine, TimeProvider clock, CancellationToken ct) =>
        {
            var o = opt.Value;
            if (!analyzer.Enabled) return Results.Problem("L'analyse de photo n'est pas encore offerte.", statusCode: 404);
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (p.PhotoConsentAt is null) return Results.Problem("Ton consentement est requis avant d'envoyer une photo.", statusCode: 409);
            if (photo is null || photo.Length == 0) return Results.Problem("Aucune photo reçue.", statusCode: 400);
            if (photo.Length > o.MaxBytes) return Results.Problem("Photo trop lourde.", statusCode: 400);
            if (!MediaTypes.Contains(photo.ContentType)) return Results.Problem("Format accepté : JPEG, PNG ou WebP.", statusCode: 400);
            var remaining = await RemainingAsync(db, p.Id, o, clock);
            if (remaining <= 0) return Results.Problem($"Tu as atteint la limite de {o.DailyLimit} photos aujourd'hui. Ajoute tes aliments par la recherche.", statusCode: 429);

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
                var candidates = await MatchAsync(db, it.Name, 4, p.Id, ct);
                var best = candidates.FirstOrDefault();
                list.Add(new PhotoItem(it.Name, it.Grams, Math.Round(it.Confidence, 2), candidates.Select(FoodEndpoints.ToDto).ToList(),
                    best?.Id, best is null ? null : Quantity(best, it.Grams, engine)));
            }
            return Results.Ok(new PhotoAnalysis(list, remaining - 1));
        }).DisableAntiforgery().RequireRateLimiting("public");
    }

    private static async Task<int> RemainingAsync(AppDbContext db, Guid profileId, MealPhotoOptions o, TimeProvider clock)
    {
        var since = clock.GetUtcNow().AddDays(-1);
        var used = await db.MealPhotoUsages.CountAsync(x => x.ProfileId == profileId && x.CreatedAt >= since);
        return Math.Max(0, o.DailyLimit - used);
    }

    /// <summary>Foods whose name holds the most words of the label; ties: names starting with the label, then shorter names.</summary>
    internal static async Task<List<Food>> MatchAsync(AppDbContext db, string label, int take, Guid? profileId = null, CancellationToken ct = default)
    {
        var norm = TextNormalizer.Normalize(label.Replace("'", " ").Replace("’", " "));
        var words = norm.Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(w => w.Length > 1 && !StopWords.Contains(w)).Distinct().ToList();
        if (words.Count == 0) return [];
        var pool = new Dictionary<int, Food>();
        foreach (var w in words)
            foreach (var f in await db.Foods.AsNoTracking().Visible(profileId).Where(f => f.NormalizedName.Contains(w)).Take(150).ToListAsync(ct))
                pool.TryAdd(f.Id, f);
        return pool.Values
            .Select(f => (f, score: words.Count(w => f.NormalizedName.Contains(w)) - (f.NormalizedName.StartsWith(words[0]) ? 0 : 0.5)))
            .Where(x => x.score >= Math.Max(1, words.Count / 2.0) - 0.5)
            .OrderByDescending(x => x.score).ThenBy(x => x.f.Name.Length)
            .Take(take).Select(x => x.f).ToList();
    }

    /// <summary>Quantity in the food's unit from the estimated grams (ml ≈ g; a "unit" food gets the number of portions).</summary>
    private static double Quantity(Food f, double grams, NutritionEngine engine) => f.Unit switch
    {
        FoodUnit.Unit => engine.RoundPortion(1, FoodUnit.Unit),
        _ => engine.RoundPortion(grams, f.Unit),
    };
}
