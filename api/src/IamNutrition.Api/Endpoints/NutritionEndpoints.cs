using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

public static class NutritionEndpoints
{
    public sealed record ExerciseDto(string ActivityCode, double MinutesPerDay);

    /// <summary>Calculator input. Metric or imperial: provide either kg/cm or lb/feet/inches.</summary>
    public sealed record CalcRequest(
        int Age, Sex Sex, ActivityLevel ActivityLevel, Goal Goal,
        double? WeightKg, double? HeightCm,
        double? WeightLb, double? HeightFeet, double? HeightInches,
        List<ExerciseDto>? Exercises,
        double? GoalAdjustmentPct = null);

    public sealed record ProfileDto(
        string FirstName, string? LastName, DateOnly BirthDate, Sex Sex,
        double HeightCm, double WeightKg, ActivityLevel ActivityLevel, Goal Goal,
        List<ExerciseDto> Exercises, UnitSystem? UnitSystem = null);

    public static void MapNutrition(this IEndpointRouteBuilder app)
    {
        var meta = app.MapGroup("/api/meta").WithTags("Meta").AllowAnonymous();
        // With weightKg or weightLb: adds kcalPerHour computed by the engine (METs from Dom's Excel).
        meta.MapGet("/exercises", (double? weightKg, double? weightLb, NutritionEngine e) =>
        {
            var kg = weightKg ?? (weightLb is { } lb ? NutritionEngine.LbToKg(lb) : null);
            if (kg is < 25 or > 350) return Results.Problem("Poids hors limites.", statusCode: 400);
            return Results.Ok(e.Settings.Exercises.Select(x => new
            {
                code = x.Key,
                label = x.Value.Label,
                met = x.Value.Met,
                kcalPerHour = kg is { } w ? e.ExerciseKcal(w, [new ExerciseMinutes(x.Key, 60)]) : (double?)null,
            }));
        });
        meta.MapGet("/activity-levels", (NutritionEngine e) => Enum.GetValues<ActivityLevel>().Select(l => new
        {
            code = l,
            factorMale = e.Settings.ActivityFactorsMale[l],
            factorFemale = e.Settings.ActivityFactorsFemale[l],
            label = l switch
            {
                ActivityLevel.Sedentary => "Sédentaire : activités normales de la vie de tous les jours",
                ActivityLevel.LightlyActive => "Peu actif : marche de 3 à 5 km par jour et tâches quotidiennes",
                ActivityLevel.Active => "Actif : plus de 5 km de marche par jour + 60 min d'activité modérée",
                ActivityLevel.VeryActive => "Très actif : 10 km de marche par jour + 60 min d'activité vigoureuse",
                _ => "Extrêmement actif : entraînement intense quotidien ou travail très physique",
            },
        }));

        meta.MapGet("/goal-adjustments", (NutritionEngine e) => Enum.GetValues<Goal>().Select(g => new
        {
            goal = g,
            defaultPct = e.Settings.GoalAdjustmentPct.GetValueOrDefault(g),
            minPct = e.Settings.GoalAdjustmentRange.GetValueOrDefault(g)?.Min ?? 0,
            maxPct = e.Settings.GoalAdjustmentRange.GetValueOrDefault(g)?.Max ?? 0,
        }));

        // Public calculator (onboarding / landing page): nothing is saved.
        app.MapPost("/api/calc", (CalcRequest r, NutritionEngine engine) =>
        {
            var kg = r.WeightKg ?? (r.WeightLb is { } lb ? NutritionEngine.LbToKg(lb) : (double?)null);
            var cm = r.HeightCm ?? (r.HeightFeet is { } ft ? NutritionEngine.FeetInchesToCm(ft, r.HeightInches ?? 0) : (double?)null);
            if (kg is null || cm is null) return Results.Problem("Poids et taille requis.", statusCode: 400);
            return Compute(engine, new NutritionProfile(r.Age, r.Sex, kg.Value, cm.Value, r.ActivityLevel, r.Goal, GoalAdjustmentPct: r.GoalAdjustmentPct), r.Exercises);
        }).WithTags("Nutrition").AllowAnonymous().RequireRateLimiting("public");

        var me = app.MapGroup("/api/profile").WithTags("Profile").RequireAuthorization();

        me.MapGet("/", async (HttpContext http, AppDbContext db) =>
            await LoadOwnAsync(db, http.User.UserId()) is { } p ? Results.Ok(ToDto(p)) : Results.NotFound());

        me.MapPut("/", async (ProfileDto dto, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            if (Validate(dto, engine, clock) is { } err) return Results.Problem(err, statusCode: 400);
            var userId = http.User.UserId();
            var p = await LoadOwnAsync(db, userId);
            var isNew = p is null;
            if (p is null) { p = new Profile { UserId = userId }; db.Profiles.Add(p); }
            var weightChanged = isNew || Math.Abs(p.WeightKg - dto.WeightKg) > 0.001;
            Apply(p, dto);
            // The profile weight is also today's weigh-in (progress chart starts at the first profile).
            if (weightChanged)
            {
                var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
                var w = isNew ? null : await db.WeightLog.FirstOrDefaultAsync(x => x.ProfileId == p.Id && x.Date == today);
                if (w is null) db.WeightLog.Add(new WeightLogEntry { ProfileId = p.Id, Date = today, WeightKg = Math.Round(dto.WeightKg, 2) });
                else w.WeightKg = Math.Round(dto.WeightKg, 2);
            }
            await db.SaveChangesAsync();
            return Results.Ok(ToDto(p));
        });

        me.MapGet("/targets", async (HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var p = await LoadOwnAsync(db, http.User.UserId());
            if (p is null) return Results.NotFound();
            var np = new NutritionProfile(p.AgeOn(DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)), p.Sex, p.WeightKg, p.HeightCm, p.ActivityLevel, p.Goal);
            return Compute(engine, np, p.Exercises.Select(e => new ExerciseDto(e.ActivityCode, e.MinutesPerDay)).ToList());
        });
    }

    /// <summary>Targets of a saved profile (null if the engine refuses it, e.g. under the minimum age).</summary>
    internal static NutritionTargets? TargetsFor(Profile p, NutritionEngine engine, TimeProvider clock)
    {
        try
        {
            var np = new NutritionProfile(p.AgeOn(DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)), p.Sex, p.WeightKg, p.HeightCm, p.ActivityLevel, p.Goal);
            return engine.Compute(np, p.Exercises.Select(e => new ExerciseMinutes(e.ActivityCode, e.MinutesPerDay)));
        }
        catch (ArgumentException)
        {
            return null;
        }
    }

    private static IResult Compute(NutritionEngine engine, NutritionProfile p, List<ExerciseDto>? exercises)
    {
        try
        {
            return Results.Ok(engine.Compute(p, exercises?.Select(e => new ExerciseMinutes(e.ActivityCode, e.MinutesPerDay))));
        }
        catch (ArgumentException ex)
        {
            return Results.Problem(ex.Message, statusCode: 400);
        }
    }

    private static Task<Profile?> LoadOwnAsync(AppDbContext db, Guid userId) =>
        db.Profiles.Include(p => p.Exercises).FirstOrDefaultAsync(p => p.UserId == userId);

    internal static string? Validate(ProfileDto d, NutritionEngine engine, TimeProvider clock)
    {
        if (string.IsNullOrWhiteSpace(d.FirstName)) return "Prénom requis.";
        if (d.FirstName.Trim().Length > 100 || (d.LastName?.Trim().Length ?? 0) > 100) return "Nom trop long.";
        if (!Enum.IsDefined(d.Sex) || !Enum.IsDefined(d.ActivityLevel) || !Enum.IsDefined(d.Goal) || (d.UnitSystem is { } us && !Enum.IsDefined(us)))
            return "Valeur invalide.";
        var exercises = d.Exercises ?? [];
        if (exercises.Count > engine.Settings.Exercises.Count || exercises.Select(e => e.ActivityCode).Distinct().Count() != exercises.Count)
            return "Liste d'exercices invalide.";
        var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        var age = new Profile { BirthDate = d.BirthDate }.AgeOn(today);
        if (age < engine.Settings.MinAge) return $"Le calcul est offert à partir de {engine.Settings.MinAge} ans. Avant cet âge, parle à un professionnel de la santé.";
        if (age > 100) return "Âge hors limites.";
        if (d.WeightKg is < 25 or > 350) return "Poids hors limites.";
        if (d.HeightCm is < 100 or > 250) return "Taille hors limites.";
        foreach (var e in exercises)
        {
            if (!engine.Settings.Exercises.ContainsKey(e.ActivityCode)) return $"Activité inconnue : {e.ActivityCode}";
            if (e.MinutesPerDay is < 0 or > 600) return "Durée d'exercice invalide.";
        }
        return null;
    }

    private static void Apply(Profile p, ProfileDto d)
    {
        p.FirstName = d.FirstName.Trim();
        p.LastName = d.LastName?.Trim();
        p.BirthDate = d.BirthDate;
        p.Sex = d.Sex;
        p.HeightCm = d.HeightCm;
        p.WeightKg = d.WeightKg;
        p.ActivityLevel = d.ActivityLevel;
        p.Goal = d.Goal;
        if (d.UnitSystem is { } u) p.UnitSystem = u;
        p.Exercises.Clear();
        p.Exercises.AddRange((d.Exercises ?? []).Where(e => e.MinutesPerDay > 0)
            .Select(e => new ProfileExercise { ActivityCode = e.ActivityCode, MinutesPerDay = e.MinutesPerDay }));
        p.UpdatedAt = DateTimeOffset.UtcNow;
    }

    private static ProfileDto ToDto(Profile p) => new(p.FirstName, p.LastName, p.BirthDate, p.Sex, p.HeightCm, p.WeightKg,
        p.ActivityLevel, p.Goal, p.Exercises.Select(e => new ExerciseDto(e.ActivityCode, e.MinutesPerDay)).ToList(), p.UnitSystem);
}
