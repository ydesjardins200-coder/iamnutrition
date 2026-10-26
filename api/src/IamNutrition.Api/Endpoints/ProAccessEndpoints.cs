using System.Net.Mail;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Email;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Pro portal access requests. Public, rate-limited ("forms"), honeypot field.
/// The response is identical whether the email is new or already registered (no enumeration).
/// No personal data in logs.
/// </summary>
public static class ProAccessEndpoints
{
    public static readonly string[] PracticeTypes = ["nutritionniste", "kinesiologue", "entraineur", "naturopathe", "autre"];

    public sealed record ProAccessRequestDto(string? Name, string? Email, string? PracticeType, bool Consent, string? Website);
    public sealed record ProAccessItem(Guid Id, string Name, string Email, string PracticeType, DateTimeOffset CreatedAt, DateTimeOffset? GrantedAt, bool HasAccount, bool EmailConfirmed);

    public static void MapProAccess(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/pro/access-requests", async (ProAccessRequestDto req, AppDbContext db, TimeProvider clock, ILoggerFactory lf, IEmailService mailer, IConfiguration config) =>
        {
            // Honeypot: a bot filled the hidden field. Respond as if everything went fine.
            if (!string.IsNullOrWhiteSpace(req.Website)) return Results.Accepted();

            var errors = new Dictionary<string, string[]>();
            var name = (req.Name ?? "").Trim();
            var email = (req.Email ?? "").Trim().ToLowerInvariant();
            var type = (req.PracticeType ?? "").Trim().ToLowerInvariant();
            if (name.Length is < 2 or > 100) errors["name"] = ["Indique ton nom."];
            if (email.Length > 256 || !IsEmail(email)) errors["email"] = ["Indique un courriel valide."];
            if (!PracticeTypes.Contains(type)) errors["practiceType"] = ["Choisis ton type de pratique."];
            if (!req.Consent) errors["consent"] = ["Ton consentement est requis pour qu'on te contacte."];
            if (errors.Count > 0) return Results.ValidationProblem(errors);

            var now = clock.GetUtcNow();
            var existing = await db.ProAccessRequests.FirstOrDefaultAsync(x => x.Email == email);
            // An existing request is never changed from this public form (anyone can type any email).
            if (existing is null)
            {
                db.ProAccessRequests.Add(new ProAccessRequest { Name = name, Email = email, PracticeType = type, ConsentAt = now, CreatedAt = now, UpdatedAt = now });
                await db.SaveChangesAsync();
            }
            lf.CreateLogger("ProAccess").LogInformation("Demande d'accès pro reçue");
            if (existing is null) await mailer.SendAsync(EmailTemplates.ProAccessReceived(email, name, IdentityEmailSender.WebUrl(config)));
            return Results.Accepted();
        }).WithTags("Pro").AllowAnonymous().RequireRateLimiting("forms");

        app.MapGet("/api/admin/pro-access-requests", async (AppDbContext db) =>
            Results.Ok(await db.ProAccessRequests.AsNoTracking().OrderByDescending(x => x.CreatedAt)
                .Select(x => new ProAccessItem(x.Id, x.Name, x.Email, x.PracticeType, x.CreatedAt, x.GrantedAt,
                    db.Users.Any(u => u.NormalizedEmail == x.Email.ToUpper()),
                    db.Users.Any(u => u.NormalizedEmail == x.Email.ToUpper() && u.EmailConfirmed))).ToListAsync()))
            .WithTags("Admin").RequireAuthorization(Policies.Admin);
    }

    private static bool IsEmail(string s)
    {
        if (s.Length < 5 || s.Contains(' ') || !s.Contains('@')) return false;
        try { return new MailAddress(s).Address == s && s[(s.IndexOf('@') + 1)..].Contains('.'); }
        catch (FormatException) { return false; }
    }
}
