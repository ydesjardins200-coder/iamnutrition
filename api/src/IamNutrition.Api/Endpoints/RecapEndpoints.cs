using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>Copy a meal (or a whole day) of the journal, and the weekly recap.</summary>
public static class RecapEndpoints
{
    public sealed record CopyRequest(DateOnly FromDate, MealType? FromMeal, DateOnly ToDate, MealType? ToMeal);
    public sealed record WeekRecap(
        DateOnly From, DateOnly To, int DaysLogged, double? AvgKcal, double? AvgProteinG, double? TargetKcal, double? TargetProteinG,
        int DaysOnTarget, int DaysProteinOk, double AvgWaterCups, double WaterTargetCups, int HabitsDone, int HabitsPossible,
        double? WeightStartKg, double? WeightEndKg, double? WeightChangeKg, int Streak, string Tip,
        WeekSodium? Sodium = null);

    /// <summary>
    /// Sodium and saturated fat of the week, against Health Canada daily values. Coverage = share of the logged
    /// calories whose food has a known sodium value (foods without it count as 0, so the averages are a minimum).
    /// </summary>
    public sealed record WeekSodium(double AvgSodiumMg, double AvgSatFatG, double SodiumDailyValueMg, double SatFatDailyValueG,
        double Coverage, List<Contributor> TopSodium);
    public sealed record Contributor(string Name, double SodiumMg);

