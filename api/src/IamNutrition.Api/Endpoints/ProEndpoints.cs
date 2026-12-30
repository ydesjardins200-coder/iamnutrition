using System.Text.Json;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Email;
using IamNutrition.Core.Nutrition;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Pro portal: the pro's clients (profiles with ProUserId, no account of their own), targets,
/// weigh-ins, notes and questionnaires from Dominic's Excel. Meal plans: see MealPlanEndpoints.
/// A pro only ever sees their own clients. Client data is never logged.
/// </summary>
public static class ProEndpoints
{
    public sealed record ClientRequest(
        string FirstName, string? LastName, string? ContactEmail, DateOnly BirthDate, Sex Sex,
        double HeightCm, double WeightKg, ActivityLevel ActivityLevel, Goal Goal,
        List<NutritionEndpoints.ExerciseDto>? Exercises, UnitSystem? UnitSystem);
    /// <param name="Linked">The client linked their app account (consent given, not revoked).</param>
    /// <param name="LastLoggedOn">Last day with food in the linked member's journal, if they share it.</param>
    public sealed record ClientSummary(Guid Id, string FirstName, string? LastName, int Age, Goal Goal, double WeightKg, DateTimeOffset UpdatedAt, DateTimeOffset? LastReview,
        bool Linked = false, DateOnly? LastLoggedOn = null, bool SharesJournal = false, DateTimeOffset? CreatedAt = null, string? TooHard = null);
    public sealed record ClientDto(
        Guid Id, string FirstName, string? LastName, string? ContactEmail, DateOnly BirthDate, int Age, Sex Sex,
        double HeightCm, double WeightKg, ActivityLevel ActivityLevel, Goal Goal, List<NutritionEndpoints.ExerciseDto> Exercises,
        UnitSystem UnitSystem, NutritionTargets? Targets, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);
    public sealed record NoteRequest(string Text);
    public sealed record NoteDto(Guid Id, string Text, DateTimeOffset CreatedAt);
    public sealed record Question(string Id, string Label, string Type);
    public sealed record QuestionnaireTemplate(QuestionnaireKind Kind, string Title, List<Question> Questions);
    public sealed record QuestionnaireRequest(QuestionnaireKind Kind, Dictionary<string, string> Answers);
    public sealed record QuestionnaireDto(Guid Id, QuestionnaireKind Kind, Dictionary<string, string> Answers, DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt);

