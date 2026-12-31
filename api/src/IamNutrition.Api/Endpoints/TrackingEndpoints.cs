using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Daily tracking: food journal, weight, water/habits, dashboard.
/// Every route works on the signed-in user's own profile (409 if the profile is not filled in yet).
/// Dates are the user's local day (YYYY-MM-DD), sent by the client.
/// </summary>
public static class TrackingEndpoints
{
    /// <param name="UseFridge">Take the quantity off "Mon frigo" (false: only mark it used, e.g. a photo the member did not confirm).</param>
    public sealed record AddEntryRequest(DateOnly Date, MealType Meal, int FoodId, double Quantity, bool UseFridge = true, Guid? ClientId = null);
    public sealed record UpdateEntryRequest(double? Quantity, MealType? Meal);
    public sealed record EntryDto(Guid Id, MealType Meal, FoodEndpoints.FoodDto Food, double Quantity, NutrientTotals Nutrients, FridgeEndpoints.FridgeUse? Fridge = null);
    public sealed record MealDto(MealType Meal, NutrientTotals Totals, List<EntryDto> Entries);
    public sealed record DayDto(DateOnly Date, NutrientTotals Totals, List<MealDto> Meals);
    public sealed record RecentFoodDto(FoodEndpoints.FoodDto Food, double LastQuantity, MealType LastMeal);

    public sealed record WeightRequest(double WeightKg);
    public sealed record WeightPoint(DateOnly Date, double WeightKg);
    public sealed record WeightHistoryDto(List<WeightPoint> Entries, double? Latest, double? ChangeKg, int Days);

    public sealed record HabitSnapshot(int WaterCups, List<string> Habits);
    public sealed record HabitsRequest(int WaterCups, List<string> Habits, HabitSnapshot? Before = null);
    public sealed record HabitItem(string Code, string Label, bool Done);
    public sealed record HabitsDto(DateOnly Date, int WaterCups, int WaterTargetCups, List<HabitItem> Habits, int Done, int Total, bool FastingEnabled = false);
    public sealed record HabitSettingsRequest(bool Fasting);

    public sealed record DashboardDto(
        DateOnly Date, string FirstName, UnitSystem UnitSystem, NutritionTargets? Targets,
        NutrientTotals Consumed, List<MealDto> Meals, HabitsDto Habits,
        double? LatestWeightKg, double? WeightChange30dKg, int Streak, bool StreakFrozenYesterday = false, bool StreakFreezeUsed = false,
        // Days since the last day with a meal or an exercise (0 = today, null = never): for a word of welcome after an absence.
        int? DaysSinceActive = null);

    private const double MaxQuantity = 5000;
    private static readonly DateOnly MinDate = new(2020, 1, 1);
    private static readonly MealType[] MealOrder = [MealType.Breakfast, MealType.Lunch, MealType.Dinner, MealType.Snack];

    public static void MapTracking(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api").RequireAuthorization();

        // ---------------- Journal ----------------
        g.MapGet("/journal/{date}", async (DateOnly date, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (BadDate(date, clock)) return InvalidDate();
            return Results.Ok(await DayAsync(db, p.Id, date));
        }).WithTags("Journal");

        // Days with at least one entry in [from, to] (max 62 days): dots on the journal's week strip.
        g.MapGet("/journal/days", async (DateOnly from, DateOnly to, HttpContext http, AppDbContext db) =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (to < from || to.DayNumber - from.DayNumber > 62) return Results.Problem("Période invalide.", statusCode: 400);
            var days = await db.FoodLog.AsNoTracking().Where(e => e.ProfileId == p.Id && e.Date >= from && e.Date <= to)
                .Select(e => e.Date).Distinct().OrderBy(d => d).ToListAsync();
            return Results.Ok(days);
        }).WithTags("Journal");

