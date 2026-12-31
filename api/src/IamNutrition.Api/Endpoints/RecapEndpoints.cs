using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>Copy a meal (or a whole day) of the journal, and the weekly recap.</summary>
public static partial class RecapEndpoints
{
    public sealed record CopyRequest(DateOnly FromDate, MealType? FromMeal, DateOnly ToDate, MealType? ToMeal, bool OnlyIfEmpty = false);
    public sealed record WeekRecap(
        DateOnly From, DateOnly To, int DaysLogged, double? AvgKcal, double? AvgProteinG, double? TargetKcal, double? TargetProteinG,
        int DaysOnTarget, int DaysProteinOk, double AvgWaterCups, double WaterTargetCups, int HabitsDone, int HabitsPossible,
        double? WeightStartKg, double? WeightEndKg, double? WeightChangeKg, int Streak, string Tip,
        WeekSodium? Sodium = null, WeekMicros? Micros = null, WeekGlycemic? Glycemic = null,
        // How many days of the week the averages cover: 7, or fewer when the member picked days.
        int DaysSelected = 7,
        // Vitamins and minerals exist for this week but the member's plan does not include them (Admin › Forfaits): Micros is null.
        bool MicrosLocked = false,
        // The member's first day, when it falls inside the week: the days before it are not counted (a new member is
        // not shown "0 / 7 days" for a week that began before the account existed). Null for a full week.
        DateOnly? Since = null);

    /// <summary>
    /// Carbohydrates by glycemic index (low ≤ 55, medium 56–69, high ≥ 70), as shares of the carbs whose food has a
    /// known GI; Coverage = share of all logged carbs with a known GI. TopHigh = the 3 high-GI foods bringing the most carbs.
    /// </summary>
    public sealed record WeekGlycemic(double LowShare, double MediumShare, double HighShare, double Coverage, List<GiContributor> TopHigh);
    public sealed record GiContributor(string Name, int GlycemicIndex, double CarbG);

    /// <summary>
    /// Vitamins and minerals: daily average over the days logged vs Health Canada's recommended intake for the
    /// member's sex and age. Low = the 2 furthest below 75 %, each with 3 foods of Dominic's list rich in it.
    /// Coverage = share of the logged calories whose food has known values (unknown counts as 0).
    /// </summary>
    public sealed record WeekMicros(List<MicroItem> Items, double Coverage, List<MicroLow> Low);
    public sealed record MicroItem(string Code, string Name, string Unit, double AvgPerDay, double Target, double Pct);
    public sealed record MicroLow(string Code, string Name, List<MicroFood> Foods);
    public sealed record MicroFood(int FoodId, string Name, double Amount, double Portion, FoodUnit Unit);

    /// <summary>
    /// Sodium and saturated fat of the week, against Health Canada daily values. Coverage = share of the logged
    /// calories whose food has a known sodium value (foods without it count as 0, so the averages are a minimum).
    /// </summary>
    public sealed record WeekSodium(double AvgSodiumMg, double AvgSatFatG, double SodiumDailyValueMg, double SatFatDailyValueG,
        double Coverage, List<Contributor> TopSodium);
    public sealed record Contributor(string Name, double SodiumMg);

    /// <summary>
    /// "Ta semaine": the week as a shareable story (Monday to Sunday). Only counts and food names, nothing about
    /// weight or health, since the member may share it.
    /// </summary>
    public sealed record WeekStory(DateOnly From, DateOnly To, string FirstName, int DaysLogged, int DaysOnTarget,
        double ProteinTotalG, double? ProteinRecordG, DateOnly? ProteinRecordDate, int DaysProteinOk, double? TargetProteinG,
        StoryFood? TopFood, int Streak, int FridgeUsed, int HabitsDone, int HabitsPossible, int MealsLogged);
    public sealed record StoryFood(string Name, int Times);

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

            async Task<IResult> CopyAsync()
            {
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
            }
            if (!r.OnlyIfEmpty) return await CopyAsync();