    /// <summary>Questions copied from the Excel (sheets "QUESTIONNAIRE" and "QUESTIONNAIRE (2)"), addressed with "tu".</summary>
    public static readonly QuestionnaireTemplate[] Templates =
    [
        new(QuestionnaireKind.Evaluation, "Questionnaire sur les habitudes alimentaires",
        [
            new("meals", "Combien de repas et de collations prends-tu par jour?", "text"),
            new("supplements", "Prends-tu des suppléments alimentaires?", "text"),
            new("allergies", "As-tu des allergies ou des intolérances alimentaires?", "text"),
            new("refused", "Quels aliments refuses-tu de manger?", "text"),
            new("cooking", "Comment prépares-tu habituellement ta nourriture (ex. : friture, bouilli, BBQ)?", "text"),
            new("drink_juice", "Jus de fruits (tasses par jour)", "cups"),
            new("drink_veg_juice", "Jus de légumes (tasses par jour)", "cups"),
            new("drink_water", "Eau (tasses par jour)", "cups"),
            new("drink_coffee", "Café (tasses par jour)", "cups"),
            new("drink_wine", "Vin (tasses par jour)", "cups"),
            new("drink_beer", "Bière (tasses par jour)", "cups"),
            new("drink_mineral", "Eau minéralisée (tasses par jour)", "cups"),
            new("drink_alcohol", "Autres alcools (tasses par jour)", "cups"),
            new("drink_soda", "Boissons gazeuses (tasses par jour)", "cups"),
            new("drink_energy", "Boissons énergisantes (tasses par jour)", "cups"),
            new("thirst", "Attends-tu d'avoir soif pour boire?", "text"),
            new("hunger", "Attends-tu d'avoir faim pour manger?", "text"),
            new("enough", "Penses-tu que ton alimentation (en quantité) répond à tes besoins quotidiens? Pourquoi?", "text"),
            new("quality", "Choisis-tu la qualité dans tes choix d'aliments?", "text"),
            new("appetite", "Fais-tu la différence entre la faim réelle (appétit) et la gourmandise?", "text"),
            new("difficulty", "Quelle est ta plus grande difficulté alimentaire (ex. : dent sucrée, rages alimentaires)?", "text"),
        ]),
        new(QuestionnaireKind.Review, "Révision",
        [
            new("adherence", "As-tu respecté ton plan alimentaire (en pourcentage)?", "percent"),
            new("difficulties", "Quelles difficultés as-tu rencontrées pendant ton plan alimentaire?", "text"),
            new("solutions", "Quelles solutions as-tu appliquées pour contrer ces difficultés?", "text"),
            new("changes", "Qu'est-ce que tu changerais pour ton nouveau plan?", "text"),
            new("hunger", "As-tu eu faim tout en respectant ton plan alimentaire?", "text"),
            new("control", "Penses-tu avoir maintenant un meilleur contrôle de ton alimentation?", "text"),
            new("tools", "Penses-tu avoir tous les outils pour garder une saine alimentation toute ta vie?", "text"),
            new("best_day", "Quelle a été ta meilleure journée?", "text"),
        ]),
    ];

    private const int MaxClients = 500;

