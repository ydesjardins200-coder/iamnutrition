using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Badges: computed from what the member already did (journal, habits, fridge, recipes), nothing stored.
/// Each one has a goal and the member's progress toward it.
/// </summary>
public static class BadgeEndpoints
{
    public sealed record BadgeDto(string Code, string Name, string Description, int Progress, int Goal, bool Earned);

    public static void MapBadges(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/badges", async (HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            return Results.Ok(await ComputeAsync(db, p, engine, clock));
        }).RequireAuthorization().WithTags("Journal");
    }

    /// <summary>Longest run of consecutive days in a set of dates.</summary>
    public static int LongestRun(IEnumerable<DateOnly> dates)
    {
        var sorted = dates.Distinct().OrderBy(d => d).ToList();
        int best = 0, run = 0;
        for (var i = 0; i < sorted.Count; i++)
        {
            run = i > 0 && sorted[i].DayNumber == sorted[i - 1].DayNumber + 1 ? run + 1 : 1;
            best = Math.Max(best, run);
        }
        return best;
    }

    internal static async Task<List<BadgeDto>> ComputeAsync(AppDbContext db, Profile p, NutritionEngine engine, TimeProvider clock)
    {
        var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        var since = today.AddDays(-365);
        var entries = await db.FoodLog.AsNoTracking().Include(e => e.Food)
            .Where(e => e.ProfileId == p.Id && e.Date > since && e.Date <= today.AddDays(1)).ToListAsync();
        var days = entries.GroupBy(e => e.Date)
            .Select(d => d.Aggregate(NutrientTotals.Zero, (a, e) => a + NutritionEngine.ForQuantity(e.Food!.ToNutrients(), e.Quantity))).ToList();
        var t = NutritionEndpoints.TargetsFor(p, engine, clock);
        var proteinDays = t is null ? 0 : days.Count(d => d.ProteinG >= t.ProteinG.Min);
        var longest = LongestRun(entries.Select(e => e.Date));

        var habits = await db.HabitLogs.AsNoTracking().Where(h => h.ProfileId == p.Id && h.Date > since).ToListAsync();
        var waterTarget = t is null ? 8 : (int)Math.Round(t.WaterCups);
        var checkable = HabitCodes.For(p.FastingHabit).ToList();
        var allowed = HabitCodes.Allowed(p.FastingHabit);
        var allHabitDays = habits.Count(h => h.WaterCups >= waterTarget && System.Numerics.BitOperations.PopCount((uint)(h.HabitsMask & allowed)) >= checkable.Count);
        var waterRun = LongestRun(habits.Where(h => h.WaterCups >= waterTarget).Select(h => h.Date));

        var scanned = entries.Any(e => e.Food!.Source == "off")
            || await db.FridgeItems.AnyAsync(x => x.ProfileId == p.Id && x.Food != null && x.Food.Source == "off");
        var fridgeUsed = await db.FridgeItems.CountAsync(x => x.ProfileId == p.Id && x.LastUsedOn != null);
        var recipes = await db.Foods.CountAsync(f => f.OwnerProfileId == p.Id && f.Source == "recipe");
        var weighIns = await db.WeightLog.CountAsync(w => w.ProfileId == p.Id);

        BadgeDto B(string code, string name, string desc, int progress, int goal) => new(code, name, desc, Math.Min(progress, goal), goal, progress >= goal);
        return
        [
            B("first", "Premier pas", "Note ton premier aliment.", entries.Count > 0 ? 1 : 0, 1),
            B("streak7", "Une semaine", "Note tes repas 7 jours de suite.", longest, 7),
            B("streak30", "Un mois", "Note tes repas 30 jours de suite.", longest, 30),
            B("protein", "Costaud", "Atteins ta cible de protéines 5 jours.", proteinDays, 5),
            B("protein30", "Bâti solide", "Atteins ta cible de protéines 30 jours.", proteinDays, 30),
            B("habits", "Constance", "Coche toutes tes habitudes 3 jours.", allHabitDays, 3),
            B("water", "Hydraté", "Bois ton eau 7 jours de suite.", waterRun, 7),
            B("scan", "Premier scan", "Scanne un code-barres.", scanned ? 1 : 0, 1),
            B("fridge", "Zéro gaspi", "Utilise 10 aliments de ton frigo.", fridgeUsed, 10),
            B("chef", "Chef", "Crée ta première recette.", recipes, 1),
            B("weigh", "Sur la balance", "Note 4 pesées.", weighIns, 4),
        ];
    }
}
