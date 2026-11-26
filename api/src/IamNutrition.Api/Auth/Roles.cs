using System.Security.Claims;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Auth;

public static class Roles
{
    /// <summary>Health professional: manages clients.</summary>
    public const string Pro = "pro";
    public const string Admin = "admin";
    /// <summary>Content editor (e.g. Dominic): plan types, recipes, foods. No members, no billing.</summary>
    public const string Content = "content";
    public static readonly string[] All = [Pro, Admin, Content];
}

public static class Policies
{
    public const string Premium = "premium";
    public const string Pro = "pro";
    public const string Admin = "admin";
    /// <summary>Admin or content editor.</summary>
    public const string Content = "content";
}

public static class ClaimsExtensions
{
    public static Guid UserId(this ClaimsPrincipal user) =>
        Guid.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier) ?? throw new InvalidOperationException("Non authentifié"));
}

/// <summary>Access to premium features: active Stripe subscription, or pro/admin role.</summary>
public sealed class PremiumRequirement : IAuthorizationRequirement;

public sealed class PremiumHandler(AppDbContext db, TimeProvider clock) : AuthorizationHandler<PremiumRequirement>
{
    protected override async Task HandleRequirementAsync(AuthorizationHandlerContext context, PremiumRequirement requirement)
    {
        if (context.User.Identity?.IsAuthenticated != true) return;
        if (await IsPremiumAsync(context.User, db, clock)) context.Succeed(requirement);
    }

    /// <summary>Staff (admin, pro, content), an active Stripe subscription, or Premium offered by an admin.</summary>
    public static async Task<bool> IsPremiumAsync(ClaimsPrincipal user, AppDbContext db, TimeProvider clock)
    {
        if (user.IsInRole(Roles.Admin) || user.IsInRole(Roles.Pro) || user.IsInRole(Roles.Content)) return true;
        var userId = user.UserId();
        var now = clock.GetUtcNow();
        var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId);
        return sub?.IsPremium(now) == true || await db.Users.AnyAsync(u => u.Id == userId && u.OfferedPremiumUntil > now);
    }
}

public static class IdentitySeeder
{
    /// <summary>Creates the roles and, if Admin:Email/Admin:Password are set, the admin account.</summary>
    public static async Task SeedAsync(IServiceProvider sp, IConfiguration config, ILogger logger)
    {
        var roles = sp.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        foreach (var r in Roles.All)
            if (!await roles.RoleExistsAsync(r)) await roles.CreateAsync(new IdentityRole<Guid>(r));

        var email = config["Admin:Email"];
        var password = config["Admin:Password"];
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(password)) return;

        var users = sp.GetRequiredService<UserManager<AppUser>>();
        var admin = await users.FindByEmailAsync(email);
        if (admin is null)
        {
            admin = new AppUser { UserName = email, Email = email, EmailConfirmed = true };
            var res = await users.CreateAsync(admin, password);
            if (!res.Succeeded)
            {
                logger.LogError("Création du compte admin impossible : {Errors}", string.Join("; ", res.Errors.Select(e => e.Description)));
                return;
            }
        }
        if (!await users.IsInRoleAsync(admin, Roles.Admin)) await users.AddToRoleAsync(admin, Roles.Admin);
    }
}
