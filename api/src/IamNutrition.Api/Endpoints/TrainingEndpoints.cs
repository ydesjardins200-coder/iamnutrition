using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Volet Entraînement, built like the nutrition side: exercise library, training journal per day
/// (the followed plan's session + what was done), the member's own weekly plans, and ready-made programs.
/// Burned calories are shown for information: the daily targets already count the routine of the profile
/// (Dom's engine), so a session never changes them (rule to decide with Dom).
/// </summary>
public static class TrainingEndpoints
{
    internal const int MaxPlans = 10;
    internal const int MaxItemsPerDay = 20;

    public sealed record ExerciseDto(int Id, string Name, ExerciseKind Kind, MuscleGroup Muscle, Equipment Equipment, TrainingLevel Level,
        ExerciseMeasure Measure, double Met, string? Instructions, string? ImageUrl);
    public sealed record ItemDto(Guid Id, int DayIndex, int Position, ExerciseDto Exercise, int Sets, int Amount, int? RestSeconds, string? Note, double Minutes, double? Kcal, double? WeightKg = null);
    public sealed record PlanDayDto(int DayIndex, List<ItemDto> Items, double Minutes, double? Kcal);
    public sealed record PlanDto(Guid Id, string Name, string? Notes, bool Followed, List<PlanDayDto> Days, DateTimeOffset UpdatedAt);
    public sealed record PlanSummary(Guid Id, string Name, int TrainingDays, int Exercises, bool Followed, DateTimeOffset UpdatedAt);

    public sealed record EntryDto(Guid Id, ExerciseDto Exercise, int? Sets, int? Amount, double? WeightKg, double Minutes, double Kcal, Guid? PlanItemId,
        ExerciseFeeling? Feeling = null, string? FeelingNote = null);
    public sealed record PlannedDto(ItemDto Item, Guid? EntryId);
    /// <param name="ProName">The pro who prepared the plan followed, when it is not the member's own.</param>
    /// <param name="FeelingFor">The pro who will read how each exercise felt. Null: do not ask.</param>
    public sealed record TrainingDay(DateOnly Date, Guid? PlanId, string? PlanName, List<PlannedDto> Planned, List<EntryDto> Entries,
        double Minutes, double Kcal, double WeightKg, string? ProName = null, string? FeelingFor = null);

    public sealed record ProgramCard(Guid Id, string Name, TrainingGoal Goal, TrainingLevel Level, TrainingPlace Place, string Summary,
        int Weeks, int SessionsPerWeek, string AuthorName, bool IsFree, bool Locked, string? ImageUrl);
    public sealed record ProgramDetail(ProgramCard Card, string? Description, PlanDto Plan);

    public sealed record CreatePlanRequest(string? Name);
    public sealed record UpdatePlanRequest(string? Name, string? Notes);
    public sealed record AddItemRequest(int DayIndex, int ExerciseId, int? Sets, int? Amount, int? RestSeconds, string? Note, double? WeightKg = null);
    public sealed record UpdateItemRequest(int? Sets, int? Amount, int? RestSeconds, string? Note, int? DayIndex, int? Position, double? WeightKg = null);
    public sealed record CopyDayRequest(int FromDay, List<int> ToDays);
    public sealed record AddEntryRequest(DateOnly Date, int ExerciseId, int? Sets, int? Amount, double? WeightKg, double? Minutes, Guid? PlanItemId);
    public sealed record UpdateEntryRequest(int? Sets, int? Amount, double? WeightKg, double? Minutes);

    public sealed record ExerciseEdit(string Name, ExerciseKind Kind, MuscleGroup Muscle, Equipment Equipment, TrainingLevel Level,
        ExerciseMeasure Measure, double Met, string? Instructions, string? ImageUrl, bool IsActive);
    public sealed record AdminExercise(ExerciseDto Exercise, bool IsActive, int UsedBy, DateTimeOffset? EditedAt);
    public sealed record CreateProgramRequest(string? Name, TrainingGoal Goal, TrainingLevel Level, TrainingPlace Place);
    public sealed record UpdateProgramRequest(string? Name, string? Summary, string? Description, TrainingGoal? Goal, TrainingLevel? Level,
        TrainingPlace? Place, int? Weeks, string? AuthorName, bool? IsPublished, bool? IsFree, int? SortOrder, string? ImageUrl);
    public sealed record AdminProgram(Guid Id, string Name, TrainingGoal Goal, TrainingLevel Level, TrainingPlace Place, string Summary,
        string? Description, int Weeks, string AuthorName, bool IsPublished, bool IsFree, int SortOrder, string? ImageUrl, int Exercises, DateTimeOffset UpdatedAt);
    public sealed record AdminProgramDetail(AdminProgram Meta, PlanDto Plan);

    public static void MapTraining(this IEndpointRouteBuilder app)
    {
        var member = app.MapGroup("/api/training").WithTags("Training").RequireAuthorization();
        MapLibrary(member);
        MapJournal(member);
        MapPrograms(member);
        MapPlans(app.MapGroup("/api/training/plans").WithTags("Training").RequireAuthorization(Features.Policy(Features.TrainingPlans)));
        var admin = app.MapGroup("/api/admin/training").WithTags("Admin").RequireAuthorization(Policies.Content);
        MapAdminExercises(admin);
        MapAdminPrograms(admin);
        app.MapStudio();
    }

    // ---------- Calories ----------

