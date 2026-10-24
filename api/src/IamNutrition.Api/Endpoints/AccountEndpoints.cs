using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

public static class AccountEndpoints
{
    public sealed record MeDto(Guid Id, string? Email, string[] Roles, bool Premium, bool HasProfile);
    public sealed record RoleRequest(string Role);
    public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);
    public sealed record DeleteAccountRequest(string Password);

    public static void MapAccount(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/me", async (HttpContext http, UserManager<AppUser> users, AppDbContext db, TimeProvider clock) =>
        {
            var user = await users.GetUserAsync(http.User);
            if (user is null) return Results.Unauthorized();
            var roles = (await users.GetRolesAsync(user)).ToArray();
            var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == user.Id);
            var premium = roles.Contains(Roles.Admin) || roles.Contains(Roles.Pro) || sub?.IsPremium(clock.GetUtcNow()) == true;
            var hasProfile = await db.Profiles.AnyAsync(p => p.UserId == user.Id);
            return Results.Ok(new MeDto(user.Id, user.Email, roles, premium, hasProfile));
        }).WithTags("Account").RequireAuthorization();

        // Cookie logout (MapIdentityApi does not provide one).
        app.MapPost("/api/auth/logout", async (SignInManager<AppUser> signIn) =>
        {
            await signIn.SignOutAsync();
            return Results.NoContent();
        }).WithTags("Auth").RequireAuthorization();

        // ---------- Account (Law 25: access, portability, deletion) ----------
        var account = app.MapGroup("/api/account").WithTags("Account").RequireAuthorization();

        account.MapPost("/password", async (ChangePasswordRequest r, HttpContext http, UserManager<AppUser> users, SignInManager<AppUser> signIn) =>
        {
            var user = await users.GetUserAsync(http.User);
            if (user is null) return Results.Unauthorized();
            var res = await users.ChangePasswordAsync(user, r.CurrentPassword ?? "", r.NewPassword ?? "");
            if (!res.Succeeded)
            {
                var wrong = res.Errors.Any(e => e.Code == "PasswordMismatch");
                return Results.ValidationProblem(wrong
                    ? new Dictionary<string, string[]> { ["currentPassword"] = ["Mot de passe actuel incorrect."] }
                    : new Dictionary<string, string[]> { ["newPassword"] = ["Au moins 8 caractères, avec un chiffre et une lettre minuscule."] });
            }
            await signIn.RefreshSignInAsync(user);
            return Results.NoContent();
        });

        // Copy of all the user's data, as JSON (portability).
        account.MapGet("/export", async (HttpContext http, UserManager<AppUser> users, AppDbContext db) =>
        {
            var user = await users.GetUserAsync(http.User);
            if (user is null) return Results.Unauthorized();
            var profile = await db.Profiles.AsNoTracking().Include(p => p.Exercises).FirstOrDefaultAsync(p => p.UserId == user.Id);
            var pid = profile?.Id ?? Guid.Empty;
            var data = new
            {
                exportedAt = DateTimeOffset.UtcNow,
                account = new { user.Email, user.CreatedAt },
                profile = profile is null ? null : new
                {
                    profile.FirstName, profile.LastName, profile.BirthDate, sex = profile.Sex.ToString(), profile.HeightCm, profile.WeightKg,
                    activityLevel = profile.ActivityLevel.ToString(), goal = profile.Goal.ToString(), unitSystem = profile.UnitSystem.ToString(),
                    exercises = profile.Exercises.Select(e => new { e.ActivityCode, e.MinutesPerDay }),
                },
                journal = await db.FoodLog.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.Date).ThenBy(x => x.CreatedAt)
                    .Select(x => new { x.Date, meal = x.Meal.ToString(), food = x.Food!.Name, x.Quantity, unit = x.Food.Unit.ToString() }).ToListAsync(),
                weights = await db.WeightLog.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.Date)
                    .Select(x => new { x.Date, x.WeightKg }).ToListAsync(),
                habits = await db.HabitLogs.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.Date)
                    .Select(x => new { x.Date, x.WaterCups, x.HabitsMask }).ToListAsync(),
                subscription = await db.Subscriptions.AsNoTracking().Where(s => s.UserId == user.Id)
                    .Select(s => new { s.Status, s.CurrentPeriodEnd, s.CancelAtPeriodEnd }).FirstOrDefaultAsync(),
            };
            http.Response.Headers.ContentDisposition = "attachment; filename=\"iam-nutrition-mes-donnees.json\"";
            return Results.Json(data);
        });

        // Permanent deletion. Password required; an active subscription must be cancelled first (Stripe portal).
        account.MapDelete("/", async ([Microsoft.AspNetCore.Mvc.FromBody] DeleteAccountRequest r, HttpContext http, UserManager<AppUser> users, SignInManager<AppUser> signIn, AppDbContext db, TimeProvider clock) =>
        {
            var user = await users.GetUserAsync(http.User);
            if (user is null) return Results.Unauthorized();
            if (!await users.CheckPasswordAsync(user, r.Password ?? ""))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["password"] = ["Mot de passe incorrect."] });
            var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == user.Id);
            if (sub is not null && sub.IsPremium(clock.GetUtcNow()) && !sub.CancelAtPeriodEnd)
                return Results.Problem("Annule d'abord ton abonnement (page Abonnement), puis supprime ton compte.", statusCode: 409);
            // Clients created by a pro (no account of their own) go with the pro's account.
            await db.Profiles.Where(p => p.ProUserId == user.Id).ExecuteDeleteAsync();
            if (user.Email is { } email)
                await db.ProAccessRequests.Where(x => x.Email == email.ToLower()).ExecuteDeleteAsync();
            await signIn.SignOutAsync();
            var res = await users.DeleteAsync(user);
            return res.Succeeded ? Results.NoContent() : Results.Problem("La suppression n'a pas fonctionné. Réessaie plus tard.", statusCode: 500);
        });

        var admin = app.MapGroup("/api/admin").WithTags("Admin").RequireAuthorization(Policies.Admin);

        admin.MapPost("/users/{email}/roles", async (string email, RoleRequest req, UserManager<AppUser> users) =>
        {
            if (!Roles.All.Contains(req.Role)) return Results.Problem("Rôle inconnu.", statusCode: 400);
            var user = await users.FindByEmailAsync(email);
            if (user is null) return Results.NotFound();
            if (!await users.IsInRoleAsync(user, req.Role)) await users.AddToRoleAsync(user, req.Role);
            return Results.NoContent();
        });

        admin.MapDelete("/users/{email}/roles/{role}", async (string email, string role, UserManager<AppUser> users) =>
        {
            var user = await users.FindByEmailAsync(email);
            if (user is null) return Results.NotFound();
            await users.RemoveFromRoleAsync(user, role);
            return Results.NoContent();
        });
    }
}
