using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// The guided session (B-28, Premium): today's planned exercises with what was done last time, and each exercise noted set by set, with the
/// records it breaks. The timer and the steps live in the browser. Noting a session by hand stays free, and its history counts here too.
/// </summary>
public static class GuidedSessionEndpoints
{
    /// <summary>Weight: the heaviest load so far. Reps: more than ever, at the heaviest load already lifted or without any load.</summary>
    public enum RecordKind { Weight, Reps }
    public sealed record PersonalRecord(RecordKind Kind, int Amount, double? WeightKg, int PreviousAmount, double? PreviousWeightKg);
    public sealed record LastTime(DateOnly Date, List<LoggedSet> Sets);
    public sealed record SessionItem(TrainingEndpoints.ItemDto Item, Guid? EntryId, LastTime? Last, LoggedSet? Best);
    /// <param name="FeelingFor">The pro who will read how each exercise felt. Null: do not ask.</param>
    public sealed record Session(DateOnly Date, Guid? PlanId, string? PlanName, List<SessionItem> Items, string? FeelingFor);
    public sealed record DoneRequest(DateOnly Date, Guid PlanItemId, List<LoggedSet>? Sets);
    public sealed record Done(TrainingEndpoints.EntryDto Entry, PersonalRecord? Record);

    /// <summary>How far back the history is read, per exercise: years of training, without ever loading everything.</summary>
    private const int History = 300;

    /// <summary>One day with this exercise: every set, and the best of them.</summary>
    public sealed record ProgressDay(DateOnly Date, LoggedSet Best, List<LoggedSet> Sets);

    /// <summary>The days with this exercise, the oldest first. Several entries on one day are one day.</summary>
    public static List<ProgressDay> DaysOf(IEnumerable<WorkoutLogEntry> entries) =>
        [.. entries.GroupBy(e => e.Date).OrderBy(g => g.Key).Select(g => { var sets = g.OrderBy(e => e.CreatedAt).SelectMany(SetsOf).ToList(); return new ProgressDay(g.Key, Best(sets)!, sets); })];

    public static void MapGuidedSession(this IEndpointRouteBuilder app)
    {
        // Progress on one exercise (B-39, Premium). Also for an exercise since removed from the library: the history stays the member's.
        app.MapGet("/api/training/exercises/{id:int}/progress", async (int id, HttpContext http, AppDbContext db, CancellationToken ct) =>
            await TrackingEndpoints.ProfileAsync(db, http) is { } p ? Results.Ok(DaysOf(await HistoryAsync(db, p.Id, id, null, ct))) : Results.Problem("Complète ton profil d'abord.", statusCode: 409))
            .WithTags("Training").RequireAuthorization(Features.Policy(Features.ExerciseProgress));

        var g = app.MapGroup("/api/training/session").WithTags("Training").RequireAuthorization(Features.Policy(Features.GuidedSession));

        g.MapGet("/{date}", async (DateOnly date, HttpContext http, AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (TrainingEndpoints.BadDate(date, clock)) return Results.Problem("Date invalide.", statusCode: 400);
            var day = await TrainingEndpoints.DayAsync(db, p, date, await TrainingEndpoints.ProPlansAsync(http));
            var items = new List<SessionItem>();
            foreach (var x in day.Planned)
            {
                // Before that day: what was done today is the session itself.
                var before = (await HistoryAsync(db, p.Id, x.Item.Exercise.Id, null, ct)).Where(e => e.Date < date).ToList();
                items.Add(new(x.Item, x.EntryId, before.Count > 0 ? new(before[0].Date, SetsOf(before[0])) : null, Best(before.SelectMany(SetsOf))));
            }
            return Results.Ok(new Session(date, day.PlanId, day.PlanName, items, day.FeelingFor));
        });

        g.MapPost("/entries", async (DoneRequest r, HttpContext http, AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (TrainingEndpoints.BadDate(r.Date, clock)) return Results.Problem("Date invalide.", statusCode: 400);
            // A load of zero is no load.
            var sets = (r.Sets ?? []).Select(s => s with { WeightKg = s.WeightKg is > 0 ? s.WeightKg : null }).ToList();
            if (sets.Count is < 1 or > 20) return Results.Problem("Séries : entre 1 et 20.", statusCode: 400);
            if (sets.Any(s => s.Amount is < 1 or > 600)) return Results.Problem("Valeur par série invalide.", statusCode: 400);
            if (sets.Any(s => s.WeightKg is > 500)) return Results.Problem("Charge invalide.", statusCode: 400);
            var plans = TrainingEndpoints.Followable(db, p, await TrainingEndpoints.ProPlansAsync(http));
            var item = await db.WorkoutPlanItems.Include(i => i.Exercise).FirstOrDefaultAsync(i => i.Id == r.PlanItemId && plans.Any(w => w.Id == i.WorkoutPlanId), ct);
            if (item is null) return Results.Problem("Ligne du plan introuvable.", statusCode: 400);
            if (await db.WorkoutLog.AnyAsync(e => e.ProfileId == p.Id && e.Date == r.Date && e.PlanItemId == item.Id, ct)) return Results.Problem("Déjà noté pour cette journée.", statusCode: 409);

            var before = await HistoryAsync(db, p.Id, item.ExerciseId, r.Date, ct);
            var ex = item.Exercise!;
            var minutes = Minutes(ex.Measure, sets, item.RestSeconds);
            var entry = new WorkoutLogEntry
            {
                ProfileId = p.Id, Date = r.Date, ExerciseId = ex.Id, Exercise = ex, PlanItemId = item.Id, CreatedAt = clock.GetUtcNow(), SetLog = sets,
                Sets = sets.Count, Amount = (int)Math.Round(sets.Average(s => s.Amount), MidpointRounding.AwayFromZero), WeightKg = sets.Max(s => s.WeightKg),
                Minutes = minutes, Kcal = TrainingEndpoints.KcalFor(ex.Met, await TrainingEndpoints.WeightOnAsync(db, p, r.Date), minutes),
            };
            db.WorkoutLog.Add(entry);
            await db.SaveChangesAsync(ct);
            return Results.Ok(new Done(TrainingEndpoints.ToEntry(entry), Broken(before.SelectMany(SetsOf).ToList(), sets)));
        });
    }

