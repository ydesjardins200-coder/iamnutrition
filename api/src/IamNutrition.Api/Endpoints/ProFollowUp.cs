using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Notifications;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// How an exercise felt, and what the pro does about it (B-41, step 5).
/// - Client: "facile, correct, trop dur" and a word, for a plan prepared by a pro they share their sessions with.
/// - Pro: what deserves a look, and one change applied to the client's week. Nothing ever changes by itself.
/// </summary>
public static class ProFollowUp
{
    /// <summary>Why an exercise is worth a look. In the order shown.</summary>
    public enum WatchKind { Hard, Easy, Stalled }

    /// <param name="ItemIds">The rows of the plan a change applies to: this exercise, prescribed the same way.</param>
    /// <param name="Days">Their weekdays: 0 = Monday … 6 = Sunday.</param>
    /// <param name="WeightKg">The load prescribed, else the last one used.</param>
    /// <param name="Note">What the pro wrote on the row.</param>
    /// <param name="Said">The client's latest words about it.</param>
    public sealed record WatchRow(WatchKind Kind, Guid PlanId, int ExerciseId, string Name, ExerciseMeasure Measure, List<Guid> ItemIds, List<int> Days,
        int Sets, int Amount, double? WeightKg, string? Note, string? Said);
    public sealed record MissedWeek(DateOnly Start, int Done, int Planned);

    public sealed record FeelingRequest(DateOnly Date, Guid PlanItemId, ExerciseFeeling? Feeling, string? Note);
    /// <summary>Neither a change nor a replacement: seen, leave it as it is.</summary>
    public sealed record AdjustRequest(int ExerciseId, List<Guid>? ItemIds, int? Sets, int? Amount, double? WeightKg, int? ReplaceWithId, string? Note);

    public const int MaxWords = 200;
    private const int StalledSessions = 4, StalledDays = 14;

    // ---------- What deserves a look ----------

    /// <summary>
    /// The exercises of the plan followed: "trop dur" or "facile" the last two times it was said, or the same best set over four sessions
    /// and two weeks. Only what was noted since the plan was sent, and since the pro last looked at that exercise.
    /// </summary>
    public static List<WatchRow> Watch(WorkoutPlan plan, IEnumerable<WorkoutLogEntry> log)
    {
        var byExercise = log.GroupBy(e => e.ExerciseId).ToDictionary(g => g.Key, g => g.OrderByDescending(e => e.Date).ThenByDescending(e => e.CreatedAt).ToList());
        var rows = new List<WatchRow>();
        foreach (var items in plan.Items.GroupBy(i => i.ExerciseId))
        {
            if (!byExercise.TryGetValue(items.Key, out var all)) continue;
            var since = items.Select(i => i.AdjustedAt).Append(plan.SentAt).Max();
            var entries = all.Where(e => since is null || e.CreatedAt > since).ToList();
            if (KindOf(entries, items.First().Exercise!.Measure) is not { } kind) continue;

            var last = entries[0];
            var row = items.FirstOrDefault(i => i.Id == last.PlanItemId) ?? items.OrderBy(i => i.DayIndex).ThenBy(i => i.Position).First();
            var same = items.Where(i => (i.Sets, i.Amount, i.WeightKg) == (row.Sets, row.Amount, row.WeightKg)).OrderBy(i => i.DayIndex).ThenBy(i => i.Position).ToList();
            rows.Add(new(kind, plan.Id, items.Key, row.Exercise!.Name, row.Exercise.Measure, [.. same.Select(i => i.Id)], [.. same.Select(i => i.DayIndex).Distinct()],
                row.Sets, row.Amount, row.WeightKg ?? last.WeightKg, row.Note, entries.Where(e => e.Feeling != null).Take(2).Select(e => e.FeelingNote).FirstOrDefault(n => n != null)));
        }
        return [.. rows.OrderBy(r => r.Kind).ThenBy(r => r.Name)];
    }

