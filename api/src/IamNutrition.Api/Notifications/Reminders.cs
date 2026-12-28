using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Notifications;

/// <summary>
/// Decides which reminders are due (in each member's time zone) and sends them once per local day.
/// A reminder is due from its time and for 2 hours after (a restart does not skip it).
/// </summary>
public sealed class ReminderRunner(AppDbContext db, Notifier notifier, NutritionEngine engine, TimeProvider clock)
{
    private static readonly TimeSpan Window = TimeSpan.FromHours(2);
    /// <summary>Water reminders: local time and the share of the daily target expected by then.</summary>
    internal static readonly (TimeOnly At, double Share)[] Water = [(new(10, 30), 0.25), (new(14, 0), 0.5), (new(16, 30), 0.75)];
    internal static readonly TimeOnly ProgramAt = new(9, 0);
    internal static readonly TimeOnly RecapAt = new(18, 0);
    internal const bool FridgeRemindersOn = false;
    internal static readonly TimeOnly FridgeExpiryAt = new(17, 0);
    internal static readonly TimeOnly FridgeUnusedAt = new(10, 0);

    public async Task<int> RunOnceAsync(CancellationToken ct = default)
    {
        var now = clock.GetUtcNow();
        var userIds = await db.PushDevices.Select(d => d.UserId).Distinct().ToListAsync(ct);
        if (userIds.Count == 0) return 0;
        var profiles = await db.Profiles.AsNoTracking().Include(p => p.Exercises).Where(p => p.UserId != null && userIds.Contains(p.UserId.Value)).ToListAsync(ct);
        var settings = await db.NotificationSettings.AsNoTracking().Where(s => profiles.Select(p => p.Id).Contains(s.ProfileId)).ToDictionaryAsync(s => s.ProfileId, ct);
        var sent = 0;
        foreach (var p in profiles)
        {
            var s = settings.GetValueOrDefault(p.Id) ?? new NotificationSettings { ProfileId = p.Id };
            var local = TimeZoneInfo.ConvertTime(now, Zone(s.TimeZone));
            var date = DateOnly.FromDateTime(local.DateTime);
            var time = TimeOnly.FromDateTime(local.DateTime);
            foreach (var (kind, message) in await DueAsync(p, s, date, time, ct))
            {
                if (await db.NotificationLogs.AnyAsync(l => l.ProfileId == p.Id && l.Kind == kind && l.LocalDate == date, ct)) continue;
                db.NotificationLogs.Add(new NotificationLog { ProfileId = p.Id, Kind = kind, LocalDate = date, SentAt = now });
                await db.SaveChangesAsync(ct);
                sent += await notifier.SendToUserAsync(p.UserId!.Value, message, ct) > 0 ? 1 : 0;
            }
        }
        return sent;
    }