    public static void MapPro(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/pro").WithTags("Pro").RequireAuthorization(Policies.Pro);

        g.MapGet("/questionnaires/templates", () => Results.Ok(Templates));

        // ---------- Clients ----------
        g.MapGet("/clients", async (string? q, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var pro = http.User.UserId();
            var query = db.Profiles.AsNoTracking().Where(p => p.ProUserId == pro && p.UserId == null);
            foreach (var w in (q ?? "").Trim().ToLower().Split(' ', StringSplitOptions.RemoveEmptyEntries))
                query = query.Where(p => p.FirstName.ToLower().Contains(w) || (p.LastName != null && p.LastName.ToLower().Contains(w)));
            var list = await query.OrderByDescending(p => p.UpdatedAt).Take(200)
                .Select(p => new { p, LastReview = db.Questionnaires.Where(x => x.ProfileId == p.Id && x.Kind == QuestionnaireKind.Review).Max(x => (DateTimeOffset?)x.CreatedAt) })
                .ToListAsync();
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            // Linked members: their own profile and the last day they logged food.
            var ids = list.Select(x => x.p.Id).ToList();
            var links = await db.ProClientLinks.AsNoTracking().Where(l => ids.Contains(l.ClientProfileId) && l.ProUserId == pro && l.RevokedAt == null)
                .Select(l => new { l.ClientProfileId, l.UserId, SharesJournal = l.JournalConsentAt != null, SharesSessions = l.Training && l.SessionsConsentAt != null }).ToListAsync();
            var hard = await ProFollowUp.HardAsync(db, [.. links.Where(l => l.SharesSessions).Select(l => (l.ClientProfileId, l.UserId))]);
            var users = links.Where(l => l.SharesJournal).Select(l => l.UserId).ToList();
            var members = await db.Profiles.AsNoTracking().Where(p => p.UserId != null && users.Contains(p.UserId.Value)).Select(p => new { p.Id, UserId = p.UserId!.Value }).ToListAsync();
            var memberIds = members.Select(m => m.Id).ToList();
            var lastLog = await db.FoodLog.AsNoTracking().Where(e => memberIds.Contains(e.ProfileId)).GroupBy(e => e.ProfileId)
                .Select(g => new { ProfileId = g.Key, Last = g.Max(e => e.Date) }).ToDictionaryAsync(x => x.ProfileId, x => x.Last);
            DateOnly? Last(Guid clientId)
            {
                var link = links.FirstOrDefault(l => l.ClientProfileId == clientId && l.SharesJournal);
                var member = link is null ? null : members.FirstOrDefault(m => m.UserId == link.UserId);
                return member is not null && lastLog.TryGetValue(member.Id, out var d) ? d : null;
            }
            return Results.Ok(list.Select(x => new ClientSummary(x.p.Id, x.p.FirstName, x.p.LastName, x.p.AgeOn(today), x.p.Goal, x.p.WeightKg, x.p.UpdatedAt, x.LastReview,
                links.Any(l => l.ClientProfileId == x.p.Id), Last(x.p.Id), links.Any(l => l.ClientProfileId == x.p.Id && l.SharesJournal), x.p.CreatedAt, hard.GetValueOrDefault(x.p.Id))));
        });

        g.MapPost("/clients", async (ClientRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            if (Validate(r, engine, clock) is { } err) return Results.Problem(err, statusCode: 400);
            var pro = http.User.UserId();
            if (await db.Profiles.CountAsync(p => p.ProUserId == pro) >= MaxClients) return Results.Problem($"Maximum de {MaxClients} clients.", statusCode: 400);
            var p = new Profile { ProUserId = pro, CreatedAt = clock.GetUtcNow() };
            Apply(p, r, clock);
            db.Profiles.Add(p);
            db.WeightLog.Add(new WeightLogEntry { ProfileId = p.Id, Date = RecapEndpoints.TodayInQuebec(clock), WeightKg = Math.Round(r.WeightKg, 2) });
            await db.SaveChangesAsync();
            return Results.Created($"/api/pro/clients/{p.Id}", ToDto(p, engine, clock));
        });

        g.MapGet("/clients/{clientId:guid}", async (HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
            await ClientAsync(db, http) is { } p ? Results.Ok(ToDto(p, engine, clock)) : Results.NotFound());

        g.MapPut("/clients/{clientId:guid}", async (ClientRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            if (Validate(r, engine, clock) is { } err) return Results.Problem(err, statusCode: 400);
            var p = await ClientAsync(db, http, tracking: true);
            if (p is null) return Results.NotFound();
            var weightChanged = Math.Abs(p.WeightKg - r.WeightKg) > 0.001;
            Apply(p, r, clock);
            if (weightChanged) await UpsertWeightAsync(db, p.Id, RecapEndpoints.TodayInQuebec(clock), r.WeightKg);
            await db.SaveChangesAsync();
            return Results.Ok(ToDto(p, engine, clock));
        });

        g.MapDelete("/clients/{clientId:guid}", async (HttpContext http, AppDbContext db) =>
        {
            var pro = http.User.UserId();
            var id = ClientId(http);
            var n = await db.Profiles.Where(p => p.Id == id && p.ProUserId == pro && p.UserId == null).ExecuteDeleteAsync();
            return n == 0 ? Results.NotFound() : Results.NoContent();
        });

        // ---------- Weigh-ins ----------
        g.MapGet("/clients/{clientId:guid}/weights", async (HttpContext http, AppDbContext db) =>
        {
            var p = await ClientAsync(db, http);
            if (p is null) return Results.NotFound();
            return Results.Ok(await db.WeightLog.AsNoTracking().Where(x => x.ProfileId == p.Id).OrderBy(x => x.Date)
                .Select(x => new TrackingEndpoints.WeightPoint(x.Date, x.WeightKg)).ToListAsync());
        });

        g.MapPut("/clients/{clientId:guid}/weights/{date}", async (DateOnly date, TrackingEndpoints.WeightRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await ClientAsync(db, http, tracking: true);
            if (p is null) return Results.NotFound();
            if (date < new DateOnly(2000, 1, 1) || date > DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime).AddDays(1)) return Results.Problem("Date invalide.", statusCode: 400);
            if (r.WeightKg is < 25 or > 350) return Results.Problem("Poids hors limites.", statusCode: 400);
            await UpsertWeightAsync(db, p.Id, date, r.WeightKg);
            var latest = await db.WeightLog.Where(x => x.ProfileId == p.Id).MaxAsync(x => (DateOnly?)x.Date);
            if (latest is null || date >= latest) { p.WeightKg = Math.Round(r.WeightKg, 2); p.UpdatedAt = clock.GetUtcNow(); }
            await db.SaveChangesAsync();
            return Results.Ok(new TrackingEndpoints.WeightPoint(date, Math.Round(r.WeightKg, 2)));
        });

        g.MapDelete("/clients/{clientId:guid}/weights/{date}", async (DateOnly date, HttpContext http, AppDbContext db) =>
        {
            var p = await ClientAsync(db, http);
            if (p is null) return Results.NotFound();
            var n = await db.WeightLog.Where(x => x.ProfileId == p.Id && x.Date == date).ExecuteDeleteAsync();
            return n == 0 ? Results.NotFound() : Results.NoContent();
        });

        // ---------- Notes ----------
        g.MapGet("/clients/{clientId:guid}/notes", async (HttpContext http, AppDbContext db) =>
        {
            var p = await ClientAsync(db, http);
            if (p is null) return Results.NotFound();
            return Results.Ok(await db.ProNotes.AsNoTracking().Where(x => x.ProfileId == p.Id).OrderByDescending(x => x.CreatedAt)
                .Select(x => new NoteDto(x.Id, x.Text, x.CreatedAt)).ToListAsync());
        });

        g.MapPost("/clients/{clientId:guid}/notes", async (NoteRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await ClientAsync(db, http);
            if (p is null) return Results.NotFound();
            var text = (r.Text ?? "").Trim();
            if (text.Length is 0 or > 4000) return Results.Problem("Note vide ou trop longue.", statusCode: 400);
            var n = new ProNote { ProfileId = p.Id, Text = text, CreatedAt = clock.GetUtcNow() };
            db.ProNotes.Add(n);
            await Touch(db, p.Id, clock);
            await db.SaveChangesAsync();
            return Results.Ok(new NoteDto(n.Id, n.Text, n.CreatedAt));
        });

        g.MapDelete("/clients/{clientId:guid}/notes/{noteId:guid}", async (Guid noteId, HttpContext http, AppDbContext db) =>
        {
            var p = await ClientAsync(db, http);
            if (p is null) return Results.NotFound();
            var n = await db.ProNotes.Where(x => x.Id == noteId && x.ProfileId == p.Id).ExecuteDeleteAsync();
            return n == 0 ? Results.NotFound() : Results.NoContent();
        });

        // ---------- Questionnaires ----------
        g.MapGet("/clients/{clientId:guid}/questionnaires", async (HttpContext http, AppDbContext db) =>
        {
            var p = await ClientAsync(db, http);
            if (p is null) return Results.NotFound();
            var list = await db.Questionnaires.AsNoTracking().Where(x => x.ProfileId == p.Id).OrderByDescending(x => x.CreatedAt).ToListAsync();
            return Results.Ok(list.Select(ToDto));
        });

        g.MapPost("/clients/{clientId:guid}/questionnaires", async (QuestionnaireRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await ClientAsync(db, http);
            if (p is null) return Results.NotFound();
            if (CleanAnswers(r.Kind, r.Answers) is not { } answers) return Results.Problem("Réponses invalides.", statusCode: 400);
            var q = new QuestionnaireResponse { ProfileId = p.Id, Kind = r.Kind, AnswersJson = JsonSerializer.Serialize(answers), CreatedAt = clock.GetUtcNow(), UpdatedAt = clock.GetUtcNow() };
            db.Questionnaires.Add(q);
            await Touch(db, p.Id, clock);
            await db.SaveChangesAsync();
            return Results.Ok(ToDto(q));
        });

        g.MapPut("/clients/{clientId:guid}/questionnaires/{qid:guid}", async (Guid qid, QuestionnaireRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await ClientAsync(db, http);
            if (p is null) return Results.NotFound();
            var q = await db.Questionnaires.FirstOrDefaultAsync(x => x.Id == qid && x.ProfileId == p.Id);
            if (q is null) return Results.NotFound();
            if (CleanAnswers(q.Kind, r.Answers) is not { } answers) return Results.Problem("Réponses invalides.", statusCode: 400);
            q.AnswersJson = JsonSerializer.Serialize(answers);
            q.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToDto(q));
        });

