using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Notifications;
using Microsoft.EntityFrameworkCore;
using static IamNutrition.Api.Endpoints.TrainingEndpoints;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// The training side of the pro portal (B-41).
/// - Pro: write a training week in a client's file (blank, or from a program), send it, and see the sessions the client shares.
/// - Client: see that a plan is ready (free), read it and follow it (feature "pro-plans").
/// The plan stays the pro's: the client follows it live, so a change shows right away.
/// </summary>
public static class ProTrainingEndpoints
{
    /// <summary>How far back the pro sees: four weeks, the current one included.</summary>
    private const int Weeks = 4;

    public sealed record CreateRequest(string? Name, Guid? FromProgramId, Guid? FromProPlanId);
    public sealed record ProPlanSummary(Guid Id, string Name, int TrainingDays, int Exercises, DateTimeOffset? SentAt, DateTimeOffset UpdatedAt);
    public sealed record ProPlan(DateTimeOffset? SentAt, PlanDto Plan);

    /// <param name="Done">Days with something noted.</param>
    /// <param name="Planned">Training days of the plan sent, for the weeks since it was sent. Null = nothing was planned that week.</param>
    public sealed record WeekRow(DateOnly Start, int Done, int? Planned);
    public sealed record DoneExercise(string Name, ExerciseMeasure Measure, int? Sets, int? Amount, double? WeightKg, double Minutes, ExerciseFeeling? Feeling, string? FeelingNote);
    public sealed record DayRow(DateOnly Date, List<DoneExercise> Exercises);
    /// <summary>The first and the latest best set of an exercise, over everything the client noted, and the last time they said how it felt.</summary>
    public sealed record ExerciseRow(int Id, string Name, ExerciseMeasure Measure, LoggedSet First, LoggedSet Latest, int Days, DateOnly LastOn, ExerciseFeeling? Feeling);
    public sealed record ClientTraining(List<WeekRow> Weeks, List<DayRow> Days, List<ExerciseRow> Exercises, List<ProFollowUp.WatchRow> Watch, ProFollowUp.MissedWeek? Missed);

    /// <summary>What anyone sees of a plan prepared for them, Premium or not: that it is there, by whom, and its size.</summary>
    /// <param name="Days">The training days: 0 = Monday … 6 = Sunday.</param>
    public sealed record SharedTraining(Guid Id, string Name, string ProName, List<int> Days, int Exercises, string? Notes, bool Followed, bool Locked, DateTimeOffset UpdatedAt);

    public static void MapProTraining(this IEndpointRouteBuilder app)
    {
        MapPro(app.MapGroup("/api/pro/clients/{clientId:guid}").WithTags("Pro").RequireAuthorization(Policies.Pro));
        MapClient(app.MapGroup("/api/shared/training").WithTags("Links").RequireAuthorization());
    }

    // ---------- Pro ----------

    private static void MapPro(RouteGroupBuilder root)
    {
        var g = root.MapGroup("/training-plans");

        g.MapGet("/", async (HttpContext http, AppDbContext db) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            return Results.Ok(await db.WorkoutPlans.AsNoTracking().Where(w => w.ProfileId == c.Id).OrderByDescending(w => w.UpdatedAt)
                .Select(w => new ProPlanSummary(w.Id, w.Name, w.Items.Select(i => i.DayIndex).Distinct().Count(), w.Items.Count, w.SentAt, w.UpdatedAt)).ToListAsync());
        });

        g.MapPost("/", async (CreateRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            if (await db.WorkoutPlans.CountAsync(w => w.ProfileId == c.Id) >= MaxPlans) return Results.Problem($"Maximum de {MaxPlans} plans.", statusCode: 400);
            WorkoutPlan? source = null;
            if (r.FromProgramId is { } programId)
            {
                // A program and its content have the same id.
                source = await db.WorkoutPlans.AsNoTracking().Include(w => w.Items).FirstOrDefaultAsync(w => w.Id == programId && db.WorkoutTemplates.Any(t => t.Id == programId && t.IsPublished));
                if (source is null) return Results.Problem("Programme introuvable.", statusCode: 400);
            }
            else if (r.FromProPlanId is { } mine)
            {
                var pro = http.User.UserId();
                source = await db.WorkoutPlans.AsNoTracking().Include(w => w.Items).FirstOrDefaultAsync(w => w.ProPlanId == mine && db.ProPlans.Any(p => p.Id == mine && p.ProUserId == pro));
                if (source is null) return Results.Problem("Plan introuvable.", statusCode: 400);
                source.Name = await db.ProPlans.Where(p => p.Id == mine).Select(p => p.Name).FirstAsync();
            }
            var name = string.IsNullOrWhiteSpace(r.Name) ? source?.Name ?? "Plan d'entraînement" : r.Name.Trim();
            if (name.Length > 150) return Results.Problem("Nom trop long.", statusCode: 400);
            var now = clock.GetUtcNow();
            var plan = new WorkoutPlan { ProfileId = c.Id, Name = name, FromProPlanId = r.FromProgramId is null ? r.FromProPlanId : null, CreatedAt = now, UpdatedAt = now, Items = source is null ? [] : CopyItems(source) };
            db.WorkoutPlans.Add(plan);
            await db.SaveChangesAsync();
            return Results.Created($"{http.Request.Path}/{plan.Id}", ToPro((await LoadPlanAsync(db, plan.Id, c.Id))!, c));
        });

