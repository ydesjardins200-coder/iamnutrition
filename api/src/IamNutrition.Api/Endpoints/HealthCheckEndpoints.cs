using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Health check ("Bilan de santé"): short yes/no questions, answered at sign-up and updatable in "Moi".
/// A "yes" never builds a plan for a disease (reserved to dietitians and doctors in Quebec): it shows a caution,
/// asks to talk to a doctor, and keeps suggestions prudent. Answers are health data (Law 25): saved only with
/// consent, dated, exported with the account, never logged.
/// Exercise questions follow the topics of the PAR-Q+ / Q-AAP+ (official version and wording to validate with Dom);
/// nutrition questions to validate with Dom.
/// </summary>
public static class HealthCheckEndpoints
{
    public enum HealthArea { Exercise, Nutrition }
    public sealed record Question(string Code, HealthArea Area, string Text);
    public sealed record HealthCheckDto(List<Question> Questions, Dictionary<string, bool>? Answers, DateTimeOffset? CheckedAt,
        bool ExerciseCaution, bool NutritionCaution, DateTimeOffset? DisclaimerAcceptedAt);
    public sealed record SaveRequest(Dictionary<string, bool>? Answers, bool Consent);

    public static readonly Question[] Questions =
    [
        new("heart", HealthArea.Exercise, "Un médecin t'a-t-il déjà dit que tu as un problème cardiaque ou de haute pression?"),
        new("chest", HealthArea.Exercise, "Ressens-tu une douleur à la poitrine au repos, au quotidien ou pendant une activité physique?"),
        new("dizzy", HealthArea.Exercise, "Dans les 12 derniers mois, as-tu perdu l'équilibre à cause d'étourdissements ou perdu connaissance?"),
        new("chronic", HealthArea.Exercise, "As-tu une autre maladie chronique diagnostiquée (autre qu'un problème cardiaque ou de haute pression)?"),
        new("meds", HealthArea.Exercise, "Prends-tu des médicaments pour une maladie chronique?"),
        new("joints", HealthArea.Exercise, "As-tu un problème aux os, aux articulations ou aux muscles qui pourrait empirer avec l'activité physique?"),
        new("supervised", HealthArea.Exercise, "Un médecin t'a-t-il dit de faire de l'activité physique seulement sous supervision médicale?"),
        new("diabetes", HealthArea.Nutrition, "As-tu le diabète (type 1 ou 2)?"),
        new("organs", HealthArea.Nutrition, "As-tu une maladie des reins, du foie ou de la thyroïde?"),
        new("allergy", HealthArea.Nutrition, "As-tu une allergie ou une intolérance alimentaire?"),
        new("bariatric", HealthArea.Nutrition, "As-tu eu une chirurgie bariatrique (chirurgie de l'obésité)?"),
    ];

    private static bool Caution(Dictionary<string, bool>? answers, HealthArea area) =>
        answers is not null && Questions.Any(q => q.Area == area && answers.GetValueOrDefault(q.Code));

    private static HealthCheckDto ToDto(Profile p) => new(Questions.ToList(), p.HealthAnswers, p.HealthCheckedAt,
        Caution(p.HealthAnswers, HealthArea.Exercise), Caution(p.HealthAnswers, HealthArea.Nutrition), p.DisclaimerAcceptedAt);

    public static void MapHealthCheck(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/health-check").WithTags("Health check").RequireAuthorization();

        // The questions alone (sign-up asks them before the profile exists).
        g.MapGet("/questions", () => Results.Ok(Questions));

        g.MapGet("/", async (HttpContext http, AppDbContext db) =>
            await TrackingEndpoints.ProfileAsync(db, http) is { } p ? Results.Ok(ToDto(p)) : Results.Problem("Complète ton profil d'abord.", statusCode: 409));

        g.MapPut("/", async (SaveRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (!r.Consent) return Results.Problem("Ton consentement est nécessaire pour enregistrer ton bilan de santé.", statusCode: 400);
            var answers = r.Answers ?? [];
            var known = Questions.Select(q => q.Code).ToHashSet();
            if (answers.Keys.Any(k => !known.Contains(k)) || Questions.Any(q => !answers.ContainsKey(q.Code)))
                return Results.Problem("Réponds à toutes les questions par oui ou non.", statusCode: 400);
            p.HealthAnswers = new Dictionary<string, bool>(answers);
            p.HealthCheckedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToDto(p));
        });

        // Withdraws the consent: the answers are erased.
        g.MapDelete("/", async (HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            p.HealthAnswers = null;
            p.HealthCheckedAt = null;
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        // Dom's legal notice, accepted at sign-up (dated once; accepting again keeps the first date).
        app.MapPost("/api/account/disclaimer", async (HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            p.DisclaimerAcceptedAt ??= clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(new { p.DisclaimerAcceptedAt });
        }).WithTags("Account").RequireAuthorization();
    }
}
