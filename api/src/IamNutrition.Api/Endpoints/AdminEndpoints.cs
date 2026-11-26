using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Administration: business dashboard, team (admin / content / pro roles) and the log of admin actions.
/// Counts only: no member's health data leaves this API through here (Law 25).
/// </summary>
public static class AdminEndpoints
{
    public sealed record CountWindow(int Total, int Last7, int Last30);
    public sealed record PremiumStats(int Active, int Trialing, int PastDue, int Canceling, int Canceled30, decimal Mrr, int Monthly, int SixMonths, int Yearly, int Other);
    public sealed record ActiveStats(int Day, int Week, int Month);
    public sealed record AiStats(int PhotosToday, int SentencesToday, int RecipesToday, int Photos30, int Sentences30, int Recipes30);
    public sealed record DayCount(DateOnly Date, int Count);
    public sealed record Dashboard(CountWindow Users, int Profiles, PremiumStats Premium, ActiveStats Active, AiStats Ai, int Pros, int PendingProRequests, List<DayCount> Signups);

    public sealed record TeamMember(string Email, List<string> Roles, bool EmailConfirmed, DateTimeOffset CreatedAt, bool IsMe);
    public sealed record RolesRequest(List<string> Roles);
    public sealed record AuditDto(DateTimeOffset At, string ActorEmail, string Action, string Target, string? Details);