    private static WatchKind? KindOf(List<WorkoutLogEntry> entries, ExerciseMeasure measure)
    {
        // Twice means two days: the same exercise can be there twice in one session.
        var felt = entries.Where(e => e.Feeling != null).GroupBy(e => e.Date).Take(2).Select(d => d.First().Feeling).ToList();
        if (felt.Count == 2 && felt[0] == felt[1])
        {
            if (felt[0] == ExerciseFeeling.Hard) return WatchKind.Hard;
            if (felt[0] == ExerciseFeeling.Easy) return WatchKind.Easy;
        }
        // A walk of 30 minutes is not meant to grow. Said too hard the last time: not the moment to ask for more.
        if (measure == ExerciseMeasure.Minutes || felt.FirstOrDefault() == ExerciseFeeling.Hard) return null;
        var days = GuidedSessionEndpoints.DaysOf(entries.Where(e => e.Amount != null)).TakeLast(StalledSessions).ToList();
        if (days.Count < StalledSessions || days[^1].Date.DayNumber - days[0].Date.DayNumber < StalledDays) return null;
        return days.Skip(1).Any(d => Better(d.Best, days[0].Best)) ? null : WatchKind.Stalled;
    }

    private static bool Better(LoggedSet a, LoggedSet b)
    {
        var (x, y) = (Math.Round(a.WeightKg ?? 0, 1), Math.Round(b.WeightKg ?? 0, 1));
        return x > y || (x == y && a.Amount > b.Amount);
    }

    /// <summary>Last week, when it went by with the plan in hand: nothing done, or at least two days missed.</summary>
    public static MissedWeek? Missed(DateOnly today, DateOnly? sentOn, int planned, IEnumerable<DateOnly> daysDone)
    {
        var start = today.AddDays(-TrainingEndpoints.DayIndexOf(today) - 7);
        if (sentOn is null || sentOn > start || planned == 0) return null;
        var done = daysDone.Where(d => d >= start && d < start.AddDays(7)).Distinct().Count();
        return done == 0 || planned - done >= 2 ? new(start, done, planned) : null;
    }

    // ---------- Client ----------

    /// <summary>The pro who will read how it felt: the one who prepared this plan, while the client shares their sessions. Null: do not ask.</summary>
    internal static async Task<string?> ReaderAsync(AppDbContext db, Profile member, Guid? fileId) =>
        fileId is { } file && file != member.Id && await db.ProClientLinks.AnyAsync(l => l.ClientProfileId == file && l.UserId == member.UserId && l.RevokedAt == null && l.Training && l.SessionsConsentAt != null)
            ? await LinkEndpoints.ProNameOfFileAsync(db, file) : null;

    public static void MapFeeling(this IEndpointRouteBuilder app) =>
        // By plan row and day, like the guided session, which can send it long after (no network in the gym). 409: nothing to attach it to.
        app.MapPut("/api/training/feeling", async (FeelingRequest r, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (r.Feeling is { } f && !Enum.IsDefined(f)) return Results.Problem("Ressenti invalide.", statusCode: 400);
            var note = string.IsNullOrWhiteSpace(r.Note) || r.Feeling is null ? null : r.Note.Trim();
            if (note is { Length: > MaxWords }) return Results.Problem($"Maximum de {MaxWords} caractères.", statusCode: 400);
            var entry = await db.WorkoutLog.FirstOrDefaultAsync(e => e.ProfileId == p.Id && e.Date == r.Date && e.PlanItemId == r.PlanItemId);
            if (entry is null) return Results.Problem("Note d'abord cet exercice.", statusCode: 409);
            var file = await db.WorkoutPlanItems.Where(i => i.Id == r.PlanItemId).Select(i => db.WorkoutPlans.Where(w => w.Id == i.WorkoutPlanId).Select(w => w.ProfileId).FirstOrDefault()).FirstOrDefaultAsync();
            if (r.Feeling is not null && await ReaderAsync(db, p, file) is null) return Results.Problem("Tu ne partages pas tes séances avec un professionnel.", statusCode: 409);
            (entry.Feeling, entry.FeelingNote) = (r.Feeling, note);
            await db.SaveChangesAsync();
            return Results.NoContent();
        }).WithTags("Training").RequireAuthorization();

    // ---------- Pro ----------

