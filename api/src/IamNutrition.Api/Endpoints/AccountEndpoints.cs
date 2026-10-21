using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

public static class AccountEndpoints
{
    public sealed record MeDto(Guid Id, string? Email, string[] Roles, bool Premium, bool HasProfile);
    public sealed record RoleRequest(string Role);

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