    public static void MapAdmin(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/admin").WithTags("Admin").RequireAuthorization(Policies.Admin);

        g.MapGet("/dashboard", async (AppDbContext db, IOptions<StripeOptions> stripe, TimeProvider clock, CancellationToken ct) =>
        {
            var now = clock.GetUtcNow();
            var d7 = now.AddDays(-7); var d30 = now.AddDays(-30); var d1 = now.AddDays(-1);
            var users = new CountWindow(
                await db.Users.CountAsync(ct),
                await db.Users.CountAsync(u => u.CreatedAt >= d7, ct),
                await db.Users.CountAsync(u => u.CreatedAt >= d30, ct));
            var profiles = await db.Profiles.CountAsync(p => p.UserId != null, ct);

            var subs = await db.Subscriptions.AsNoTracking().ToListAsync(ct);
            var live = subs.Where(s => s.IsPremium(now)).ToList();
            var prices = stripe.Value.Prices;
            int Count(string plan) => live.Count(s => prices.PlanFor(s.StripePriceId) == plan);
            int monthly = Count("monthly"), six = Count("six_months"), yearly = Count("yearly");
            var other = live.Count - monthly - six - yearly;
            // Monthly equivalent of each paid plan; trials and unknown prices count for nothing.
            var mrr = live.Where(s => s.Status == "active").Sum(s => prices.PlanFor(s.StripePriceId) switch
            {
                "monthly" => prices.MonthlyAmount,
                "six_months" => prices.SixMonthsAmount / 6,
                "yearly" => prices.YearlyAmount / 12,
                _ => 0m,
            });
            var premium = new PremiumStats(
                live.Count(s => s.Status == "active"), live.Count(s => s.Status == "trialing"),
                subs.Count(s => s.Status == "past_due"), live.Count(s => s.CancelAtPeriodEnd),
                subs.Count(s => s.Status == "canceled" && s.UpdatedAt >= d30), Math.Round(mrr, 2), monthly, six, yearly, other);

            async Task<int> ActiveSince(DateTimeOffset since) =>
                await db.FoodLog.Where(e => e.CreatedAt >= since).Select(e => e.ProfileId).Distinct().CountAsync(ct);
            var active = new ActiveStats(await ActiveSince(d1), await ActiveSince(d7), await ActiveSince(d30));

            var ai = new AiStats(
                await db.MealPhotoUsages.CountAsync(x => !x.FromText && x.CreatedAt >= d1, ct),
                await db.MealPhotoUsages.CountAsync(x => x.FromText && x.CreatedAt >= d1, ct),
                await db.RecipeIdeaUsages.CountAsync(x => x.CreatedAt >= d1, ct),
                await db.MealPhotoUsages.CountAsync(x => !x.FromText && x.CreatedAt >= d30, ct),
                await db.MealPhotoUsages.CountAsync(x => x.FromText && x.CreatedAt >= d30, ct),
                await db.RecipeIdeaUsages.CountAsync(x => x.CreatedAt >= d30, ct));

            var proRole = await db.Roles.Where(r => r.Name == Roles.Pro).Select(r => r.Id).FirstOrDefaultAsync(ct);
            var pros = await db.UserRoles.CountAsync(ur => ur.RoleId == proRole, ct);
            var pending = await db.ProAccessRequests.CountAsync(r => r.GrantedAt == null, ct);

            var start = DateOnly.FromDateTime(now.UtcDateTime).AddDays(-29);
            var created = await db.Users.Where(u => u.CreatedAt >= d30.AddDays(-1)).Select(u => u.CreatedAt).ToListAsync(ct);
            var byDay = created.GroupBy(c => DateOnly.FromDateTime(c.UtcDateTime)).ToDictionary(x => x.Key, x => x.Count());
            var signups = Enumerable.Range(0, 30).Select(i => start.AddDays(i)).Select(day => new DayCount(day, byDay.GetValueOrDefault(day))).ToList();

            return Results.Ok(new Dashboard(users, profiles, premium, active, ai, pros, pending, signups));
        });

        // ---------- Team: who has a role ----------
        g.MapGet("/team", async (HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var me = http.User.UserId();
            var rows = await (from ur in db.UserRoles
                              join r in db.Roles on ur.RoleId equals r.Id
                              join u in db.Users on ur.UserId equals u.Id
                              select new { u.Id, u.Email, u.EmailConfirmed, u.CreatedAt, Role = r.Name! }).ToListAsync(ct);
            var list = rows.GroupBy(x => x.Id).Select(x => new TeamMember(x.First().Email ?? "", x.Select(y => y.Role).OrderBy(y => y).ToList(),
                    x.First().EmailConfirmed, x.First().CreatedAt, x.Key == me))
                .OrderByDescending(m => m.Roles.Contains(Roles.Admin)).ThenBy(m => m.Email).ToList();
            return Results.Ok(list);
        });

        // Sets the roles of an account (admin / content / pro). Guards: confirmed email to receive a role,
        // you cannot take away your own admin role, and there is always at least one admin.
        g.MapPut("/team/{email}", async (string email, RolesRequest r, HttpContext http, AppDbContext db, UserManager<AppUser> users) =>
        {
            var wanted = (r.Roles ?? []).Distinct().ToList();
            if (wanted.Any(x => !Roles.All.Contains(x))) return Results.Problem("Rôle inconnu.", statusCode: 400);
            var user = await users.FindByEmailAsync(email.Trim());
            if (user is null) return Results.Problem("Aucun compte avec ce courriel. La personne doit d'abord s'inscrire.", statusCode: 404);
            var current = (await users.GetRolesAsync(user)).ToList();
            var add = wanted.Except(current).ToList();
            var remove = current.Except(wanted).ToList();
            if (add.Count > 0 && !user.EmailConfirmed) return Results.Problem("Le courriel de ce compte n'est pas encore confirmé.", statusCode: 409);
            if (remove.Contains(Roles.Admin))
            {
                if (user.Id == http.User.UserId()) return Results.Problem("Tu ne peux pas retirer ton propre accès admin.", statusCode: 409);
                if ((await users.GetUsersInRoleAsync(Roles.Admin)).Count <= 1) return Results.Problem("Il doit toujours rester au moins un admin.", statusCode: 409);
            }
            if (add.Count > 0) await users.AddToRolesAsync(user, add);
            if (remove.Count > 0) await users.RemoveFromRolesAsync(user, remove);
            foreach (var x in add) await AuditAsync(db, http, "role.add", user.Email ?? email, x);
            foreach (var x in remove) await AuditAsync(db, http, "role.remove", user.Email ?? email, x);
            return Results.Ok(new { roles = wanted });
        });

        g.MapGet("/audit", async (int? take, AppDbContext db, CancellationToken ct) =>
        {
            var n = Math.Clamp(take ?? 100, 1, 500);
            var list = await db.AdminAudit.AsNoTracking().OrderByDescending(x => x.At).Take(n)
                .Select(x => new AuditDto(x.At, x.ActorEmail, x.Action, x.Target, x.Details)).ToListAsync(ct);
            return Results.Ok(list);
        });
    }

    /// <summary>Records an admin action. Details: no personal health data (Law 25).</summary>
    internal static async Task AuditAsync(AppDbContext db, HttpContext http, string action, string target, string? details = null)
    {
        var id = http.User.UserId();
        var email = await db.Users.Where(u => u.Id == id).Select(u => u.Email).FirstOrDefaultAsync() ?? "";
        db.AdminAudit.Add(new AdminAuditEntry { ActorUserId = id, ActorEmail = email, Action = action, Target = target, Details = details });
        await db.SaveChangesAsync();
    }
}