            // One copy at a time for this member: of two devices confirming the same meal, the second finds it filled.
            // The connection retries on its own: the whole block must be able to run again.
            return await db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
            {
                db.ChangeTracker.Clear();
                await using var tx = await db.Database.BeginTransactionAsync();
                await db.Database.ExecuteSqlAsync($"select pg_advisory_xact_lock(hashtextextended({$"journal-copy:{p.Id:N}"}, 0))");
                var meal = r.ToMeal ?? r.FromMeal;
                if (await db.FoodLog.AnyAsync(e => e.ProfileId == p.Id && e.Date == r.ToDate && (meal == null || e.Meal == meal)))
                    return Results.Problem(meal is null ? "Cette journée contient déjà des aliments." : "Ce repas contient déjà des aliments.", statusCode: 409);
                var res = await CopyAsync();
                await tx.CommitAsync();
                return res;
            });
        }).WithTags("Journal");

        // Last 7 days ending on `end` (default: today). `days` (yyyy-MM-dd, comma-separated) keeps only those days of the
        // week in the averages (e.g. without the weekend); the weight, the streak and the tip stay those of the whole week.
        g.MapGet("/recap/week", async (DateOnly? end, string? days, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock,
            Microsoft.Extensions.Options.IOptions<NutritionSettings> settings, FeatureStore features) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            var to = end is { } e && e <= today && e >= new DateOnly(2020, 1, 7) ? e : today;
            var week = await BuildAsync(db, p, to, engine, clock, settings.Value);
            var only = (days ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(x => DateOnly.TryParseExact(x, "yyyy-MM-dd", out var d) ? d : (DateOnly?)null)
                .Where(d => d >= week.From && d <= week.To).Select(d => d!.Value).ToHashSet();
            // Vitamins and minerals: Premium at least (Dom, December 2026), unless the admin made them free.
            var locked = (await features.AllAsync()).GetValueOrDefault(Features.Micronutrients) is { Premium: true } && !await PremiumHandler.IsPremiumAsync(http.User, db, clock);
            WeekRecap Gate(WeekRecap r) => locked && r.Micros is not null ? r with { Micros = null, MicrosLocked = true } : r;
            // A first week: only the days since the member arrived count, picked or not.
            var since = await SinceAsync(db, p, week.From, week.To);
            if (since is { } first)
            {
                if (only.Count == 0) for (var d = first; d <= week.To; d = d.AddDays(1)) only.Add(d);
                else only.RemoveWhere(d => d < first);
                if (only.Count == 0) only.Add(week.To);
                return Results.Ok(Gate(await BuildAsync(db, p, to, engine, clock, settings.Value, only) with { Tip = week.Tip, Since = first }));
            }
            if (only.Count is 0 or 7) return Results.Ok(Gate(week));
            return Results.Ok(Gate(await BuildAsync(db, p, to, engine, clock, settings.Value, only) with { Tip = week.Tip }));
        }).WithTags("Journal");

        // The story of the week ending on `end` (a Sunday on the device; default: the last Sunday, or today if Sunday).
        g.MapGet("/recap/story", async (DateOnly? end, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            var to = end is { } e && e <= today.AddDays(1) && e >= new DateOnly(2020, 1, 7) ? e : today.AddDays(-(((int)today.DayOfWeek) % 7));
            return Results.Ok(await StoryAsync(db, p, to, engine, clock));
        }).WithTags("Journal");
    }

    internal static async Task<WeekStory> StoryAsync(AppDbContext db, Profile p, DateOnly to, NutritionEngine engine, TimeProvider clock)
    {
        var from = to.AddDays(-6);
        var t = NutritionEndpoints.TargetsFor(p, engine, clock);
        var entries = await db.FoodLog.AsNoTracking().Include(e => e.Food).Where(e => e.ProfileId == p.Id && e.Date >= from && e.Date <= to).ToListAsync();
        var days = entries.GroupBy(e => e.Date)
            .Select(d => (Date: d.Key, N: d.Aggregate(NutrientTotals.Zero, (a, e) => a + NutritionEngine.ForQuantity(e.Food!.ToNutrients(), e.Quantity)))).ToList();
        var record = days.OrderByDescending(d => d.N.ProteinG).Select(d => ((double, DateOnly)?)(Math.Round(d.N.ProteinG), d.Date)).FirstOrDefault();
        // The food logged on the most different days (then most often); water and seasonings don't count.
        var top = entries.Where(e => !NotAFood().IsMatch(e.Food!.Name) && !Seasoning().IsMatch(TextNormalizer.Normalize(e.Food!.Name)))
            .GroupBy(e => e.FoodId)
            .Select(g => (Name: g.First().Food!.Name, Days: g.Select(e => e.Date).Distinct().Count(), Times: g.Count()))
            .OrderByDescending(x => x.Days).ThenByDescending(x => x.Times).FirstOrDefault();
        var habits = await db.HabitLogs.AsNoTracking().Where(h => h.ProfileId == p.Id && h.Date >= from && h.Date <= to).ToListAsync();
        var allowed = HabitCodes.Allowed(p.FastingHabit);
        var fridgeUsed = await db.FridgeItems.CountAsync(x => x.ProfileId == p.Id && x.LastUsedOn >= from && x.LastUsedOn <= to);
        return new WeekStory(from, to, p.FirstName, days.Count,
            t is null ? 0 : days.Count(d => Math.Abs(d.N.Kcal - t.TargetKcal) <= t.TargetKcal * 0.10),
            Math.Round(days.Sum(d => d.N.ProteinG)), record?.Item1, record?.Item2,
            t is null ? 0 : days.Count(d => d.N.ProteinG >= t.ProteinG.Min), t is null ? null : Math.Round(t.ProteinRefG),
            top.Name is null ? null : new StoryFood(ShortName(top.Name), top.Days),
            await TrackingEndpoints.StreakAsync(db, p.Id, to), fridgeUsed,
            habits.Sum(h => System.Numerics.BitOperations.PopCount((uint)(h.HabitsMask & allowed))), HabitCodes.For(p.FastingHabit).Count() * 7,
            entries.Select(e => (e.Date, e.Meal)).Distinct().Count());
    }

    /// <summary>"Yogourt grec, nature, 2 % M.G." → "Yogourt grec": the name before the first detail.</summary>
    public static string ShortName(string name)
    {
        var s = name.Split(',', '(')[0].Trim();
        return s.Length is > 0 and <= 40 ? s : name.Length <= 40 ? name : name[..40].TrimEnd();
    }

    [System.Text.RegularExpressions.GeneratedRegex(@"^(sel|poivre|huile|epice|vinaigre|cafe|the|eau|sucre|edulcorant|lait 2|lait 1|lait ecreme)\b")]
    private static partial System.Text.RegularExpressions.Regex Seasoning();

    /// <summary>
    /// The first day to count in a week that began before the member arrived: the day the account was created
    /// (in Quebec's time), or an earlier day of that week if something was already logged on it. Null when the
    /// member was there for the whole week, and for a profile without an account (a pro's client).
    /// </summary>
    internal static async Task<DateOnly?> SinceAsync(AppDbContext db, Profile p, DateOnly from, DateOnly to)
    {
        if (p.UserId is not { } uid) return null;
        var created = await db.Users.AsNoTracking().Where(u => u.Id == uid).Select(u => (DateTimeOffset?)u.CreatedAt).FirstOrDefaultAsync();
        if (created is not { } at) return null;
        var first = FirstDay(at);
        if (first <= from) return null;
        var foods = await db.FoodLog.AsNoTracking().Where(e => e.ProfileId == p.Id && e.Date >= from && e.Date <= to).Select(e => (DateOnly?)e.Date).MinAsync();
        var habits = await db.HabitLogs.AsNoTracking().Where(h => h.ProfileId == p.Id && h.Date >= from && h.Date <= to).Select(h => (DateOnly?)h.Date).MinAsync();
        foreach (var logged in new[] { foods, habits }) if (logged is { } d && d < first) first = d;
        if (first > to) first = to;
        return first <= from ? null : first;
    }

    /// <summary>The calendar day of an instant for a member in Quebec (the app's public).</summary>
    public static DateOnly FirstDay(DateTimeOffset at) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(at, IamNutrition.Api.Notifications.ReminderRunner.Zone("America/Toronto")).DateTime);

    /// <summary>Today in Quebec, for what the server dates by itself. After 7 or 8 p.m., UTC is already tomorrow.</summary>
    internal static DateOnly TodayInQuebec(TimeProvider clock) => FirstDay(clock.GetUtcNow());

    /// <param name="only">The days of the week to keep in the averages (null = the 7 days).</param>
    internal static async Task<WeekRecap> BuildAsync(AppDbContext db, Profile p, DateOnly to, NutritionEngine engine, TimeProvider clock, NutritionSettings? settings = null,
        IReadOnlySet<DateOnly>? only = null)
    {
        var from = to.AddDays(-6);
        var span = only?.Count ?? 7;
        var t = NutritionEndpoints.TargetsFor(p, engine, clock);
        var entries = await db.FoodLog.AsNoTracking().Include(e => e.Food).Where(e => e.ProfileId == p.Id && e.Date >= from && e.Date <= to).ToListAsync();
        if (only is not null) entries = entries.Where(e => only.Contains(e.Date)).ToList();
        var days = entries.GroupBy(e => e.Date)
            .Select(d => d.Aggregate(NutrientTotals.Zero, (a, e) => a + NutritionEngine.ForQuantity(e.Food!.ToNutrients(), e.Quantity))).ToList();
        double? avgKcal = days.Count > 0 ? Math.Round(days.Average(d => d.Kcal)) : null;
        double? avgProt = days.Count > 0 ? Math.Round(days.Average(d => d.ProteinG)) : null;
        var onTarget = t is null ? 0 : days.Count(d => Math.Abs(d.Kcal - t.TargetKcal) <= t.TargetKcal * 0.10);
        var protOk = t is null ? 0 : days.Count(d => d.ProteinG >= t.ProteinG.Min);

        var habits = await db.HabitLogs.AsNoTracking().Where(h => h.ProfileId == p.Id && h.Date >= from && h.Date <= to).ToListAsync();
        if (only is not null) habits = habits.Where(h => only.Contains(h.Date)).ToList();
        var waterTarget = t is null ? 8 : Math.Round(t.WaterCups);
        var avgWater = Math.Round(habits.Sum(h => h.WaterCups) / (double)span, 1);
        var allowed = HabitCodes.Allowed(p.FastingHabit);
        var done = habits.Sum(h => System.Numerics.BitOperations.PopCount((uint)(h.HabitsMask & allowed)));
        var possible = HabitCodes.For(p.FastingHabit).Count() * span;

        var weights = await db.WeightLog.AsNoTracking().Where(w => w.ProfileId == p.Id && w.Date >= from && w.Date <= to).OrderBy(w => w.Date).ToListAsync();
        double? wStart = weights.Count > 0 ? weights[0].WeightKg : null, wEnd = weights.Count > 0 ? weights[^1].WeightKg : null;
        double? change = weights.Count > 1 ? Math.Round(wEnd!.Value - wStart!.Value, 2) : null;
        var streak = await TrackingEndpoints.StreakAsync(db, p.Id, to);

        var sodium = Sodium(entries, days.Count, settings ?? new NutritionSettings());
        var micros = await MicrosAsync(db, entries, days.Count, p.Sex, p.AgeOn(to));
        var glycemic = Glycemic(entries);
        return new WeekRecap(from, to, days.Count, avgKcal, avgProt, t is null ? null : Math.Round(t.TargetKcal), t is null ? null : Math.Round(t.ProteinRefG),
            onTarget, protOk, avgWater, waterTarget, done, possible, wStart, wEnd, change, streak, Tip(days.Count, avgKcal, avgProt, avgWater, waterTarget, t,
                await db.CoachMessages.AsNoTracking().ToDictionaryAsync(x => x.Key, x => x.Text)), sodium, micros, glycemic, span);
    }

    internal static WeekGlycemic? Glycemic(List<FoodLogEntry> entries)
    {
        double Carbs(FoodLogEntry e) => e.Food!.CarbG * e.Quantity / e.Food!.Portion;
        var total = entries.Sum(Carbs);
        var known = entries.Where(e => e.Food!.GlycemicIndex is not null).ToList();
        var knownCarbs = known.Sum(Carbs);
        if (total <= 0 || knownCarbs <= 0) return null;
        double Share(Func<int, bool> band) => Math.Round(known.Where(e => band(e.Food!.GlycemicIndex!.Value)).Sum(Carbs) / knownCarbs, 2);
        var top = known.Where(e => e.Food!.GlycemicIndex >= 70).GroupBy(e => e.Food!.Name)
            .Select(g => new GiContributor(g.Key, g.First().Food!.GlycemicIndex!.Value, Math.Round(g.Sum(Carbs))))
            .OrderByDescending(c => c.CarbG).Take(3).ToList();
        return new WeekGlycemic(Share(g => g <= 55), Share(g => g is > 55 and < 70), Share(g => g >= 70), Math.Round(knownCarbs / total, 2), top);
    }

    internal static async Task<WeekMicros?> MicrosAsync(AppDbContext db, List<FoodLogEntry> entries, int daysLogged, Sex sex, int age)
    {
        if (daysLogged == 0) return null;
        double Ratio(FoodLogEntry e) => e.Quantity / e.Food!.Portion;
        var kcal = entries.Sum(e => e.Food!.Kcal * Ratio(e));
        var known = entries.Where(e => e.Food!.Micros is { Count: > 0 }).Sum(e => e.Food!.Kcal * Ratio(e));
        var coverage = kcal > 0 ? Math.Round(known / kcal, 2) : 0;
        var items = Micronutrients.All.Select(m =>
        {
            var avg = entries.Sum(e => (e.Food!.Micros is { } d && d.TryGetValue(m.Code, out var v) ? v : 0) * Ratio(e)) / daysLogged;
            var target = Micronutrients.Target(m.Code, sex, age);
            return new MicroItem(m.Code, m.Name, m.Unit, Math.Round(avg, avg < 10 ? 1 : 0), target, Math.Round(avg / target, 2));
        }).ToList();

        var low = new List<MicroLow>();
        if (coverage >= 0.5)
        {
            var lows = items.Where(i => i.Pct < 0.75).OrderBy(i => i.Pct).Take(2).ToList();
            if (lows.Count > 0)
            {
                // Suggestions come from Dominic's list only (validated foods, realistic portions).
                var pool = await db.Foods.AsNoTracking().Where(f => f.Source == "dom-excel" && f.IsActive && f.OwnerProfileId == null && f.Micros != null).ToListAsync();
                foreach (var i in lows)
                {
                    var picks = pool.Where(f => f.Micros!.TryGetValue(i.Code, out var v) && v > 0 && !NotAFood().IsMatch(f.Name))
                        .OrderByDescending(f => f.Micros![i.Code])
                        // One food per kind ("Brocoli, bouilli" and "Brocoli, cru" count once).
                        .DistinctBy(f => f.Name.Split(',', ' ')[0].ToLowerInvariant())
                        .Take(3)
                        .Select(f => new MicroFood(f.Id, f.Name, Math.Round(f.Micros![i.Code], 1), f.Portion, f.Unit)).ToList();
                    low.Add(new MicroLow(i.Code, i.Name, picks));
                }
            }
        }
        return new WeekMicros(items, coverage, low);
    }

    /// <summary>Ingredients and fortified products that are poor suggestions on their own (flour, powders, mixes, bran, fortified drinks).</summary>
    [System.Text.RegularExpressions.GeneratedRegex(@"\b(farine|poudre|mélange|levure|son d'|boisson|substitut|déshydrat)", System.Text.RegularExpressions.RegexOptions.IgnoreCase)]
    private static partial System.Text.RegularExpressions.Regex NotAFood();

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

    /// <summary>Coach tip situations and their default text (the team can rewrite them in Admin › Contenu).</summary>
    public static readonly (string Key, string Label, string Text)[] TipKeys =
    [
        ("few-days", "Moins de 4 jours notés", "Note tes repas au moins 5 jours cette semaine : le bilan sera beaucoup plus juste."),
        ("low-protein", "Protéines sous la cible", "Tes protéines sont sous ta cible : ajoute une source de protéines au déjeuner (œufs, yogourt grec, tofu)."),
        ("high-kcal", "Calories au-dessus de la cible", "Tes calories dépassent ta cible : regarde tes collations et tes boissons, c'est souvent là que ça s'accumule."),
        ("low-kcal", "Calories bien sous la cible", "Tu manges nettement moins que ta cible : assure-toi de bien noter tous tes repas, et de manger à ta faim."),
        ("low-water", "Pas assez d'eau", "Pense à l'eau : un verre à chaque repas et un entre les repas t'approchent de ton objectif."),
        ("good", "Belle semaine", "Belle constance cette semaine! Garde le même rythme."),
    ];

    /// <summary>One simple, positive suggestion (never a medical statement). Texts: the team's version, else the default.</summary>
    internal static string Tip(int daysLogged, double? avgKcal, double? avgProt, double avgWater, double waterTarget, NutritionTargets? t, IReadOnlyDictionary<string, string>? texts = null)
    {
        var key = daysLogged < 4 ? "few-days"
            : t is not null && avgProt < t.ProteinG.Min * 0.9 ? "low-protein"
            : t is not null && avgKcal > t.TargetKcal * 1.10 ? "high-kcal"
            : t is not null && avgKcal < t.TargetKcal * 0.80 ? "low-kcal"
            : avgWater < waterTarget * 0.75 ? "low-water"
            : "good";
        return texts?.GetValueOrDefault(key) is { Length: > 0 } custom ? custom : TipKeys.First(k => k.Key == key).Text;
    }
}
