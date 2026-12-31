using IamNutrition.Api.Auth;
using System.Text;
using IamNutrition.Api.Data;
using IamNutrition.Api.Email;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

public static class AccountEndpoints
{
    public sealed record MeDto(Guid Id, string? Email, string[] Roles, bool Premium, bool HasProfile, bool EmailConfirmed, string? FirstName = null, Dictionary<string, bool>? Features = null,
        // Features whose provider is switched off on this server: hidden by the app, whatever the plan.
        string[]? Off = null);
    public sealed record RoleRequest(string Role);
    public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);
    public sealed record DeleteAccountRequest(string Password);
    public sealed record ForgotPasswordRequest(string? Email);
    public sealed record ResetPasswordRequest(string? Email, string? Code, string? NewPassword);

    public static void MapAccount(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/me", async (HttpContext http, UserManager<AppUser> users, AppDbContext db, FeatureStore features, TimeProvider clock,
            MealPhoto.IMealPhotoAnalyzer photo, MealPhoto.INutritionLabelReader label, MealPhoto.IMealTextParser sentence, MealPhoto.IRecipeIdeas ideas) =>
        {
            var user = await users.GetUserAsync(http.User);
            if (user is null) return Results.Unauthorized();
            var roles = (await users.GetRolesAsync(user)).ToArray();
            var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == user.Id);
            var premium = roles.Contains(Roles.Admin) || roles.Contains(Roles.Pro) || roles.Contains(Roles.Content) || sub?.IsPremium(clock.GetUtcNow()) == true || user.OfferedPremiumUntil > clock.GetUtcNow();
            var firstName = await db.Profiles.Where(p => p.UserId == user.Id).Select(p => p.FirstName).FirstOrDefaultAsync();
            // What this member can use right now (Free features, or everything with Premium).
            var can = (await features.AllAsync()).ToDictionary(x => x.Key, x => premium || !x.Value.Premium);
            return Results.Ok(new MeDto(user.Id, user.Email, roles, premium, firstName is not null, user.EmailConfirmed, string.IsNullOrWhiteSpace(firstName) ? null : firstName, can,
                Features.Off(photo.Enabled, label.Enabled, sentence.Enabled, ideas.Enabled)));
        }).WithTags("Account").RequireAuthorization();

        // Sends the confirmation email again (signed-in user, for their own address only).
        app.MapPost("/api/account/confirmation", async (HttpContext http, UserManager<AppUser> users, IEmailSender<AppUser> sender, IConfiguration config) =>
        {
            var user = await users.GetUserAsync(http.User);
            if (user?.Email is null) return Results.Unauthorized();
            if (user.EmailConfirmed) return Results.NoContent();
            var code = Microsoft.AspNetCore.WebUtilities.WebEncoders.Base64UrlEncode(System.Text.Encoding.UTF8.GetBytes(await users.GenerateEmailConfirmationTokenAsync(user)));
            await sender.SendConfirmationLinkAsync(user, user.Email, $"{IdentityEmailSender.WebUrl(config)}/confirmer-courriel?userId={user.Id}&code={code}");
            return Results.NoContent();
        }).WithTags("Account").RequireAuthorization().RequireRateLimiting("forms");

        // Cookie logout (MapIdentityApi does not provide one).
        app.MapPost("/api/auth/logout", async (SignInManager<AppUser> signIn) =>
        {
            await signIn.SignOutAsync();
            return Results.NoContent();
        }).WithTags("Auth").RequireAuthorization();

        // ---------- Password reset (anonymous, rate-limited, same answer whether the account exists or not) ----------
        app.MapPost("/api/account/forgot-password", async (ForgotPasswordRequest r, UserManager<AppUser> users, IEmailService email, IConfiguration config) =>
        {
            var address = (r.Email ?? "").Trim();
            if (address.Length is > 3 and < 257 && await users.FindByEmailAsync(address) is { Email: { } to } user)
            {
                var token = await users.GeneratePasswordResetTokenAsync(user);
                var code = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(token));
                var link = $"{IdentityEmailSender.WebUrl(config)}/reinitialiser?courriel={Uri.EscapeDataString(to)}&code={code}";
                await email.SendAsync(EmailTemplates.PasswordReset(to, link));
            }
            return Results.Accepted();
        }).WithTags("Account").AllowAnonymous().RequireRateLimiting("forms");

        app.MapPost("/api/account/reset-password", async (ResetPasswordRequest r, UserManager<AppUser> users) =>
        {
            var invalid = Results.ValidationProblem(new Dictionary<string, string[]> { ["code"] = ["Ce lien est invalide ou expiré. Demande un nouveau lien."] });
            var user = string.IsNullOrWhiteSpace(r.Email) ? null : await users.FindByEmailAsync(r.Email.Trim());
            if (user is null || string.IsNullOrWhiteSpace(r.Code)) return invalid;
            string token;
            try { token = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(r.Code)); }
            catch (FormatException) { return invalid; }
            var res = await users.ResetPasswordAsync(user, token, r.NewPassword ?? "");
            if (res.Succeeded) { await users.ResetAccessFailedCountAsync(user); return Results.NoContent(); }
            return res.Errors.Any(e => e.Code == "InvalidToken")
                ? invalid
                : Results.ValidationProblem(new Dictionary<string, string[]> { ["newPassword"] = ["Au moins 8 caractères, avec un chiffre et une lettre minuscule."] });
        }).WithTags("Account").AllowAnonymous().RequireRateLimiting("forms");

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
                promoCode = await db.Referrals.AsNoTracking().Where(r => r.UserId == user.Id).Select(r => new { r.Code, r.CreatedAt }).FirstOrDefaultAsync(),
                profile = profile is null ? null : new
                {
                    profile.FirstName, profile.LastName, profile.BirthDate, sex = profile.Sex.ToString(), profile.HeightCm, profile.WeightKg,
                    activityLevel = profile.ActivityLevel.ToString(), goal = profile.Goal.ToString(), unitSystem = profile.UnitSystem.ToString(),
                    exercises = profile.Exercises.Select(e => new { e.ActivityCode, e.MinutesPerDay }),
                    mealPhotoConsentAt = profile.PhotoConsentAt,
                    fastingHabit = profile.FastingHabit,
                    disclaimerAcceptedAt = profile.DisclaimerAcceptedAt,
                    healthCheck = profile.HealthAnswers, healthCheckedAt = profile.HealthCheckedAt,
                },
                preferences = await PreferenceEndpoints.OfAsync(db, pid),
                notifications = new
                {
                    devices = await db.PushDevices.AsNoTracking().Where(d => d.UserId == user.Id).Select(d => new { d.CreatedAt, d.LastSuccessAt }).ToListAsync(),
                    settings = await db.NotificationSettings.AsNoTracking().Where(x => x.ProfileId == pid).FirstOrDefaultAsync(),
                },
                myFoods = await db.Foods.AsNoTracking().Where(f => f.OwnerProfileId == pid && f.IsActive)
                    .Select(f => new { f.Name, f.Source, unit = f.Unit.ToString(), f.Portion, f.Servings, f.Kcal, f.ProteinG, f.CarbG, f.FatG, f.FibreG,
                        ingredients = f.Ingredients.OrderBy(i => i.Position).Select(i => new { food = i.Food!.Name, i.Quantity }) }).ToListAsync(),
                fridge = await db.FridgeItems.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.AddedOn)
                    .Select(x => new { x.Name, x.Quantity, x.Unit, location = x.Location.ToString(), x.AddedOn, x.ExpiresOn, x.LastUsedOn, x.Out }).ToListAsync(),
                favoriteFoods = await db.FavoriteFoods.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.CreatedAt)
                    .Select(x => new { food = x.Food!.Name, x.CreatedAt }).ToListAsync(),
                mealPhotoAnalyses = await db.MealPhotoUsages.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.CreatedAt)
                    .Select(x => new { x.CreatedAt, x.Items }).ToListAsync(),
                planPrograms = await db.PlanPrograms.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.CreatedAt)
                    .Select(x => new { x.TemplateName, duration = x.Duration.ToString(), x.StartDate, x.EndDate, x.StartWeightKg, x.TargetKcal, x.EndedAt }).ToListAsync(),
                journal = await db.FoodLog.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.Date).ThenBy(x => x.CreatedAt)
                    .Select(x => new { x.Date, meal = x.Meal.ToString(), food = x.Food!.Name, x.Quantity, unit = x.Food.Unit.ToString() }).ToListAsync(),
                trainingJournal = await db.WorkoutLog.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.Date).ThenBy(x => x.CreatedAt)
                    .Select(x => new { x.Date, exercise = x.Exercise!.Name, x.Sets, x.Amount, x.WeightKg, x.SetLog, x.Minutes, x.Kcal, feeling = x.Feeling.ToString(), x.FeelingNote }).ToListAsync(),
                trainingPlans = await db.WorkoutPlans.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.CreatedAt)
                    .Select(x => new { x.Name, x.Notes, items = x.Items.OrderBy(i => i.DayIndex).ThenBy(i => i.Position).Select(i => new { i.DayIndex, exercise = i.Exercise!.Name, i.Sets, i.Amount, i.RestSeconds, i.Note }) }).ToListAsync(),
                weights = await db.WeightLog.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.Date)
                    .Select(x => new { x.Date, x.WeightKg }).ToListAsync(),
                habits = await db.HabitLogs.AsNoTracking().Where(x => x.ProfileId == pid).OrderBy(x => x.Date)
                    .Select(x => new { x.Date, x.WaterCups, x.HabitsMask }).ToListAsync(),
                linkedProfessionals = await db.ProClientLinks.AsNoTracking().Where(l => l.UserId == user.Id)
                    .Select(l => new { l.ConsentAt, l.Nutrition, l.Training, l.JournalConsentAt, l.SessionsConsentAt, l.RevokedAt }).ToListAsync(),
                subscription = await db.Subscriptions.AsNoTracking().Where(s => s.UserId == user.Id)
                    .Select(s => new { s.Status, s.CurrentPeriodEnd, s.CancelAtPeriodEnd }).FirstOrDefaultAsync(),
            };
            http.Response.Headers.ContentDisposition = "attachment; filename=\"iam-nutrition-mes-donnees.json\"";
            return Results.Json(data);
        });

        // Permanent deletion. Password required; an active subscription must be cancelled first (Stripe portal).
        account.MapDelete("/", async ([Microsoft.AspNetCore.Mvc.FromBody] DeleteAccountRequest r, HttpContext http, UserManager<AppUser> users, SignInManager<AppUser> signIn, AppDbContext db, TimeProvider clock, Billing.IBillingGateway billing, CancellationToken ct) =>
        {
            var user = await users.GetUserAsync(http.User);
            if (user is null) return Results.Unauthorized();
            if (!await users.CheckPasswordAsync(user, r.Password ?? ""))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["password"] = ["Mot de passe incorrect."] });
            return await Billing.MemberLock.RunAsync(db, user.Id, async () =>
            {
                switch (await ReleaseAsync(db, billing, user.Id, clock.GetUtcNow(), ct))
                {
                    case Release.StillPaying: return Results.Problem("Annule d'abord ton abonnement (page Abonnement), puis supprime ton compte.", statusCode: 409);
                    case Release.Unknown: return Results.Problem("On n'a pas pu confirmer que ton abonnement est arrêté chez Stripe. Ton compte n'est pas supprimé. Réessaie dans quelques minutes.", statusCode: 502);
                }
                if (!await DeleteUserAsync(db, users, user))
                    return Results.Problem("La suppression n'a pas fonctionné. Réessaie plus tard.", statusCode: 500);
                await signIn.SignOutAsync();
                return Results.NoContent();
            }, ct);
        });

        var admin = app.MapGroup("/api/admin").WithTags("Admin").RequireAuthorization(Policies.Admin);


        admin.MapPost("/users/{email}/roles", async (string email, RoleRequest req, HttpContext http, AppDbContext db, UserManager<AppUser> users) =>
        {
            if (!Roles.All.Contains(req.Role)) return Results.Problem("Rôle inconnu.", statusCode: 400);
            var user = await users.FindByEmailAsync(email);
            if (user is null) return Results.NotFound();
            // Anyone can sign up with someone else's email: roles only go to confirmed emails.
            if (!user.EmailConfirmed) return Results.Problem("Le courriel de ce compte n'est pas encore confirmé.", statusCode: 409);
            if (!await users.IsInRoleAsync(user, req.Role))
            {
                await users.AddToRoleAsync(user, req.Role);
                await AdminEndpoints.AuditAsync(db, http, "role.add", user.Email ?? email, req.Role);
            }
            return Results.NoContent();
        });

        admin.MapDelete("/users/{email}/roles/{role}", async (string email, string role, UserManager<AppUser> users) =>
        {
            var user = await users.FindByEmailAsync(email);
            if (user is null) return Results.NotFound();
            await users.RemoveFromRoleAsync(user, role);
            await users.UpdateSecurityStampAsync(user);
            return Results.NoContent();
        });
    }

    internal enum Release { Free, StillPaying, Unknown }

    /// <summary>
    /// Before an account goes, in the member's turn (<see cref="Billing.MemberLock"/>): nothing at Stripe may still charge the person. Stripe
    /// is asked, not our copy, which can be late by a notice. A subscription that runs and is not set to end stops the deletion
    /// (StillPaying). Every other one is ended now, even with paid days left: "ends on the 30th" can be undone, from the admin or from a
    /// Stripe page already open, and would then charge someone who has no account anymore. "Canceled" cannot. Payment pages are closed
    /// and unpaid invoices voided. Unknown: Stripe did not confirm that all of it is over, so nothing is deleted.
    /// </summary>
    internal static async Task<Release> ReleaseAsync(AppDbContext db, Billing.IBillingGateway billing, Guid userId, DateTimeOffset now, CancellationToken ct)
    {
        var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId, ct);
        if (sub is null) return Release.Free;
        // Not a Stripe customer (made by hand for a demonstration): our own copy is all there is.
        if (!sub.StripeCustomerId.StartsWith("cus_")) return sub.IsPremium(now) && !sub.CancelAtPeriodEnd ? Release.StillPaying : Release.Free;
        try
        {
            await billing.CloseOpenCheckoutsAsync(sub.StripeCustomerId, ct);
            var left = await billing.UnfinishedAsync(sub.StripeCustomerId, ct);
            if (left.FirstOrDefault(s => s.Status is "active" or "trialing" or "paused" && !s.CancelAtPeriodEnd && s.CancelAt is null) is { } running)
            {
                await Billing.BillingEndpoints.SyncAsync(db, running); // the page Abonnement shows it, with the button to cancel
                return Release.StillPaying;
            }
            foreach (var s in left) await Billing.BillingEndpoints.SyncAsync(db, await billing.CancelAsync(s.Id, now: true, ct));
            await billing.VoidUnpaidAsync(sub.StripeCustomerId, ct);
            return (await billing.UnfinishedAsync(sub.StripeCustomerId, ct)).Count == 0 ? Release.Free : Release.Unknown;
        }
        catch (Exception e) when (e is Stripe.StripeException or HttpRequestException or TaskCanceledException) { return Release.Unknown; }
    }

    /// <summary>Deletes an account and everything attached to it (cascade), plus a pro's clients without account.</summary>
    internal static async Task<bool> DeleteUserAsync(AppDbContext db, UserManager<AppUser> users, AppUser user)
    {
        // MemberLock serializes billing on a separate connection. All local writes, including
        // Identity's SaveChanges, must use the same scoped context and transaction.
        var committing = false;
        return await db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
        {
            // A transient error during commit can mean only the acknowledgement was lost.
            if (committing && !await db.Users.AsNoTracking().AnyAsync(u => u.Id == user.Id)) return true;
            committing = false;
            await using var tx = await db.Database.BeginTransactionAsync();
            try
            {
                // The amounts stay, without the person. Those of a tester, the team or a pro are marked: without their owner they would read as real sales.
                if (user.IsTester || await db.UserRoles.AnyAsync(r => r.UserId == user.Id))
                    await db.CommerceEvents.Where(e => e.UserId == user.Id).ExecuteUpdateAsync(x => x.SetProperty(e => e.Internal, true));
                // Clients created by a pro (no account of their own) go with the pro's account.
                await db.Profiles.Where(p => p.ProUserId == user.Id).ExecuteDeleteAsync();
                if (user.Email is { } email)
                    await db.ProAccessRequests.Where(x => x.Email == email.ToLower()).ExecuteDeleteAsync();
                if (!(await users.DeleteAsync(user)).Succeeded) return false;
                committing = true;
                await tx.CommitAsync();
                return true;
            }
            finally
            {
                // A refused Identity delete can leave the entity marked Deleted. Never carry
                // that state into a retry or the next account in the tester cleanup.
                db.ChangeTracker.Clear();
            }
        });
    }
}
