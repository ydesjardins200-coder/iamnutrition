using System.Net.Mail;
using System.Security.Cryptography;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Tester accounts (Admin › Membres): the admin creates them in one go, each with its own data, Premium offered until
/// a date and a temporary password shown once (only its hash is kept). They carry a "Testeur" label, stay out of the
/// dashboard counts, and can be deleted together when the tests are over.
/// An existing member can also be marked as a tester (label and counts only: the admin never gets a member's password).
/// </summary>
public static class AdminTesterEndpoints
{
    public const int MaxPerRequest = 25;
    /// <summary>Addresses made up for testers without an email. ".test" is reserved: nothing can ever be sent there.</summary>
    public const string MadeUpDomain = "iam.test";

    public sealed record CreateRequest(List<string>? Emails, int? Count, DateOnly Until);
    /// <summary>Status: created · exists · invalid. Password only when created, and only in this answer.</summary>
    public sealed record Created(string Email, string? Password, string Status);
    public sealed record MarkRequest(bool IsTester);
    public sealed record DeleteResult(int Deleted, int Kept);

    public static void MapAdminTesters(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/admin").WithTags("Admin").RequireAuthorization(Policies.Admin);

        // Emails (one account each) or a number (made-up addresses). Never both.
        g.MapPost("/testers", async (CreateRequest r, HttpContext http, AppDbContext db, UserManager<AppUser> users, TimeProvider clock) =>
        {
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            if (r.Until <= today || r.Until > today.AddYears(2)) return Results.Problem("Choisis une date de fin dans les 2 prochaines années.", statusCode: 400);
            var emails = (r.Emails ?? []).Select(e => (e ?? "").Trim()).Where(e => e.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            var count = r.Count ?? 0;
            if ((emails.Count > 0) == (count > 0)) return Results.Problem("Donne des courriels, ou un nombre de comptes.", statusCode: 400);
            if (emails.Count > MaxPerRequest || count is < 0 or > MaxPerRequest) return Results.Problem($"Au plus {MaxPerRequest} comptes à la fois.", statusCode: 400);

            var until = new DateTimeOffset(r.Until.ToDateTime(new TimeOnly(23, 59)), TimeSpan.Zero);
            var result = new List<Created>();
            for (var i = 0; i < count; i++)
            {
                string email;
                do email = $"testeur-{Random(4)}@{MadeUpDomain}"; while (await users.FindByEmailAsync(email) is not null);
                emails.Add(email);
            }
            foreach (var email in emails)
            {
                if (email.Length > 254 || !MailAddress.TryCreate(email, out var parsed) || parsed.Address != email) { result.Add(new Created(email, null, "invalid")); continue; }
                if (await users.FindByEmailAsync(email) is not null) { result.Add(new Created(email, null, "exists")); continue; }
                var password = $"{RandomNumberGenerator.GetString(Letters, 4)}-{RandomNumberGenerator.GetString(Letters, 4)}-{RandomNumberGenerator.GetInt32(1000, 10000)}";
                // A made-up address has nothing to confirm; a real one stays unconfirmed like any new account.
                var user = new AppUser { UserName = email, Email = email, EmailConfirmed = email.EndsWith("@" + MadeUpDomain), IsTester = true, OfferedPremiumUntil = until, OfferedPremiumNote = "Compte testeur" };
                var res = await users.CreateAsync(user, password);
                if (!res.Succeeded) { result.Add(new Created(email, null, "invalid")); continue; }
                result.Add(new Created(email, password, "created"));
                await AdminEndpoints.AuditAsync(db, http, "tester.create", email, $"Premium jusqu'au {r.Until:yyyy-MM-dd}");
            }
            return Results.Ok(result);
        });

        // Label only: counts and the "Testeurs" filter. Nothing else changes for the member.
        g.MapPut("/members/{id:guid}/tester", async (Guid id, MarkRequest r, HttpContext http, AppDbContext db) =>
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id);
            if (user is null) return Results.NotFound();
            if (user.IsTester == r.IsTester) return Results.NoContent();
            user.IsTester = r.IsTester;
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, r.IsTester ? "tester.mark" : "tester.unmark", user.Email ?? "");
            return Results.NoContent();
        });

        // End of the tests: every tester account goes, with its data. Kept: accounts with a team role (admin, pro, contenu),
        // yourself, and anyone with a running Stripe subscription (mark them "not a tester" or handle them one by one).
        g.MapDelete("/testers", async (HttpContext http, AppDbContext db, UserManager<AppUser> users, TimeProvider clock, Billing.IBillingGateway billing, CancellationToken ct) =>
        {
            var now = clock.GetUtcNow();
            var me = http.User.UserId();
            var list = await db.Users.Where(u => u.IsTester).ToListAsync();
            int deleted = 0, kept = 0;
            foreach (var u in list)
            {
                await using var turn = await Billing.MemberLock.TakeAsync(db, u.Id, ct);
                var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == u.Id);
                if (turn is null || u.Id == me || await db.UserRoles.AnyAsync(x => x.UserId == u.Id) || (sub is not null && sub.IsPremium(now))
                    || await AccountEndpoints.ReleaseAsync(db, billing, u.Id, now, ct) != AccountEndpoints.Release.Free || !await AccountEndpoints.DeleteUserAsync(db, users, u)) kept++;
                else deleted++;
            }
            if (deleted > 0) await AdminEndpoints.AuditAsync(db, http, "tester.delete-all", $"{deleted} compte{(deleted > 1 ? "s" : "")} testeur{(deleted > 1 ? "s" : "")}", kept > 0 ? $"{kept} gardé{(kept > 1 ? "s" : "")}" : null);
            return Results.Ok(new DeleteResult(deleted, kept));
        });
    }

    /// <summary>Letters and digits that are not mistaken for one another when typed on a phone (no 0/o, 1/l/i).</summary>
    private const string Alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
    private const string Letters = "abcdefghjkmnpqrstuvwxyz";
    private static string Random(int n) => RandomNumberGenerator.GetString(Alphabet, n);
}