    /// <summary>The member's entries for an exercise, the latest first; upTo = that day included.</summary>
    private static Task<List<WorkoutLogEntry>> HistoryAsync(AppDbContext db, Guid profileId, int exerciseId, DateOnly? upTo, CancellationToken ct) =>
        db.WorkoutLog.AsNoTracking().Where(e => e.ProfileId == profileId && e.ExerciseId == exerciseId && e.Amount != null && (upTo == null || e.Date <= upTo))
            .OrderByDescending(e => e.Date).ThenByDescending(e => e.CreatedAt).Take(History).ToListAsync(ct);

    /// <summary>An entry noted as a whole ("3 × 10 at 40 lb") reads as that many equal sets.</summary>
    public static List<LoggedSet> SetsOf(WorkoutLogEntry e) =>
        e.SetLog ?? [.. Enumerable.Repeat(new LoggedSet(e.Amount ?? 0, e.WeightKg is > 0 ? e.WeightKg : null), Math.Clamp(e.Sets ?? 1, 1, 20))];

    /// <summary>The heaviest set, and among those the longest. Without any load: the longest.</summary>
    public static LoggedSet? Best(IEnumerable<LoggedSet> sets) => sets.OrderByDescending(s => s.WeightKg ?? 0).ThenByDescending(s => s.Amount).FirstOrDefault();

    /// <summary>
    /// The record these sets break, if any. The first time is not a record: there is nothing to beat. Loads are compared to the nearest
    /// 100 g: the app converts from pounds.
    /// </summary>
    public static PersonalRecord? Broken(IReadOnlyCollection<LoggedSet> before, IReadOnlyCollection<LoggedSet> now)
    {
        if (Best(before) is not { } old || Best(now) is not { } best) return null;
        double Load(LoggedSet s) => Math.Round(s.WeightKg ?? 0, 1);
        if (Load(best) > Load(old)) return old.WeightKg is null ? null : new(RecordKind.Weight, best.Amount, best.WeightKg, old.Amount, old.WeightKg);
        return Load(best) == Load(old) && best.Amount > old.Amount ? new(RecordKind.Reps, best.Amount, best.WeightKg, old.Amount, old.WeightKg) : null;
    }

    /// <summary>The same estimate as everywhere else in training (<see cref="TrainingEndpoints.MinutesFor"/>), with what was really done in each set.</summary>
    public static double Minutes(ExerciseMeasure measure, IReadOnlyCollection<LoggedSet> sets, int? restSeconds)
    {
        var work = sets.Sum(s => measure switch { ExerciseMeasure.Minutes => s.Amount * 60, ExerciseMeasure.Reps => s.Amount * 3, _ => s.Amount });
        var rest = (sets.Count - 1) * (restSeconds ?? (measure == ExerciseMeasure.Minutes ? 0 : 60));
        return Math.Round((work + rest) / 60.0, 1);
    }
}