    /// <summary>Time one exercise takes: reps ≈ 3 s each, held seconds, or minutes; plus the rest between sets (60 s by default).</summary>
    public static double MinutesFor(ExerciseMeasure measure, int sets, int amount, int? restSeconds)
    {
        sets = Math.Max(1, sets);
        if (measure == ExerciseMeasure.Minutes) return sets * amount + (sets - 1) * (restSeconds ?? 0) / 60.0;
        var work = measure == ExerciseMeasure.Reps ? amount * 3 : amount;
        return Math.Round((sets * work + (sets - 1) * (restSeconds ?? 60)) / 60.0, 1);
    }

    /// <summary>Standard MET formula: kcal = MET × body weight (kg) × hours.</summary>
    public static double KcalFor(double met, double weightKg, double minutes) => Math.Round(met * weightKg * minutes / 60.0);

    internal static async Task<double> WeightOnAsync(AppDbContext db, Profile p, DateOnly date) =>
        await db.WeightLog.AsNoTracking().Where(w => w.ProfileId == p.Id && w.Date <= date).OrderByDescending(w => w.Date)
            .Select(w => (double?)w.WeightKg).FirstOrDefaultAsync() ?? p.WeightKg;

    // ---------- Library ----------

    internal static ExerciseDto ToDto(Exercise e) => new(e.Id, e.Name, e.Kind, e.Muscle, e.Equipment, e.Level, e.Measure, e.Met, e.Instructions, e.ImageUrl);

    private static void MapLibrary(RouteGroupBuilder g)
    {
        g.MapGet("/exercises", async (string? q, MuscleGroup? muscle, Equipment? equipment, ExerciseKind? kind, AppDbContext db) =>
        {
            var query = db.Exercises.AsNoTracking().Where(e => e.IsActive);
            if (!string.IsNullOrWhiteSpace(q))
            {
                var n = TextNormalizer.Normalize(q);
                if (n.Length > 60) return Results.Problem("Recherche trop longue.", statusCode: 400);
                query = query.Where(e => e.NormalizedName.Contains(n));
            }
            if (muscle is { } m) query = query.Where(e => e.Muscle == m);
            if (equipment is { } eq) query = query.Where(e => e.Equipment == eq);
            if (kind is { } k) query = query.Where(e => e.Kind == k);
            var list = await query.OrderBy(e => e.Name).Take(100).ToListAsync();
            return Results.Ok(list.Select(ToDto));
        });

        g.MapGet("/exercises/{id:int}", async (int id, AppDbContext db) =>
            await db.Exercises.AsNoTracking().FirstOrDefaultAsync(e => e.Id == id && e.IsActive) is { } e ? Results.Ok(ToDto(e)) : Results.NotFound());
    }

    // ---------- The plan followed ----------

    /// <summary>
    /// The plans the member can follow: their own and, when allowed, those a linked pro sent them (B-41). The pro's plan is read live:
    /// what the pro changes shows right away, and it is gone as soon as the link ends.
    /// </summary>
    internal static IQueryable<WorkoutPlan> Followable(AppDbContext db, Profile p, bool proPlans) =>
        db.WorkoutPlans.Where(w => w.ProfileId == p.Id
            || (proPlans && w.SentAt != null && db.ProClientLinks.Any(l => l.UserId == p.UserId && l.RevokedAt == null && l.Training && l.ClientProfileId == w.ProfileId)));

    internal static Task<bool> ProPlansAsync(HttpContext http) =>
        http.RequestServices.GetRequiredService<FeatureStore>().CanAsync(http.User, Features.ProPlans, http.RequestServices.GetRequiredService<TimeProvider>());

    // ---------- Journal ----------