        g.MapDelete("/clients/{clientId:guid}/questionnaires/{qid:guid}", async (Guid qid, HttpContext http, AppDbContext db) =>
        {
            var p = await ClientAsync(db, http);
            if (p is null) return Results.NotFound();
            var n = await db.Questionnaires.Where(x => x.Id == qid && x.ProfileId == p.Id).ExecuteDeleteAsync();
            return n == 0 ? Results.NotFound() : Results.NoContent();
        });

        // ---------- Admin: grant the pro role from an access request ----------
        app.MapPost("/api/admin/pro-access-requests/{id:guid}/grant", async (Guid id, AppDbContext db, UserManager<AppUser> users, IEmailService mailer, IConfiguration config, TimeProvider clock) =>
        {
            var req = await db.ProAccessRequests.FirstOrDefaultAsync(x => x.Id == id);
            if (req is null) return Results.NotFound();
            var user = await users.FindByEmailAsync(req.Email);
            if (user is null) return Results.Problem("Aucun compte avec ce courriel. Invite la personne à créer un compte, puis réessaie.", statusCode: 409);
            if (!user.EmailConfirmed) return Results.Problem("Le courriel de ce compte n'est pas encore confirmé. La personne doit cliquer le lien reçu à l'inscription (ou le renvoyer depuis Compte).", statusCode: 409);
            if (!await users.IsInRoleAsync(user, Roles.Pro)) await users.AddToRoleAsync(user, Roles.Pro);
            user.ProDisplayName = req.Name;
            var first = req.GrantedAt is null;
            // The dietitians' code of ethics (article 60) forbids commissions: off to begin with, the team can change it (Admin › Ristournes).
            if (first && req.PracticeType == "nutritionniste") user.NoCommission = true;
            await users.UpdateAsync(user);
            req.GrantedAt ??= clock.GetUtcNow();
            await db.SaveChangesAsync();
            if (first) await mailer.SendAsync(EmailTemplates.ProAccessGranted(req.Email, req.Name, IdentityEmailSender.WebUrl(config)));
            return Results.NoContent();
        }).WithTags("Admin").RequireAuthorization(Policies.Admin);
    }

    // ---------- Helpers ----------

    private static Guid ClientId(HttpContext http) => Guid.TryParse(http.Request.RouteValues["clientId"]?.ToString(), out var id) ? id : Guid.Empty;

    /// <summary>The client from the route ({clientId}), only if it belongs to the signed-in pro.</summary>
    internal static Task<Profile?> ClientAsync(AppDbContext db, HttpContext http, bool tracking = false)
    {
        var pro = http.User.UserId();
        var id = ClientId(http);
        var q = db.Profiles.Include(p => p.Exercises).Where(p => p.Id == id && p.ProUserId == pro && p.UserId == null);
        return (tracking ? q : q.AsNoTracking()).FirstOrDefaultAsync();
    }

    private static async Task Touch(AppDbContext db, Guid profileId, TimeProvider clock) =>
        await db.Profiles.Where(p => p.Id == profileId).ExecuteUpdateAsync(s => s.SetProperty(p => p.UpdatedAt, clock.GetUtcNow()));

    private static async Task UpsertWeightAsync(AppDbContext db, Guid profileId, DateOnly date, double kg)
    {
        var e = await db.WeightLog.FirstOrDefaultAsync(x => x.ProfileId == profileId && x.Date == date);
        if (e is null) db.WeightLog.Add(new WeightLogEntry { ProfileId = profileId, Date = date, WeightKg = Math.Round(kg, 2) });
        else e.WeightKg = Math.Round(kg, 2);
    }

    private static string? Validate(ClientRequest r, NutritionEngine engine, TimeProvider clock)
    {
        var asProfile = new NutritionEndpoints.ProfileDto(r.FirstName, r.LastName, r.BirthDate, r.Sex, r.HeightCm, r.WeightKg, r.ActivityLevel, r.Goal, r.Exercises ?? []);
        if (NutritionEndpoints.Validate(asProfile, engine, clock) is { } err) return err;
        if (r.FirstName.Trim().Length > 100 || (r.LastName?.Trim().Length ?? 0) > 100) return "Nom trop long.";
        if (!string.IsNullOrWhiteSpace(r.ContactEmail) && (r.ContactEmail.Length > 256 || !r.ContactEmail.Contains('@'))) return "Courriel invalide.";
        return null;
    }

    private static void Apply(Profile p, ClientRequest r, TimeProvider clock)
    {
        p.FirstName = r.FirstName.Trim();
        p.LastName = string.IsNullOrWhiteSpace(r.LastName) ? null : r.LastName.Trim();
        p.ContactEmail = string.IsNullOrWhiteSpace(r.ContactEmail) ? null : r.ContactEmail.Trim().ToLowerInvariant();
        p.BirthDate = r.BirthDate;
        p.Sex = r.Sex;
        p.HeightCm = r.HeightCm;
        p.WeightKg = Math.Round(r.WeightKg, 2);
        p.ActivityLevel = r.ActivityLevel;
        p.Goal = r.Goal;
        if (r.UnitSystem is { } u) p.UnitSystem = u;
        p.Exercises.Clear();
        p.Exercises.AddRange((r.Exercises ?? []).Where(e => e.MinutesPerDay > 0)
            .Select(e => new ProfileExercise { ActivityCode = e.ActivityCode, MinutesPerDay = e.MinutesPerDay }));
        p.UpdatedAt = clock.GetUtcNow();
    }

    private static ClientDto ToDto(Profile p, NutritionEngine engine, TimeProvider clock) => new(
        p.Id, p.FirstName, p.LastName, p.ContactEmail, p.BirthDate, p.AgeOn(DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)), p.Sex,
        p.HeightCm, p.WeightKg, p.ActivityLevel, p.Goal, p.Exercises.Select(e => new NutritionEndpoints.ExerciseDto(e.ActivityCode, e.MinutesPerDay)).ToList(),
        p.UnitSystem, NutritionEndpoints.TargetsFor(p, engine, clock), p.CreatedAt, p.UpdatedAt);

    /// <summary>Keeps known question ids only, trims, max 2,000 characters per answer. Null if the kind is unknown.</summary>
    private static Dictionary<string, string>? CleanAnswers(QuestionnaireKind kind, Dictionary<string, string>? answers)
    {
        var t = Templates.FirstOrDefault(x => x.Kind == kind);
        if (t is null || answers is null) return null;
        var ids = t.Questions.Select(q => q.Id).ToHashSet();
        var clean = new Dictionary<string, string>();
        foreach (var (k, v) in answers)
        {
            if (!ids.Contains(k) || string.IsNullOrWhiteSpace(v)) continue;
            var val = v.Trim();
            if (val.Length > 2000) return null;
            clean[k] = val;
        }
        return clean;
    }

    private static QuestionnaireDto ToDto(QuestionnaireResponse q) =>
        new(q.Id, q.Kind, JsonSerializer.Deserialize<Dictionary<string, string>>(q.AnswersJson) ?? new(), q.CreatedAt, q.UpdatedAt);
}