        g.MapPost("/journal", (AddEntryRequest r, HttpContext http, AppDbContext db, TimeProvider clock) => Simultaneous.AgainIfTakenAsync<IResult>(db, async () =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (BadDate(r.Date, clock)) return InvalidDate();
            if (r.Quantity is <= 0 or > MaxQuantity) return Results.Problem("Quantité invalide.", statusCode: 400);
            // Same add sent again (offline queue, lost answer): return the entry already saved, add nothing.
            if (r.ClientId is { } cid && await db.FoodLog.AsNoTracking().Include(x => x.Food).FirstOrDefaultAsync(x => x.ProfileId == p.Id && x.ClientId == cid) is { } same)
                return Results.Ok(ToEntry(same));
            var food = await db.Foods.AsNoTracking().Visible(p.Id).FirstOrDefaultAsync(f => f.Id == r.FoodId);
            if (food is null) return Results.Problem("Aliment introuvable.", statusCode: 400);
            var e = new FoodLogEntry { ProfileId = p.Id, Date = r.Date, Meal = r.Meal, FoodId = food.Id, Quantity = r.Quantity, ClientId = r.ClientId };
            db.FoodLog.Add(e);
            await db.SaveChangesAsync();
            // Logging a food that is in "Mon frigo" counts as using it (and takes the quantity off).
            var use = await FridgeEndpoints.UseAsync(db, p.Id, food, r.Quantity, r.Date, r.UseFridge);
            e.Food = food;
            return Results.Created($"/api/journal/entries/{e.Id}", ToEntry(e) with { Fridge = use });
        })).WithTags("Journal");

        g.MapPatch("/journal/entries/{id:guid}", async (Guid id, UpdateEntryRequest r, HttpContext http, AppDbContext db) =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var e = await db.FoodLog.Include(x => x.Food).FirstOrDefaultAsync(x => x.Id == id && x.ProfileId == p.Id);
            if (e is null) return Results.NotFound();
            if (r.Quantity is { } q)
            {
                if (q is <= 0 or > MaxQuantity) return Results.Problem("Quantité invalide.", statusCode: 400);
                e.Quantity = q;
            }
            if (r.Meal is { } m) e.Meal = m;
            await db.SaveChangesAsync();
            return Results.Ok(ToEntry(e));
        }).WithTags("Journal");

        g.MapDelete("/journal/entries/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var n = await db.FoodLog.Where(x => x.Id == id && x.ProfileId == p.Id).ExecuteDeleteAsync();
            return n == 0 ? Results.NotFound() : Results.NoContent();
        }).WithTags("Journal");

        // Distinct foods logged recently (most recent first), with the last quantity used.
        g.MapGet("/journal/recent-foods", async (int? take, HttpContext http, AppDbContext db) =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var n = Math.Clamp(take ?? 12, 1, 30);
            var recent = await db.FoodLog.AsNoTracking().Include(x => x.Food)
                .Where(x => x.ProfileId == p.Id && x.Food!.IsActive)
                .OrderByDescending(x => x.CreatedAt).Take(200).ToListAsync();
            var list = recent.DistinctBy(x => x.FoodId).Take(n)
                .Select(x => new RecentFoodDto(FoodEndpoints.ToDto(x.Food!), x.Quantity, x.Meal)).ToList();
            return Results.Ok(list);
        }).WithTags("Journal");

        // ---------------- Weight ----------------
        g.MapGet("/weight", async (int? days, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            return Results.Ok(await WeightHistoryAsync(db, p.Id, Math.Clamp(days ?? 90, 7, 730), Today(clock)));
        }).WithTags("Weight");

        // One weigh-in per day. The most recent weigh-in also updates the profile weight (targets follow).
        g.MapPut("/weight/{date}", (DateOnly date, WeightRequest r, HttpContext http, AppDbContext db, TimeProvider clock) => Simultaneous.AgainIfTakenAsync<IResult>(db, async () =>
        {
            var p = await ProfileAsync(db, http, tracking: true);
            if (p is null) return NoProfile();
            if (BadDate(date, clock)) return InvalidDate();
            if (r.WeightKg is < 25 or > 350) return Results.Problem("Poids hors limites.", statusCode: 400);
            var kg = Math.Round(r.WeightKg, 2);
            var e = await db.WeightLog.FirstOrDefaultAsync(x => x.ProfileId == p.Id && x.Date == date);
            if (e is null) db.WeightLog.Add(new WeightLogEntry { ProfileId = p.Id, Date = date, WeightKg = kg });
            else e.WeightKg = kg;
            var latest = await db.WeightLog.Where(x => x.ProfileId == p.Id).MaxAsync(x => (DateOnly?)x.Date);
            if (latest is null || date >= latest) { p.WeightKg = kg; p.UpdatedAt = clock.GetUtcNow(); }
            await db.SaveChangesAsync();
            return Results.Ok(new WeightPoint(date, kg));
        })).WithTags("Weight");

        g.MapDelete("/weight/{date}", async (DateOnly date, HttpContext http, AppDbContext db) =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var n = await db.WeightLog.Where(x => x.ProfileId == p.Id && x.Date == date).ExecuteDeleteAsync();
            return n == 0 ? Results.NotFound() : Results.NoContent();
        }).WithTags("Weight");

        // ---------------- Water & habits ----------------
        g.MapGet("/habits/{date}", async (DateOnly date, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (BadDate(date, clock)) return InvalidDate();
            var log = await db.HabitLogs.AsNoTracking().FirstOrDefaultAsync(x => x.ProfileId == p.Id && x.Date == date);
            return Results.Ok(ToHabits(date, log, WaterTarget(p, engine, clock), p.FastingHabit));
        }).WithTags("Habits");

        // Opt-in habits (fasting). Returns the given day's habits with the new list.
        g.MapPut("/habits/settings/{date}", async (DateOnly date, HabitSettingsRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var p = await ProfileAsync(db, http, tracking: true);
            if (p is null) return NoProfile();
            if (BadDate(date, clock)) return InvalidDate();
            p.FastingHabit = r.Fasting;
            await db.SaveChangesAsync();
            var log = await db.HabitLogs.AsNoTracking().FirstOrDefaultAsync(x => x.ProfileId == p.Id && x.Date == date);
            return Results.Ok(ToHabits(date, log, WaterTarget(p, engine, clock), r.Fasting));
        }).WithTags("Habits");

        g.MapPut("/habits/{date}", (DateOnly date, HabitsRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) => Simultaneous.AgainIfTakenAsync<IResult>(db, async () =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (BadDate(date, clock)) return InvalidDate();
            if (r.WaterCups is < 0 or > 40) return Results.Problem("Nombre de verres invalide.", statusCode: 400);
            var allowed = HabitCodes.Allowed(p.FastingHabit);
            var desired = HabitCodes.Mask(r.Habits ?? []) & allowed;
            var before = r.Before;
            if (before is { WaterCups: < 0 or > 40 } or { Habits: null })
                return Results.Problem("État initial invalide.", statusCode: 400);
            // Older clients still submit an absolute snapshot. New clients identify only
            // the fields they changed, so a stale checkbox edit cannot reset the water.
            var changed = before is null ? allowed : (HabitCodes.Mask(before.Habits) ^ desired) & allowed;
            var day = db.HabitLogs.Where(x => x.ProfileId == p.Id && x.Date == date);
            for (var attempt = 0; attempt < 4; attempt++)
            {
                var current = await day.AsNoTracking().SingleOrDefaultAsync();
                var cups = current?.WaterCups ?? 0;
                var mask = current?.HabitsMask ?? 0;
                var water = r.WaterCups;
                if (before is not null)
                {
                    if (water == before.WaterCups) water = cups;
                    else if (cups != before.WaterCups && water != cups)
                        return Results.Conflict(ToHabits(date, current, WaterTarget(p, engine, clock), p.FastingHabit));
                }
                var merged = ((mask & ~changed) | (desired & changed)) & allowed;
                var now = clock.GetUtcNow();
                var saved = new HabitLog { ProfileId = p.Id, Date = date, WaterCups = water, HabitsMask = merged, UpdatedAt = now };
                if (current is null)
                {
                    // The outer retry handles simultaneous creation of the first row.
                    db.HabitLogs.Add(saved);
                    await db.SaveChangesAsync();
                }
                else
                {
                    // Legacy absolute writes do not depend on the values read above.
                    // Only a field-level merge needs a compare-and-swap guard.
                    var target = day.Where(x => x.Id == current.Id);
                    if (before is not null)
                        target = target.Where(x => x.WaterCups == cups && x.HabitsMask == mask);
                    var count = await target.ExecuteUpdateAsync(s => s.SetProperty(x => x.WaterCups, water)
                            .SetProperty(x => x.HabitsMask, merged).SetProperty(x => x.UpdatedAt, now));
                    if (count == 0) continue;
                }
                return Results.Ok(ToHabits(date, saved, WaterTarget(p, engine, clock), p.FastingHabit));
            }
            return Results.Conflict(ToHabits(date, await day.AsNoTracking().SingleOrDefaultAsync(), WaterTarget(p, engine, clock), p.FastingHabit));
        })).WithTags("Habits");

        // ---------------- Dashboard ----------------
        g.MapGet("/dashboard", async (DateOnly? date, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var p = await ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var d = date ?? Today(clock);
            if (BadDate(d, clock)) return InvalidDate();
            var targets = NutritionEndpoints.TargetsFor(p, engine, clock);
            var day = await DayAsync(db, p.Id, d);
            var log = await db.HabitLogs.AsNoTracking().FirstOrDefaultAsync(x => x.ProfileId == p.Id && x.Date == d);
            var weights = await WeightHistoryAsync(db, p.Id, 30, d);
            var streak = await StreakInfoAsync(db, p.Id, d);
            return Results.Ok(new DashboardDto(
                d, p.FirstName, p.UnitSystem, targets, day.Totals, day.Meals,
                ToHabits(d, log, targets is null ? 8 : (int)Math.Round(targets.WaterCups), p.FastingHabit),
                weights.Latest ?? p.WeightKg, weights.ChangeKg, streak.Count, streak.FrozenYesterday, streak.FreezeUsedThisWeek, streak.DaysSinceActive));
        }).WithTags("Dashboard");
    }

    // ---------------- Helpers ----------------

    internal static Task<Profile?> ProfileAsync(AppDbContext db, HttpContext http, bool tracking = false)
    {
        var uid = http.User.UserId();
        var q = db.Profiles.Include(p => p.Exercises).Where(p => p.UserId == uid);
        return (tracking ? q : q.AsNoTracking()).FirstOrDefaultAsync();
    }

    private static IResult NoProfile() => Results.Problem("Complète ton profil d'abord.", statusCode: 409);
    private static IResult InvalidDate() => Results.Problem("Date invalide.", statusCode: 400);
    private static DateOnly Today(TimeProvider clock) => DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
    // One day of slack in the future: the client sends its local date, which can be ahead of UTC.
    private static bool BadDate(DateOnly d, TimeProvider clock) => d < MinDate || d > Today(clock).AddDays(1);

    private static EntryDto ToEntry(FoodLogEntry e) =>
        new(e.Id, e.Meal, FoodEndpoints.ToDto(e.Food!), e.Quantity, NutritionEngine.ForQuantity(e.Food!.ToNutrients(), e.Quantity));

    internal static async Task<DayDto> DayAsync(AppDbContext db, Guid profileId, DateOnly date)
    {
        var entries = await db.FoodLog.AsNoTracking().Include(x => x.Food)
            .Where(x => x.ProfileId == profileId && x.Date == date)
            .OrderBy(x => x.CreatedAt).ToListAsync();
        var meals = MealOrder.Select(m =>
        {
            var list = entries.Where(e => e.Meal == m).Select(ToEntry).ToList();
            return new MealDto(m, list.Aggregate(NutrientTotals.Zero, (a, e) => a + e.Nutrients), list);
        }).ToList();
        return new DayDto(date, meals.Aggregate(NutrientTotals.Zero, (a, m) => a + m.Totals), meals);
    }

    internal static async Task<WeightHistoryDto> WeightHistoryAsync(AppDbContext db, Guid profileId, int days, DateOnly until)
    {
        var from = until.AddDays(-days);
        var list = await db.WeightLog.AsNoTracking()
            .Where(x => x.ProfileId == profileId && x.Date >= from && x.Date <= until)
            .OrderBy(x => x.Date).Select(x => new WeightPoint(x.Date, x.WeightKg)).ToListAsync();
        var latest = list.Count > 0 ? list[^1].WeightKg : (double?)null;
        var change = list.Count > 1 ? Math.Round(list[^1].WeightKg - list[0].WeightKg, 2) : (double?)null;
        return new WeightHistoryDto(list, latest, change, days);
    }

    /// <summary>Journal streak ending on <paramref name="day"/> (or the day before if nothing yet today), with the weekly freeze (see <see cref="Streaks"/>).</summary>
    internal static async Task<Streaks.Info> StreakInfoAsync(AppDbContext db, Guid profileId, DateOnly day)
    {
        var dates = (await db.FoodLog.AsNoTracking()
            .Where(x => x.ProfileId == profileId && x.Date <= day && x.Date > day.AddDays(-366))
            .Select(x => x.Date).Distinct().ToListAsync()).ToHashSet();
        // A day counts when a meal is logged or an exercise is done: nutrition and training keep the same streak.
        dates.UnionWith(await db.WorkoutLog.AsNoTracking()
            .Where(x => x.ProfileId == profileId && x.Date <= day && x.Date > day.AddDays(-366))
            .Select(x => x.Date).Distinct().ToListAsync());
        return Streaks.Current(dates, day);
    }

    internal static async Task<int> StreakAsync(AppDbContext db, Guid profileId, DateOnly day) => (await StreakInfoAsync(db, profileId, day)).Count;

    private static int WaterTarget(Profile p, NutritionEngine engine, TimeProvider clock) =>
        NutritionEndpoints.TargetsFor(p, engine, clock) is { } t ? (int)Math.Round(t.WaterCups) : 8;

    internal static HabitsDto ToHabits(DateOnly date, HabitLog? log, int waterTarget, bool fasting)
    {
        var cups = log?.WaterCups ?? 0;
        var mask = log?.HabitsMask ?? 0;
        var items = new List<HabitItem> { new("water", $"Boire {waterTarget} verres d'eau", cups >= waterTarget) };
        items.AddRange(HabitCodes.For(fasting).Select(h => new HabitItem(h.Code, h.Label, HabitCodes.Has(mask, h.Index))));
        return new HabitsDto(date, cups, waterTarget, items, items.Count(i => i.Done), items.Count, fasting);
    }
}