    internal static TimeZoneInfo Zone(string id)
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById(id); }
        catch (Exception e) when (e is TimeZoneNotFoundException or InvalidTimeZoneException) { return TimeZoneInfo.FindSystemTimeZoneById("America/Toronto"); }
    }

    private static bool Due(TimeOnly now, TimeOnly at) => now >= at && now < at.Add(Window) && at.Add(Window) > at;

    private async Task<List<(string Kind, PushMessage Message)>> DueAsync(Profile p, NotificationSettings s, DateOnly date, TimeOnly time, CancellationToken ct)
    {
        var due = new List<(string, PushMessage)>();

        if (s.MealsEnabled)
            foreach (var (meal, at, label) in new[] { (MealType.Breakfast, s.BreakfastAt, "déjeuner"), (MealType.Lunch, s.LunchAt, "dîner"), (MealType.Dinner, s.DinnerAt, "souper") })
                if (Due(time, at) && !await db.FoodLog.AnyAsync(f => f.ProfileId == p.Id && f.Date == date && f.Meal == meal, ct))
                    due.Add(($"meal-{meal}", new PushMessage("I AM NUTRITION", $"As-tu noté ton {label} ?", $"/app/journal?repas={meal}&ajouter=1", $"meal-{meal}")));

        if (s.WeighInEnabled && date.DayOfWeek == s.WeighInDay && Due(time, s.WeighInAt)
            && !await db.WeightLog.AnyAsync(w => w.ProfileId == p.Id && w.Date > date.AddDays(-6) && w.Date <= date, ct))
            due.Add(("weigh", new PushMessage("I AM NUTRITION", "C'est le moment de ta pesée de la semaine.", "/app/progres?pesee=1", "weigh")));

        if (s.WaterEnabled)
        {
            for (var i = 0; i < Water.Length; i++)
            {
                if (!Due(time, Water[i].At)) continue;
                var target = NutritionEndpoints.TargetsFor(p, engine, clock) is { } t ? t.WaterCups : 8;
                var cups = await db.HabitLogs.Where(h => h.ProfileId == p.Id && h.Date == date).Select(h => (int?)h.WaterCups).FirstOrDefaultAsync(ct) ?? 0;
                if (cups < Math.Floor(target * Water[i].Share))
                    due.Add(($"water-{i}", new PushMessage("I AM NUTRITION", "Pense à boire un verre d'eau.", "/app", "water")));
            }
        }

        if (s.ProgramEnabled && Due(time, ProgramAt)
            && await db.PlanPrograms.AsNoTracking().FirstOrDefaultAsync(x => x.ProfileId == p.Id && x.EndedAt == null, ct) is { } program)
        {
            var day = date.DayNumber - program.StartDate.DayNumber + 1;
            var total = program.EndDate.DayNumber - program.StartDate.DayNumber + 1;
            if (day == total + 1)
                due.Add(("program-end", new PushMessage("I AM NUTRITION", "Ton plan est terminé : regarde ton bilan.", "/app/progres", "program")));
            else if (day > 1 && day <= total && (day - 1) % 7 == 0)
                due.Add(($"program-week{(day - 1) / 7 + 1}", new PushMessage("I AM NUTRITION", $"Ton plan entame sa semaine {(day - 1) / 7 + 1}. Ajoute ta pesée pour suivre la courbe.", "/app/progres?pesee=1", "program")));
        }
        if (s.WeeklyRecapEnabled && date.DayOfWeek == DayOfWeek.Sunday && Due(time, RecapAt)
            && await db.FoodLog.AnyAsync(f => f.ProfileId == p.Id && f.Date > date.AddDays(-7) && f.Date <= date, ct))
            due.Add(("recap", new PushMessage("I AM NUTRITION", "Ta semaine est prête : viens voir ton résumé.", "/app/semaine", "recap")));
        // "Mon frigo" was removed from the app (revamp, December 2026): its reminders are off. Data and routes are kept for now.
        if (FridgeRemindersOn && s.FridgeEnabled)
        {
            if (Due(time, FridgeExpiryAt))
            {
                var soon = await db.FridgeItems.AsNoTracking().Where(x => x.ProfileId == p.Id && !x.Out && x.ExpiresOn != null && x.ExpiresOn <= date.AddDays(2))
                    .OrderBy(x => x.ExpiresOn).Select(x => x.Name).ToListAsync(ct);
                if (soon.Count > 0)
                    due.Add(("fridge-expiry", new PushMessage("Mon frigo", $"À utiliser bientôt : {FridgeList(soon)}.", "/app/frigo", "fridge")));
            }
            if (date.DayOfWeek == DayOfWeek.Saturday && Due(time, FridgeUnusedAt))
            {
                var old = await db.FridgeItems.AsNoTracking().Where(x => x.ProfileId == p.Id && !x.Out && x.Location != FridgeLocation.Freezer
                        && (x.LastUsedOn ?? x.AddedOn) <= date.AddDays(-14))
                    .OrderBy(x => x.LastUsedOn ?? x.AddedOn).Select(x => x.Name).ToListAsync(ct);
                if (old.Count > 0)
                    due.Add(("fridge-unused", new PushMessage("Mon frigo", $"Pas utilisé depuis 2 semaines : {FridgeList(old)}.", "/app/frigo", "fridge")));
            }
        }
        return due;
    }

    /// <summary>"lait, épinards et 2 autres".</summary>
    internal static string FridgeList(List<string> names) =>
        names.Count <= 3 ? string.Join(", ", names) : $"{string.Join(", ", names.Take(2))} et {names.Count - 2} autres";
}

/// <summary>Runs the reminders every minute.</summary>
public sealed class ReminderScheduler(IServiceScopeFactory scopes, IOptions<PushOptions> options, ILogger<ReminderScheduler> log, IamNutrition.Api.Errors.ErrorLog errors) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.IsConfigured || !options.Value.Scheduler) return;
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                await scope.ServiceProvider.GetRequiredService<ReminderRunner>().RunOnceAsync(stoppingToken);
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                log.LogWarning("Rappels : erreur {Error}", e.GetType().Name);
                errors.Add(e, "Rappels (chaque minute)");
            }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