    internal static void MapAdjust(RouteGroupBuilder plans) =>
        plans.MapPost("/{id:guid}/adjust", async (Guid id, AdjustRequest r, HttpContext http, AppDbContext db, TimeProvider clock, Notifier notifier) =>
        {
            if (await ProEndpoints.ClientAsync(db, http) is not { } c || await TrainingEndpoints.LoadPlanAsync(db, id, c.Id) is not { } plan) return Results.NotFound();
            var exercise = plan.Items.Where(i => i.ExerciseId == r.ExerciseId).ToList();
            var rows = exercise.Where(i => r.ItemIds is { } ids && ids.Contains(i.Id)).ToList();
            var changes = r.Sets is not null || r.Amount is not null || r.WeightKg is not null || r.ReplaceWithId is not null;
            // The week changed since the page was opened.
            if (exercise.Count == 0 || (changes && (rows.Count == 0 || rows.Count != r.ItemIds!.Distinct().Count()))) return Results.Problem("Sa semaine a changé entre-temps. Recharge la page.", statusCode: 409);

            Exercise? other = null;
            if (r.ReplaceWithId is { } otherId)
            {
                other = await db.Exercises.FirstOrDefaultAsync(e => e.Id == otherId && e.IsActive);
                if (other is null || other.Id == r.ExerciseId) return Results.Problem("Exercice introuvable.", statusCode: 400);
            }
            var now = clock.GetUtcNow();
            foreach (var i in exercise) i.AdjustedAt = now;
            if (changes)
            {
                foreach (var i in rows)
                {
                    if (other is not null)
                    {
                        // Another exercise: its own load and advice, and its usual dose when it is not counted the same way.
                        if (other.Measure != i.Exercise!.Measure) (i.Sets, i.Amount, i.RestSeconds) = TrainingEndpoints.DefaultDose(other.Measure);
                        (i.ExerciseId, i.Exercise, i.WeightKg, i.Note) = (other.Id, other, null, null);
                    }
                    if (r.Sets is { } s) i.Sets = s;
                    if (r.Amount is { } a) i.Amount = a;
                    if (r.WeightKg is { } w) i.WeightKg = w == 0 ? null : w;
                    if (r.Note is { } n) i.Note = string.IsNullOrWhiteSpace(n) ? null : n.Trim();
                    if (TrainingEndpoints.Validate(i) is { } error) return Results.Problem(error, statusCode: 400);
                }
                plan.UpdatedAt = now;
            }
            await db.SaveChangesAsync();
            if (changes && plan.SentAt is not null) await TellAsync(db, notifier, c.Id, "Ton professionnel a ajusté ton plan d'entraînement.");
            return Results.NoContent();
        });

    /// <summary>A notice to the client, when they are linked for training.</summary>
    internal static async Task TellAsync(AppDbContext db, Notifier notifier, Guid clientId, string text)
    {
        if (await db.ProClientLinks.AnyAsync(l => l.ClientProfileId == clientId && l.RevokedAt == null && l.Training))
            await notifier.NotifyLinkedClientAsync(clientId, new PushMessage("I AM NUTRITION", text, "/app/entrainement", "pro"));
    }

    /// <summary>For the list of clients: who said "trop dur" twice in a row, about which exercise. Only those who share their sessions.</summary>
    internal static async Task<Dictionary<Guid, string>> HardAsync(AppDbContext db, IReadOnlyCollection<(Guid ClientId, Guid UserId)> sharing, CancellationToken ct = default)
    {
        if (sharing.Count == 0) return [];
        var users = sharing.Select(s => (Guid?)s.UserId).ToList();
        var own = await db.Profiles.AsNoTracking().Where(p => users.Contains(p.UserId) && p.FollowedWorkoutPlanId != null).Select(p => new { p.Id, p.UserId, p.FollowedWorkoutPlanId }).ToListAsync(ct);
        var (profileIds, planIds, files) = (own.Select(p => p.Id).ToList(), own.Select(p => p.FollowedWorkoutPlanId!.Value).ToList(), sharing.Select(s => (Guid?)s.ClientId).ToList());
        var felt = await db.WorkoutLog.AsNoTracking().Where(e => profileIds.Contains(e.ProfileId) && e.Feeling != null).ToListAsync(ct);
        if (felt.Count == 0) return [];
        var plans = await db.WorkoutPlans.AsNoTracking().Include(w => w.Items).ThenInclude(i => i.Exercise).Where(w => planIds.Contains(w.Id) && files.Contains(w.ProfileId) && w.SentAt != null).ToListAsync(ct);
        var found = new Dictionary<Guid, string>();
        foreach (var (client, user) in sharing)
            if (own.FirstOrDefault(p => p.UserId == user) is { } me && plans.FirstOrDefault(w => w.Id == me.FollowedWorkoutPlanId && w.ProfileId == client) is { } plan
                && Watch(plan, felt.Where(e => e.ProfileId == me.Id)).FirstOrDefault(w => w.Kind == WatchKind.Hard) is { } hard)
                found[client] = hard.Name;
        return found;
    }
}