        g.MapGet("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
            await ProEndpoints.ClientAsync(db, http) is { } c && await LoadPlanAsync(db, id, c.Id) is { } plan ? Results.Ok(ToPro(plan, c)) : Results.NotFound());

        g.MapPut("/{id:guid}", async (Guid id, UpdatePlanRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (await ProEndpoints.ClientAsync(db, http) is not { } c || await LoadPlanAsync(db, id, c.Id) is not { } plan) return Results.NotFound();
            if (Rename(plan, r.Name, r.Notes) is { } error) return Results.Problem(error, statusCode: 400);
            plan.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToPro(plan, c));
        });

        g.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (await ProEndpoints.ClientAsync(db, http) is not { } c || await LoadPlanAsync(db, id, c.Id) is not { } plan) return Results.NotFound();
            // The client keeps what they noted; it no longer points at a row of the plan, and they no longer follow it.
            var rows = db.WorkoutPlanItems.Where(i => i.WorkoutPlanId == id).Select(i => (Guid?)i.Id);
            await db.WorkoutLog.Where(e => rows.Contains(e.PlanItemId)).ExecuteUpdateAsync(s => s.SetProperty(e => e.PlanItemId, (Guid?)null));
            await db.Profiles.Where(p => p.FollowedWorkoutPlanId == id).ExecuteUpdateAsync(s => s.SetProperty(p => p.FollowedWorkoutPlanId, (Guid?)null));
            db.WorkoutPlans.Remove(plan);
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        // Send: the client sees it from now on. Sending again only tells them that something changed.
        g.MapPost("/{id:guid}/send", async (Guid id, HttpContext http, AppDbContext db, TimeProvider clock, Notifier notifier) =>
        {
            if (await ProEndpoints.ClientAsync(db, http) is not { } c || await LoadPlanAsync(db, id, c.Id) is not { } plan) return Results.NotFound();
            if (plan.Items.Count == 0) return Results.Problem("Ajoute au moins un exercice avant d'envoyer.", statusCode: 400);
            var first = plan.SentAt is null;
            plan.SentAt ??= clock.GetUtcNow();
            await db.SaveChangesAsync();
            await ProFollowUp.TellAsync(db, notifier, c.Id, first ? "Ton professionnel t'a préparé un plan d'entraînement." : "Ton professionnel a ajusté ton plan d'entraînement.");
            return Results.Ok(ToPro(plan, c));
        });

        ProFollowUp.MapAdjust(g);
        MapItemRoutes(g, async (http, db) => await ProEndpoints.ClientAsync(db, http) is { } c ? (c.Id, null, c.WeightKg) : null, () => Results.NotFound());

        // What the client did (only while they share their sessions). "date" = the pro's today.
        root.MapGet("/training", async (DateOnly? date, HttpContext http, AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            if (await ProEndpoints.ClientAsync(db, http) is not { } c) return Results.NotFound();
            var link = await db.ProClientLinks.AsNoTracking().FirstOrDefaultAsync(l => l.ClientProfileId == c.Id && l.RevokedAt == null, ct);
            if (link is null) return Results.NotFound();
            if (link.SessionsConsentAt is null) return Results.Problem("Ton client ne partage pas ses séances.", statusCode: 403);
            var own = await db.Profiles.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == link.UserId, ct);
            if (own is null) return Results.Problem("Le client n'a pas encore rempli son profil dans l'app.", statusCode: 409);
            var today = date ?? DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            if (BadDate(today, clock)) return Results.Problem("Date invalide.", statusCode: 400);

            var from = today.AddDays(-DayIndexOf(today) - 7 * (Weeks - 1));
            var log = await db.WorkoutLog.AsNoTracking().Include(e => e.Exercise).Where(e => e.ProfileId == own.Id && e.Date <= today)
                .OrderByDescending(e => e.Date).ThenByDescending(e => e.CreatedAt).Take(3000).ToListAsync(ct);
            var recent = log.Where(e => e.Date >= from).ToList();
            var plan = await db.WorkoutPlans.AsNoTracking().Include(w => w.Items).ThenInclude(i => i.Exercise)
                .FirstOrDefaultAsync(w => w.Id == own.FollowedWorkoutPlanId && w.ProfileId == c.Id && w.SentAt != null, ct);
            var planned = plan?.Items.Select(i => i.DayIndex).Distinct().Count() ?? 0;
            var sent = plan is null ? (DateOnly?)null : DateOnly.FromDateTime(plan.SentAt!.Value.UtcDateTime);
            var weeks = Enumerable.Range(0, Weeks).Select(k => from.AddDays(7 * k)).Select(start => new WeekRow(start,
                recent.Where(e => e.Date >= start && e.Date < start.AddDays(7)).Select(e => e.Date).Distinct().Count(),
                sent is { } s && s < start.AddDays(7) ? planned : null)).ToList();
            var days = recent.GroupBy(e => e.Date).OrderByDescending(d => d.Key).Select(d => new DayRow(d.Key,
                [.. d.OrderBy(e => e.CreatedAt).Select(e => new DoneExercise(e.Exercise!.Name, e.Exercise.Measure, e.Sets, e.Amount, e.WeightKg, e.Minutes, e.Feeling, e.FeelingNote))])).ToList();
            var exercises = log.Where(e => e.Amount != null).GroupBy(e => e.ExerciseId).Select(x =>
            {
                var per = GuidedSessionEndpoints.DaysOf(x);
                var ex = x.First().Exercise!;
                return new ExerciseRow(ex.Id, ex.Name, ex.Measure, per[0].Best, per[^1].Best, per.Count, per[^1].Date, x.FirstOrDefault(e => e.Feeling != null)?.Feeling);
            }).OrderByDescending(x => x.LastOn).ThenByDescending(x => x.Days).ThenBy(x => x.Name).Take(30).ToList();
            return Results.Ok(new ClientTraining(weeks, days, exercises, plan is null ? [] : ProFollowUp.Watch(plan, log), ProFollowUp.Missed(today, sent, planned, recent.Select(e => e.Date))));
        });
    }

    private static ProPlan ToPro(WorkoutPlan plan, Profile client) => new(plan.SentAt, ToPlan(plan, false, client.WeightKg));

    // ---------- Client ----------

    /// <summary>The plans sent to this account by the pros it is linked to for training.</summary>
    private static IQueryable<WorkoutPlan> SentTo(AppDbContext db, Guid userId) =>
        db.WorkoutPlans.Where(w => w.SentAt != null && db.ProClientLinks.Any(l => l.UserId == userId && l.RevokedAt == null && l.Training && l.ClientProfileId == w.ProfileId));

    private static void MapClient(RouteGroupBuilder g)
    {
        g.MapGet("/", async (HttpContext http, AppDbContext db) =>
        {
            var followed = (await TrackingEndpoints.ProfileAsync(db, http))?.FollowedWorkoutPlanId;
            var locked = !await ProPlansAsync(http);
            var plans = await SentTo(db, http.User.UserId()).AsNoTracking().Include(w => w.Items).OrderByDescending(w => w.UpdatedAt).ToListAsync();
            var list = new List<SharedTraining>();
            foreach (var w in plans)
                list.Add(new(w.Id, w.Name, await LinkEndpoints.ProNameOfFileAsync(db, w.ProfileId!.Value), [.. w.Items.Select(i => i.DayIndex).Distinct().Order()],
                    w.Items.Count, w.Notes, !locked && w.Id == followed, locked, w.UpdatedAt));
            return Results.Ok(list);
        });

        var open = g.MapGroup("").RequireAuthorization(Features.Policy(Features.ProPlans));

        open.MapGet("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var plan = await SentTo(db, http.User.UserId()).AsNoTracking().Include(w => w.Items).ThenInclude(i => i.Exercise).FirstOrDefaultAsync(w => w.Id == id);
            if (plan is null) return Results.NotFound();
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            return Results.Ok(ToPlan(plan, p?.FollowedWorkoutPlanId == plan.Id, p?.WeightKg));
        });

        open.MapPost("/{id:guid}/follow", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (!await SentTo(db, http.User.UserId()).AnyAsync(w => w.Id == id)) return Results.NotFound();
            p.FollowedWorkoutPlanId = id;
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }
}