    private static readonly DateOnly MinDate = new(2020, 1, 1);
    private static IResult NoProfile() => Results.Problem("Complète ton profil d'abord.", statusCode: 409);
    private static IResult InvalidDate() => Results.Problem("Date invalide.", statusCode: 400);
    internal static bool BadDate(DateOnly d, TimeProvider clock) => d < MinDate || d > DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime).AddDays(1);
    /// <summary>0 = Monday … 6 = Sunday.</summary>
    public static int DayIndexOf(DateOnly d) => ((int)d.DayOfWeek + 6) % 7;

    internal static EntryDto ToEntry(WorkoutLogEntry e) => new(e.Id, ToDto(e.Exercise!), e.Sets, e.Amount, e.WeightKg, e.Minutes, e.Kcal, e.PlanItemId, e.Feeling, e.FeelingNote);

    private static void MapJournal(RouteGroupBuilder g)
    {
        g.MapGet("/day/{date}", async (DateOnly date, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (BadDate(date, clock)) return InvalidDate();
            return Results.Ok(await DayAsync(db, p, date, await ProPlansAsync(http)));
        });

        g.MapGet("/days", async (DateOnly from, DateOnly to, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (to < from || to.DayNumber - from.DayNumber > 62) return Results.Problem("Période invalide.", statusCode: 400);
            var days = await db.WorkoutLog.AsNoTracking().Where(e => e.ProfileId == p.Id && e.Date >= from && e.Date <= to)
                .Select(e => e.Date).Distinct().OrderBy(d => d).ToListAsync();
            return Results.Ok(days);
        });

        g.MapPost("/entries", async (AddEntryRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (BadDate(r.Date, clock)) return InvalidDate();
            WorkoutPlanItem? item = null;
            if (r.PlanItemId is { } itemId)
            {
                var plans = Followable(db, p, await ProPlansAsync(http));
                item = await db.WorkoutPlanItems.AsNoTracking().FirstOrDefaultAsync(i => i.Id == itemId && plans.Any(w => w.Id == i.WorkoutPlanId));
                if (item is null) return Results.Problem("Ligne du plan introuvable.", statusCode: 400);
                if (await db.WorkoutLog.AnyAsync(e => e.ProfileId == p.Id && e.Date == r.Date && e.PlanItemId == itemId))
                    return Results.Problem("Déjà noté pour cette journée.", statusCode: 409);
            }
            // A planned row is logged with its own exercise (even one retired from the library since); a free entry needs an active one.
            var exId = item?.ExerciseId ?? r.ExerciseId;
            var ex = await db.Exercises.FirstOrDefaultAsync(e => e.Id == exId && (e.IsActive || item != null));
            if (ex is null) return Results.Problem("Exercice introuvable.", statusCode: 400);
            var entry = new WorkoutLogEntry { ProfileId = p.Id, Date = r.Date, ExerciseId = ex.Id, Exercise = ex, PlanItemId = item?.Id, CreatedAt = clock.GetUtcNow() };
            var error = Apply(entry, ex, r.Sets ?? item?.Sets, r.Amount ?? item?.Amount, r.WeightKg ?? item?.WeightKg, r.Minutes, item?.RestSeconds, await WeightOnAsync(db, p, r.Date));
            if (error is not null) return Results.Problem(error, statusCode: 400);
            db.WorkoutLog.Add(entry);
            await db.SaveChangesAsync();
            return Results.Ok(ToEntry(entry));
        });

        g.MapPut("/entries/{id:guid}", async (Guid id, UpdateEntryRequest r, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var entry = await db.WorkoutLog.Include(e => e.Exercise).FirstOrDefaultAsync(e => e.Id == id && e.ProfileId == p.Id);
            if (entry is null) return Results.NotFound();
            var error = Apply(entry, entry.Exercise!, r.Sets ?? entry.Sets, r.Amount ?? entry.Amount, r.WeightKg ?? entry.WeightKg, r.Minutes, null, await WeightOnAsync(db, p, entry.Date));
            if (error is not null) return Results.Problem(error, statusCode: 400);
            // Corrected as a whole: the detail set by set would contradict it.
            if (r.Sets is not null || r.Amount is not null || r.WeightKg is not null) entry.SetLog = null;
            await db.SaveChangesAsync();
            return Results.Ok(ToEntry(entry));
        });

        g.MapDelete("/entries/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var n = await db.WorkoutLog.Where(e => e.Id == id && e.ProfileId == p.Id).ExecuteDeleteAsync();
            return n == 0 ? Results.NotFound() : Results.NoContent();
        });

        // "Séance faite": checks off every planned exercise of the day not noted yet.
        g.MapPost("/day/{date}/done", async (DateOnly date, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (BadDate(date, clock)) return InvalidDate();
            if (p.FollowedWorkoutPlanId is not { } planId) return Results.Problem("Aucun plan suivi.", statusCode: 400);
            var proPlans = await ProPlansAsync(http);
            if (!await Followable(db, p, proPlans).AnyAsync(w => w.Id == planId)) return Results.Problem("Aucun plan suivi.", statusCode: 400);
            var day = DayIndexOf(date);
            var items = await db.WorkoutPlanItems.Include(i => i.Exercise).Where(i => i.WorkoutPlanId == planId && i.DayIndex == day).ToListAsync();
            var done = (await db.WorkoutLog.Where(e => e.ProfileId == p.Id && e.Date == date && e.PlanItemId != null).Select(e => e.PlanItemId).ToListAsync()).ToHashSet();
            var weight = await WeightOnAsync(db, p, date);
            foreach (var i in items.Where(i => !done.Contains(i.Id)))
            {
                var entry = new WorkoutLogEntry { ProfileId = p.Id, Date = date, ExerciseId = i.ExerciseId, Exercise = i.Exercise, PlanItemId = i.Id, CreatedAt = clock.GetUtcNow() };
                Apply(entry, i.Exercise!, i.Sets, i.Amount, i.WeightKg, null, i.RestSeconds, weight);
                db.WorkoutLog.Add(entry);
            }
            await db.SaveChangesAsync();
            return Results.Ok(await DayAsync(db, p, date, proPlans));
        });
    }

    /// <summary>Validates and fills an entry; minutes = given, or estimated from sets × amount. Returns an error message or null.</summary>
    private static string? Apply(WorkoutLogEntry e, Exercise ex, int? sets, int? amount, double? weightKg, double? minutes, int? rest, double bodyKg)
    {
        if (sets is < 1 or > 20) return "Séries : entre 1 et 20.";
        if (amount is < 1 or > 600) return "Valeur par série invalide.";
        if (weightKg is < 0 or > 500) return "Charge invalide.";
        if (minutes is < 1 or > 600) return "Durée : entre 1 et 600 minutes.";
        e.Sets = sets;
        e.Amount = amount;
        e.WeightKg = weightKg;
        e.Minutes = minutes ?? (amount is { } a ? MinutesFor(ex.Measure, sets ?? 1, a, rest) : 0);
        if (e.Minutes <= 0) return "Indique une durée ou des séries.";
        e.Kcal = KcalFor(ex.Met, bodyKg, e.Minutes);
        return null;
    }

    internal static async Task<TrainingDay> DayAsync(AppDbContext db, Profile p, DateOnly date, bool proPlans)
    {
        var weight = await WeightOnAsync(db, p, date);
        var entries = await db.WorkoutLog.AsNoTracking().Include(e => e.Exercise).Where(e => e.ProfileId == p.Id && e.Date == date)
            .OrderBy(e => e.CreatedAt).ToListAsync();
        var planned = new List<PlannedDto>();
        string? planName = null;
        Guid? planId = null;
        string? proName = null, feelingFor = null;
        if (p.FollowedWorkoutPlanId is { } fid && await Followable(db, p, proPlans).AsNoTracking().FirstOrDefaultAsync(w => w.Id == fid) is { } plan)
        {
            if (plan.ProfileId != p.Id) proName = await LinkEndpoints.ProNameOfFileAsync(db, plan.ProfileId!.Value);
            feelingFor = await ProFollowUp.ReaderAsync(db, p, plan.ProfileId);
            planName = plan.Name;
            planId = plan.Id;
            var day = DayIndexOf(date);
            var items = await db.WorkoutPlanItems.AsNoTracking().Include(i => i.Exercise).Where(i => i.WorkoutPlanId == plan.Id && i.DayIndex == day)
                .OrderBy(i => i.Position).ToListAsync();
            planned = items.Select(i => new PlannedDto(ToItem(i, weight), entries.FirstOrDefault(e => e.PlanItemId == i.Id)?.Id)).ToList();
        }
        return new TrainingDay(date, planId, planName, planned, entries.Select(ToEntry).ToList(),
            Math.Round(entries.Sum(e => e.Minutes), 1), entries.Sum(e => e.Kcal), weight, proName, feelingFor);
    }

    // ---------- Plans (own) ----------

    private static ItemDto ToItem(WorkoutPlanItem i, double? weightKg)
    {
        var minutes = MinutesFor(i.Exercise!.Measure, i.Sets, i.Amount, i.RestSeconds);
        return new(i.Id, i.DayIndex, i.Position, ToDto(i.Exercise), i.Sets, i.Amount, i.RestSeconds, i.Note, minutes,
            weightKg is { } w ? KcalFor(i.Exercise.Met, w, minutes) : null, i.WeightKg);
    }

    internal static PlanDto ToPlan(WorkoutPlan plan, bool followed, double? weightKg)
    {
        var days = Enumerable.Range(0, 7).Select(d =>
        {
            var items = plan.Items.Where(i => i.DayIndex == d).OrderBy(i => i.Position).Select(i => ToItem(i, weightKg)).ToList();
            double? kcal = weightKg is null ? null : items.Sum(i => i.Kcal ?? 0);
            return new PlanDayDto(d, items, Math.Round(items.Sum(i => i.Minutes), 1), kcal);
        }).ToList();
        return new(plan.Id, plan.Name, plan.Notes, followed, days, plan.UpdatedAt);
    }

    internal static Task<WorkoutPlan?> LoadPlanAsync(AppDbContext db, Guid id, Guid? profileId) =>
        db.WorkoutPlans.Include(w => w.Items).ThenInclude(i => i.Exercise).FirstOrDefaultAsync(w => w.Id == id && w.ProfileId == profileId);

    private static void MapPlans(RouteGroupBuilder g)
    {
        g.MapGet("/", async (HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var list = await db.WorkoutPlans.AsNoTracking().Where(w => w.ProfileId == p.Id).OrderByDescending(w => w.UpdatedAt)
                .Select(w => new PlanSummary(w.Id, w.Name, w.Items.Select(i => i.DayIndex).Distinct().Count(), w.Items.Count, w.Id == p.FollowedWorkoutPlanId, w.UpdatedAt))
                .ToListAsync();
            return Results.Ok(list);
        });

        g.MapPost("/", async (CreatePlanRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return NoProfile();
            if (await db.WorkoutPlans.CountAsync(w => w.ProfileId == p.Id) >= MaxPlans) return Results.Problem($"Maximum de {MaxPlans} plans.", statusCode: 400);
            var name = string.IsNullOrWhiteSpace(r.Name) ? "Mon entraînement" : r.Name.Trim();
            if (name.Length > 150) return Results.Problem("Nom trop long.", statusCode: 400);
            var plan = new WorkoutPlan { ProfileId = p.Id, Name = name, CreatedAt = clock.GetUtcNow(), UpdatedAt = clock.GetUtcNow() };
            db.WorkoutPlans.Add(plan);
            // Without a plan to follow (or when the pro's is gone), a new one is followed right away: its sessions show in the journal.
            var followed = p.FollowedWorkoutPlanId;
            if (followed is null || !await Followable(db, p, await ProPlansAsync(http)).AnyAsync(w => w.Id == followed)) p.FollowedWorkoutPlanId = plan.Id;
            await db.SaveChangesAsync();
            return Results.Created($"/api/training/plans/{plan.Id}", ToPlan(plan, p.FollowedWorkoutPlanId == plan.Id, p.WeightKg));
        });

        g.MapGet("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var plan = await LoadPlanAsync(db, id, p.Id);
            if (plan is null) return Results.NotFound();
            return Results.Ok(ToPlan(plan, p.FollowedWorkoutPlanId == plan.Id, await WeightOnAsync(db, p, DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime))));
        });

        g.MapPut("/{id:guid}", async (Guid id, UpdatePlanRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var plan = await LoadPlanAsync(db, id, p.Id);
            if (plan is null) return Results.NotFound();
            var error = Rename(plan, r.Name, r.Notes);
            if (error is not null) return Results.Problem(error, statusCode: 400);
            plan.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToPlan(plan, p.FollowedWorkoutPlanId == plan.Id, p.WeightKg));
        });

        g.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return NoProfile();
            var plan = await db.WorkoutPlans.FirstOrDefaultAsync(w => w.Id == id && w.ProfileId == p.Id);
            if (plan is null) return Results.NotFound();
            if (p.FollowedWorkoutPlanId == id) p.FollowedWorkoutPlanId = null;
            // Journal entries keep their values; they just no longer point at a plan row.
            var itemIds = db.WorkoutPlanItems.Where(i => i.WorkoutPlanId == id).Select(i => (Guid?)i.Id);
            await db.WorkoutLog.Where(e => e.ProfileId == p.Id && itemIds.Contains(e.PlanItemId)).ExecuteUpdateAsync(s => s.SetProperty(e => e.PlanItemId, (Guid?)null));
            db.WorkoutPlans.Remove(plan);
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        g.MapPost("/{id:guid}/follow", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return NoProfile();
            if (!await db.WorkoutPlans.AnyAsync(w => w.Id == id && w.ProfileId == p.Id)) return Results.NotFound();
            p.FollowedWorkoutPlanId = id;
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        g.MapDelete("/follow", async (HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return NoProfile();
            p.FollowedWorkoutPlanId = null;
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        MapItemRoutes(g, async (http, db) => await TrackingEndpoints.ProfileAsync(db, http) is { } p ? (p.Id, p.FollowedWorkoutPlanId, p.WeightKg) : null);
    }

    /// <summary>The rows of a plan, for a copy of it. The exercises are not loaded.</summary>
    internal static List<WorkoutPlanItem> CopyItems(WorkoutPlan plan) =>
        [.. plan.Items.Select(i => new WorkoutPlanItem { DayIndex = i.DayIndex, Position = i.Position, ExerciseId = i.ExerciseId, Sets = i.Sets, Amount = i.Amount, RestSeconds = i.RestSeconds, WeightKg = i.WeightKg, Note = i.Note })];

    internal static string? Rename(WorkoutPlan plan, string? name, string? notes)
    {
        if (name is { } n)
        {
            if (string.IsNullOrWhiteSpace(n) || n.Trim().Length > 150) return "Nom invalide.";
            plan.Name = n.Trim();
        }
        if (notes is { } t)
        {
            if (t.Length > 4000) return "Notes trop longues.";
            plan.Notes = string.IsNullOrWhiteSpace(t) ? null : t;
        }
        return null;
    }

    /// <summary>
    /// Rows of a plan, shared by the member's plans, the admin's programs and the plans of a pro's client.
    /// owner: (profile id or null for a program, followed plan id, weight used for the kcal estimate); null = no profile, answered with "missing".
    /// </summary>
    internal static void MapItemRoutes(RouteGroupBuilder g, Func<HttpContext, AppDbContext, Task<(Guid? ProfileId, Guid? Followed, double? Weight)?>> owner, Func<IResult>? missing = null)
    {
        missing ??= NoProfile;
        g.MapPost("/{id:guid}/items", async (Guid id, AddItemRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (await owner(http, db) is not { } o) return missing();
            var plan = await LoadPlanAsync(db, id, o.ProfileId);
            if (plan is null) return Results.NotFound();
            if (r.DayIndex is < 0 or > 6) return Results.Problem("Jour invalide.", statusCode: 400);
            if (plan.Items.Count(i => i.DayIndex == r.DayIndex) >= MaxItemsPerDay) return Results.Problem($"Maximum de {MaxItemsPerDay} exercices par jour.", statusCode: 400);
            var ex = await db.Exercises.FirstOrDefaultAsync(e => e.Id == r.ExerciseId && e.IsActive);
            if (ex is null) return Results.Problem("Exercice introuvable.", statusCode: 400);
            var dose = DefaultDose(ex.Measure);
            var item = new WorkoutPlanItem
            {
                WorkoutPlanId = plan.Id, DayIndex = r.DayIndex, ExerciseId = ex.Id, Exercise = ex,
                Position = plan.Items.Where(i => i.DayIndex == r.DayIndex).Select(i => i.Position + 1).DefaultIfEmpty(0).Max(),
                Sets = r.Sets ?? dose.Sets,
                Amount = r.Amount ?? dose.Amount,
                RestSeconds = r.RestSeconds ?? dose.RestSeconds,
                Note = r.Note,
                WeightKg = r.WeightKg is > 0 ? r.WeightKg : null,
            };
            var error = Validate(item);
            if (error is not null) return Results.Problem(error, statusCode: 400);
            db.WorkoutPlanItems.Add(item); // EF adds it to plan.Items (fixup)
            plan.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToPlan(plan, o.Followed == plan.Id, o.Weight));
        });

        g.MapPut("/{id:guid}/items/{itemId:guid}", async (Guid id, Guid itemId, UpdateItemRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (await owner(http, db) is not { } o) return missing();
            var plan = await LoadPlanAsync(db, id, o.ProfileId);
            var item = plan?.Items.FirstOrDefault(i => i.Id == itemId);
            if (plan is null || item is null) return Results.NotFound();
            if (r.DayIndex is { } d && d != item.DayIndex)
            {
                if (d is < 0 or > 6) return Results.Problem("Jour invalide.", statusCode: 400);
                item.DayIndex = d;
                item.Position = plan.Items.Where(i => i.DayIndex == d && i.Id != item.Id).Select(i => i.Position + 1).DefaultIfEmpty(0).Max();
            }
            if (r.Position is { } pos)
            {
                // Move up or down within the day: swap with the neighbour at that place.
                var siblings = plan.Items.Where(i => i.DayIndex == item.DayIndex).OrderBy(i => i.Position).ToList();
                var from = siblings.IndexOf(item);
                var to = Math.Clamp(pos, 0, siblings.Count - 1);
                if (from != to)
                {
                    siblings.RemoveAt(from);
                    siblings.Insert(to, item);
                    for (var k = 0; k < siblings.Count; k++) siblings[k].Position = k;
                }
            }
            if (r.Sets is { } s) item.Sets = s;
            if (r.Amount is { } a) item.Amount = a;
            if (r.RestSeconds is { } rest) item.RestSeconds = rest == 0 && item.Exercise!.Measure == ExerciseMeasure.Minutes ? null : rest;
            if (r.WeightKg is { } load) item.WeightKg = load == 0 ? null : load;
            if (r.Note is { } note) item.Note = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
            var error = Validate(item);
            if (error is not null) return Results.Problem(error, statusCode: 400);
            plan.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToPlan(plan, o.Followed == plan.Id, o.Weight));
        });

        g.MapDelete("/{id:guid}/items/{itemId:guid}", async (Guid id, Guid itemId, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (await owner(http, db) is not { } o) return missing();
            var plan = await LoadPlanAsync(db, id, o.ProfileId);
            var item = plan?.Items.FirstOrDefault(i => i.Id == itemId);
            if (plan is null || item is null) return Results.NotFound();
            await db.WorkoutLog.Where(e => e.PlanItemId == itemId).ExecuteUpdateAsync(s => s.SetProperty(e => e.PlanItemId, (Guid?)null));
            plan.Items.Remove(item);
            db.WorkoutPlanItems.Remove(item);
            plan.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToPlan(plan, o.Followed == plan.Id, o.Weight));
        });

        // Copy a day's exercises onto other days (replacing what they had).
        g.MapPost("/{id:guid}/copy-day", async (Guid id, CopyDayRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (await owner(http, db) is not { } o) return missing();
            var plan = await LoadPlanAsync(db, id, o.ProfileId);
            if (plan is null) return Results.NotFound();
            if (r.FromDay is < 0 or > 6 || r.ToDays.Count == 0 || r.ToDays.Any(d => d is < 0 or > 6 || d == r.FromDay))
                return Results.Problem("Jours invalides.", statusCode: 400);
            var source = plan.Items.Where(i => i.DayIndex == r.FromDay).OrderBy(i => i.Position).ToList();
            foreach (var d in r.ToDays.Distinct())
            {
                foreach (var old in plan.Items.Where(i => i.DayIndex == d).ToList())
                {
                    await db.WorkoutLog.Where(e => e.PlanItemId == old.Id).ExecuteUpdateAsync(s => s.SetProperty(e => e.PlanItemId, (Guid?)null));
                    plan.Items.Remove(old);
                    db.WorkoutPlanItems.Remove(old);
                }
                foreach (var s in source)
                {
                    var copy = new WorkoutPlanItem { WorkoutPlanId = plan.Id, DayIndex = d, Position = s.Position, ExerciseId = s.ExerciseId, Exercise = s.Exercise, Sets = s.Sets, Amount = s.Amount, RestSeconds = s.RestSeconds, WeightKg = s.WeightKg, Note = s.Note };
                    db.WorkoutPlanItems.Add(copy); // EF adds it to plan.Items (fixup)
                }
            }
            plan.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToPlan(plan, o.Followed == plan.Id, o.Weight));
        });
    }

    /// <summary>Sets, amount and rest of an exercise just added.</summary>
    internal static (int Sets, int Amount, int? RestSeconds) DefaultDose(ExerciseMeasure m) =>
        m switch { ExerciseMeasure.Minutes => (1, 20, null), ExerciseMeasure.Seconds => (3, 30, 60), _ => (3, 10, 60) };

    internal static string? Validate(WorkoutPlanItem i)
    {
        if (i.Sets is < 1 or > 20) return "Séries : entre 1 et 20.";
        var max = i.Exercise!.Measure switch { ExerciseMeasure.Minutes => 300, ExerciseMeasure.Seconds => 600, _ => 200 };
        if (i.Amount < 1 || i.Amount > max) return "Valeur par série invalide.";
        if (i.RestSeconds is < 0 or > 600) return "Repos : entre 0 et 600 secondes.";
        if (i.WeightKg is < 0 or > 500) return "Charge invalide.";
        if (i.Note is { Length: > 200 }) return "Note trop longue.";
        return null;
    }

    // ---------- Programs ----------

    private static async Task<bool> CanStartAllAsync(HttpContext http, AppDbContext db, FeatureStore features, TimeProvider clock) =>
        (await features.AllAsync()).GetValueOrDefault(Features.TrainingPrograms) is { Premium: false }
        || await PremiumHandler.IsPremiumAsync(http.User, db, clock);

    private static ProgramCard ToCard(WorkoutTemplate t, bool canAll) => new(
        t.Id, t.Plan!.Name, t.Goal, t.Level, t.Place, t.Summary, t.Weeks, t.Plan.Items.Select(i => i.DayIndex).Distinct().Count(),
        t.AuthorName, t.IsFree, !t.IsFree && !canAll, t.ImageUrl);

    private static IQueryable<WorkoutTemplate> Templates(AppDbContext db) =>
        db.WorkoutTemplates.AsNoTracking().Include(t => t.Plan).ThenInclude(p => p!.Items).ThenInclude(i => i.Exercise);

    private static void MapPrograms(RouteGroupBuilder g)
    {
        // Browsing is open to every member (the showcase sells Premium); starting a locked program is not.
        g.MapGet("/programs", async (HttpContext http, AppDbContext db, FeatureStore features, TimeProvider clock) =>
        {
            var canAll = await CanStartAllAsync(http, db, features, clock);
            var list = await Templates(db).Where(t => t.IsPublished).OrderBy(t => t.SortOrder).ToListAsync();
            return Results.Ok(list.Select(t => ToCard(t, canAll)));
        });

        g.MapGet("/programs/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, FeatureStore features, TimeProvider clock) =>
        {
            var t = await Templates(db).FirstOrDefaultAsync(x => x.Id == id && x.IsPublished);
            if (t is null) return Results.NotFound();
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            var weight = p is null ? (double?)null : await WeightOnAsync(db, p, DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime));
            return Results.Ok(new ProgramDetail(ToCard(t, await CanStartAllAsync(http, db, features, clock)), t.Description, ToPlan(t.Plan!, false, weight)));
        });

        // Start = copy the program into the member's plans and follow it.
        g.MapPost("/programs/{id:guid}/start", async (Guid id, HttpContext http, AppDbContext db, FeatureStore features, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return NoProfile();
            var t = await Templates(db).FirstOrDefaultAsync(x => x.Id == id && x.IsPublished);
            if (t is null) return Results.NotFound();
            if (!t.IsFree && !await CanStartAllAsync(http, db, features, clock))
                return Results.Problem("Ce programme fait partie de Premium.", statusCode: 403);
            if (await db.WorkoutPlans.CountAsync(w => w.ProfileId == p.Id) >= MaxPlans) return Results.Problem($"Maximum de {MaxPlans} plans.", statusCode: 400);
            var now = clock.GetUtcNow();
            var copy = new WorkoutPlan { ProfileId = p.Id, Name = t.Plan!.Name, Notes = t.Summary, CreatedAt = now, UpdatedAt = now, Items = CopyItems(t.Plan) };
            db.WorkoutPlans.Add(copy);
            p.FollowedWorkoutPlanId = copy.Id;
            await db.SaveChangesAsync();
            return Results.Ok(new { planId = copy.Id });
        });
    }

    // ---------- Admin ----------

    private static void MapAdminExercises(RouteGroupBuilder g)
    {
        g.MapGet("/exercises", async (string? q, bool? inactive, AppDbContext db) =>
        {
            var query = db.Exercises.AsNoTracking();
            if (inactive != true) query = query.Where(e => e.IsActive);
            if (!string.IsNullOrWhiteSpace(q)) { var n = TextNormalizer.Normalize(q); query = query.Where(e => e.NormalizedName.Contains(n)); }
            var list = await query.OrderBy(e => e.Name).Take(300)
                .Select(e => new { e, used = db.WorkoutPlanItems.Count(i => i.ExerciseId == e.Id) }).ToListAsync();
            return Results.Ok(list.Select(x => new AdminExercise(ToDto(x.e), x.e.IsActive, x.used, x.e.EditedAt)));
        });

        g.MapPost("/exercises", async (ExerciseEdit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var e = new Exercise { Source = "admin" };
            var error = await ApplyExerciseAsync(db, e, r);
            if (error is not null) return Results.Problem(error, statusCode: 400);
            e.EditedAt = clock.GetUtcNow();
            db.Exercises.Add(e);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "exercise.create", e.Name);
            return Results.Ok(new AdminExercise(ToDto(e), e.IsActive, 0, e.EditedAt));
        });

        g.MapPut("/exercises/{id:int}", async (int id, ExerciseEdit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var e = await db.Exercises.FirstOrDefaultAsync(x => x.Id == id);
            if (e is null) return Results.NotFound();
            var error = await ApplyExerciseAsync(db, e, r);
            if (error is not null) return Results.Problem(error, statusCode: 400);
            e.EditedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "exercise.edit", e.Name);
            return Results.Ok(new AdminExercise(ToDto(e), e.IsActive, await db.WorkoutPlanItems.CountAsync(i => i.ExerciseId == e.Id), e.EditedAt));
        });
    }

    /// <summary>A photo uploaded in the admin, or one of the site's (/training/…). The browser would refuse one from elsewhere. What is there already stays accepted.</summary>
    private static bool BadPhoto(string? url, string? current) =>
        !string.IsNullOrWhiteSpace(url) && url.Trim() != current && (url.Length > 300 || !(url.Trim().StartsWith(ImageEndpoints.Prefix) || url.Trim().StartsWith("/training/")));

    private static async Task<string?> ApplyExerciseAsync(AppDbContext db, Exercise e, ExerciseEdit r)
    {
        var name = r.Name?.Trim() ?? "";
        if (name.Length is < 2 or > 120) return "Nom invalide.";
        if (!Enum.IsDefined(r.Kind) || !Enum.IsDefined(r.Muscle) || !Enum.IsDefined(r.Equipment) || !Enum.IsDefined(r.Level) || !Enum.IsDefined(r.Measure))
            return "Valeur invalide.";
        if (r.Met is < 1 or > 25) return "MET : entre 1 et 25.";
        if (r.Instructions is { Length: > 3000 }) return "Consignes trop longues.";
        if (BadPhoto(r.ImageUrl, e.ImageUrl)) return "Photo : téléverse-la.";
        var key = TextNormalizer.Normalize(name);
        if (await db.Exercises.AnyAsync(x => x.NormalizedName == key && x.Id != e.Id)) return "Un exercice porte déjà ce nom.";
        e.Name = name;
        e.NormalizedName = key;
        e.Kind = r.Kind;
        e.Muscle = r.Muscle;
        e.Equipment = r.Equipment;
        e.Level = r.Level;
        e.Measure = r.Measure;
        e.Met = r.Met;
        e.Instructions = string.IsNullOrWhiteSpace(r.Instructions) ? null : r.Instructions.Trim();
        e.ImageUrl = string.IsNullOrWhiteSpace(r.ImageUrl) ? null : r.ImageUrl.Trim();
        e.IsActive = r.IsActive;
        return null;
    }

    private static AdminProgram ToAdmin(WorkoutTemplate t) => new(t.Id, t.Plan!.Name, t.Goal, t.Level, t.Place, t.Summary, t.Description, t.Weeks,
        t.AuthorName, t.IsPublished, t.IsFree, t.SortOrder, t.ImageUrl, t.Plan.Items.Count, t.Plan.UpdatedAt);

    private static Task<WorkoutTemplate?> LoadTemplateAsync(AppDbContext db, Guid id) =>
        db.WorkoutTemplates.Include(t => t.Plan).ThenInclude(p => p!.Items).ThenInclude(i => i.Exercise).FirstOrDefaultAsync(t => t.Id == id);

    private static void MapAdminPrograms(RouteGroupBuilder root)
    {
        var g = root.MapGroup("/programs");

        g.MapGet("/", async (AppDbContext db) =>
        {
            var list = await db.WorkoutTemplates.AsNoTracking().Include(t => t.Plan).ThenInclude(p => p!.Items)
                .OrderBy(t => t.SortOrder).ThenBy(t => t.Plan!.Name).ToListAsync();
            return Results.Ok(list.Select(ToAdmin));
        });

        g.MapPost("/", async (CreateProgramRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length > 150) return Results.Problem("Nom invalide.", statusCode: 400);
            if (!Enum.IsDefined(r.Goal) || !Enum.IsDefined(r.Level) || !Enum.IsDefined(r.Place)) return Results.Problem("Valeur invalide.", statusCode: 400);
            var now = clock.GetUtcNow();
            var plan = new WorkoutPlan { ProfileId = null, Name = r.Name.Trim(), CreatedAt = now, UpdatedAt = now };
            var t = new WorkoutTemplate
            {
                Id = plan.Id, Plan = plan, Goal = r.Goal, Level = r.Level, Place = r.Place,
                SortOrder = await db.WorkoutTemplates.CountAsync(), CreatedByUserId = http.User.UserId(),
            };
            db.WorkoutPlans.Add(plan);
            db.WorkoutTemplates.Add(t);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "training-program.create", plan.Name);
            return Results.Created($"/api/admin/training/programs/{t.Id}", ToAdmin(t));
        });

        g.MapGet("/{id:guid}", async (Guid id, AppDbContext db) =>
            await LoadTemplateAsync(db, id) is { } t ? Results.Ok(new AdminProgramDetail(ToAdmin(t), ToPlan(t.Plan!, false, null))) : Results.NotFound());

        g.MapPut("/{id:guid}", async (Guid id, UpdateProgramRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var t = await LoadTemplateAsync(db, id);
            if (t is null) return Results.NotFound();
            var error = Rename(t.Plan!, r.Name, null);
            if (error is not null) return Results.Problem(error, statusCode: 400);
            if (r.Summary is { } s) { if (s.Length > 200) return Results.Problem("Résumé trop long.", statusCode: 400); t.Summary = s.Trim(); }
            if (r.Description is { } d) { if (d.Length > 4000) return Results.Problem("Description trop longue.", statusCode: 400); t.Description = string.IsNullOrWhiteSpace(d) ? null : d; }
            if (r.Goal is { } goal) { if (!Enum.IsDefined(goal)) return Results.Problem("Objectif invalide.", statusCode: 400); t.Goal = goal; }
            if (r.Level is { } level) { if (!Enum.IsDefined(level)) return Results.Problem("Niveau invalide.", statusCode: 400); t.Level = level; }
            if (r.Place is { } place) { if (!Enum.IsDefined(place)) return Results.Problem("Lieu invalide.", statusCode: 400); t.Place = place; }
            if (r.Weeks is { } w) { if (w is < 1 or > 52) return Results.Problem("Durée : entre 1 et 52 semaines.", statusCode: 400); t.Weeks = w; }
            if (r.AuthorName is { } a) { if (string.IsNullOrWhiteSpace(a) || a.Trim().Length > 100) return Results.Problem("Auteur invalide.", statusCode: 400); t.AuthorName = a.Trim(); }
            if (r.ImageUrl is { } img) { if (BadPhoto(img, t.ImageUrl)) return Results.Problem("Photo : téléverse-la.", statusCode: 400); t.ImageUrl = string.IsNullOrWhiteSpace(img) ? null : img.Trim(); }
            if (r.SortOrder is { } o) t.SortOrder = o;
            if (r.IsFree is { } free) t.IsFree = free;
            if (r.IsPublished is { } pub)
            {
                if (pub && t.Plan!.Items.Count == 0) return Results.Problem("Ajoute au moins un exercice avant de publier.", statusCode: 400);
                if (pub && string.IsNullOrWhiteSpace(t.Summary)) return Results.Problem("Ajoute un résumé avant de publier.", statusCode: 400);
                t.IsPublished = pub;
            }
            t.Plan!.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "training-program.edit", t.Plan.Name);
            return Results.Ok(ToAdmin(t));
        });

        g.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var t = await LoadTemplateAsync(db, id);
            if (t is null) return Results.NotFound();
            var name = t.Plan!.Name;
            db.WorkoutPlans.Remove(t.Plan);
            db.WorkoutTemplates.Remove(t);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "training-program.delete", name);
            return Results.NoContent();
        });

        // Only programs: a pro's own plan has no profile either, and is not the team's to change.
        MapItemRoutes(g, async (http, db) => ProPlanEndpoints.RouteId(http) is { } id && await db.WorkoutTemplates.AnyAsync(t => t.Id == id) ? (null, null, null) : null, () => Results.NotFound());
    }
}