    public static void MapRecap(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").RequireAuthorization();

        // Copy one meal (FromMeal) or the whole day (FromMeal null) to another day; ToMeal moves a meal to another meal.
        g.MapPost("/journal/copy", async (CopyRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            if (r.FromDate < new DateOnly(2020, 1, 1) || r.FromDate > today.AddDays(1) || r.ToDate < new DateOnly(2020, 1, 1) || r.ToDate > today.AddDays(1))
                return Results.Problem("Date invalide.", statusCode: 400);
            if (r.FromMeal is null && r.ToMeal is not null) return Results.Problem("Choisis le repas à copier.", statusCode: 400);
            if (r.FromDate == r.ToDate && (r.ToMeal ?? r.FromMeal) == r.FromMeal) return Results.Problem("Choisis un autre jour ou un autre repas.", statusCode: 400);

            var src = await db.FoodLog.AsNoTracking()
                .Where(e => e.ProfileId == p.Id && e.Date == r.FromDate && (r.FromMeal == null || e.Meal == r.FromMeal))
                .OrderBy(e => e.CreatedAt).Take(100).ToListAsync();
            if (src.Count == 0) return Results.Problem("Rien à copier.", statusCode: 400);
            var now = clock.GetUtcNow();
            db.FoodLog.AddRange(src.Select((e, k) => new FoodLogEntry
            {
                ProfileId = p.Id, Date = r.ToDate, Meal = r.ToMeal ?? e.Meal, FoodId = e.FoodId, Quantity = e.Quantity, CreatedAt = now.AddMilliseconds(k),
            }));
            await db.SaveChangesAsync();
            return Results.Ok(new { added = src.Count });
        }).WithTags("Journal");

        // Last 7 days ending on `end` (default: today).
        g.MapGet("/recap/week", async (DateOnly? end, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock,
            Microsoft.Extensions.Options.IOptions<NutritionSettings> settings) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            var to = end is { } e && e <= today && e >= new DateOnly(2020, 1, 7) ? e : today;
            return Results.Ok(await BuildAsync(db, p, to, engine, clock, settings.Value));
        }).WithTags("Journal");
    }

    internal static async Task<WeekRecap> BuildAsync(AppDbContext db, Profile p, DateOnly to, NutritionEngine engine, TimeProvider clock, NutritionSettings? settings = null)
    {
        var from = to.AddDays(-6);
        var t = NutritionEndpoints.TargetsFor(p, engine, clock);
        var entries = await db.FoodLog.AsNoTracking().Include(e => e.Food).Where(e => e.ProfileId == p.Id && e.Date >= from && e.Date <= to).ToListAsync();
        var days = entries.GroupBy(e => e.Date)
            .Select(d => d.Aggregate(NutrientTotals.Zero, (a, e) => a + NutritionEngine.ForQuantity(e.Food!.ToNutrients(), e.Quantity))).ToList();
        double? avgKcal = days.Count > 0 ? Math.Round(days.Average(d => d.Kcal)) : null;
        double? avgProt = days.Count > 0 ? Math.Round(days.Average(d => d.ProteinG)) : null;
        var onTarget = t is null ? 0 : days.Count(d => Math.Abs(d.Kcal - t.TargetKcal) <= t.TargetKcal * 0.10);
        var protOk = t is null ? 0 : days.Count(d => d.ProteinG >= t.ProteinG.Min);

        var habits = await db.HabitLogs.AsNoTracking().Where(h => h.ProfileId == p.Id && h.Date >= from && h.Date <= to).ToListAsync();
        var waterTarget = t is null ? 8 : Math.Round(t.WaterCups);
        var avgWater = Math.Round(habits.Sum(h => h.WaterCups) / 7.0, 1);
        var allowed = HabitCodes.Allowed(p.FastingHabit);
        var done = habits.Sum(h => System.Numerics.BitOperations.PopCount((uint)(h.HabitsMask & allowed)));
        var possible = HabitCodes.For(p.FastingHabit).Count() * 7;

        var weights = await db.WeightLog.AsNoTracking().Where(w => w.ProfileId == p.Id && w.Date >= from && w.Date <= to).OrderBy(w => w.Date).ToListAsync();
        double? wStart = weights.Count > 0 ? weights[0].WeightKg : null, wEnd = weights.Count > 0 ? weights[^1].WeightKg : null;
        double? change = weights.Count > 1 ? Math.Round(wEnd!.Value - wStart!.Value, 2) : null;
        var streak = await TrackingEndpoints.StreakAsync(db, p.Id, to);

        var sodium = Sodium(entries, days.Count, settings ?? new NutritionSettings());
        return new WeekRecap(from, to, days.Count, avgKcal, avgProt, t is null ? null : Math.Round(t.TargetKcal), t is null ? null : Math.Round(t.ProteinRefG),
            onTarget, protOk, avgWater, waterTarget, done, possible, wStart, wEnd, change, streak, Tip(days.Count, avgKcal, avgProt, avgWater, waterTarget, t), sodium);
    }

    /// <summary>Daily averages over the days logged; top 3 foods by sodium for the week (null when nothing logged).</summary>
    internal static WeekSodium? Sodium(List<FoodLogEntry> entries, int daysLogged, NutritionSettings s)
    {
        if (daysLogged == 0) return null;
        double Ratio(FoodLogEntry e) => e.Quantity / e.Food!.Portion;
        var sodium = entries.Sum(e => (e.Food!.SodiumMg ?? 0) * Ratio(e));
        var satFat = entries.Sum(e => (e.Food!.SatFatG ?? 0) * Ratio(e));
        var kcal = entries.Sum(e => e.Food!.Kcal * Ratio(e));
        var known = entries.Where(e => e.Food!.SodiumMg is not null).Sum(e => e.Food!.Kcal * Ratio(e));
        var top = entries.Where(e => e.Food!.SodiumMg > 0)
            .GroupBy(e => e.Food!.Name)
            .Select(g => new Contributor(g.Key, Math.Round(g.Sum(e => e.Food!.SodiumMg!.Value * Ratio(e)))))
            .OrderByDescending(c => c.SodiumMg).Take(3).ToList();
        return new WeekSodium(Math.Round(sodium / daysLogged), Math.Round(satFat / daysLogged, 1), s.SodiumDailyValueMg, s.SatFatDailyValueG,
            kcal > 0 ? Math.Round(known / kcal, 2) : 0, top);
    }

    /// <summary>One simple, positive suggestion (never a medical statement).</summary>
    internal static string Tip(int daysLogged, double? avgKcal, double? avgProt, double avgWater, double waterTarget, NutritionTargets? t)
    {
        if (daysLogged < 4) return "Note tes repas au moins 5 jours cette semaine : le bilan sera beaucoup plus juste.";
        if (t is not null && avgProt < t.ProteinG.Min * 0.9) return "Tes protéines sont sous ta cible : ajoute une source de protéines au déjeuner (œufs, yogourt grec, tofu).";
        if (t is not null && avgKcal > t.TargetKcal * 1.10) return "Tes calories dépassent ta cible : regarde tes collations et tes boissons, c'est souvent là que ça s'accumule.";
        if (t is not null && avgKcal < t.TargetKcal * 0.80) return "Tu manges nettement moins que ta cible : assure-toi de bien noter tous tes repas, et de manger à ta faim.";
        if (avgWater < waterTarget * 0.75) return "Pense à l'eau : un verre à chaque repas et un entre les repas t'approchent de ton objectif.";
        return "Belle constance cette semaine! Garde le même rythme.";
    }
}
