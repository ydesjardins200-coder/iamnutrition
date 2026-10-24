using System.Security.Cryptography;
using System.Text;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Email;
using IamNutrition.Api.Shop;
using IamNutrition.Core.Nutrition;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Link between a pro's client file and the client's own account, with explicit consent (Law 25).
/// - Pro: invite, see the link status, revoke, read the client's journal/weigh-ins/habits, recommend supplements.
/// - Client: see the invitation, accept (consent) or decline, list and revoke links,
///   read the pro's plans (+ copy a day into the journal) and recommendations.
/// </summary>
public static class LinkEndpoints
{
    private static readonly TimeSpan InvitationLifetime = TimeSpan.FromDays(14);

    public sealed record InvitationCreated(string Link, DateTimeOffset ExpiresAt, bool Emailed);
    public sealed record LinkStatus(string Status, DateTimeOffset? Since, DateTimeOffset? ExpiresAt);
    public sealed record ClientAppData(
        DateOnly Date, UnitSystem UnitSystem, NutritionTargets? Targets, NutrientTotals Consumed, List<TrackingEndpoints.MealDto> Meals,
        TrackingEndpoints.HabitsDto Habits, List<TrackingEndpoints.WeightPoint> Weights, int Streak);
    public sealed record InvitationInfo(string ProName, string FileName, DateTimeOffset ExpiresAt);
    public sealed record AcceptRequest(bool Consent);
    public sealed record MyPro(Guid LinkId, string ProName, DateTimeOffset Since);
    public sealed record SharedPlanSummary(Guid Id, string Name, MealPlanKind Kind, string ProName, DateTimeOffset UpdatedAt);
    public sealed record SupplementRequest(string ProductId, string? Note);
    public sealed record SupplementDto(Guid Id, string ProductId, string ProductName, string? Note, DateTimeOffset CreatedAt);
    public sealed record SharedSupplement(string ProductId, string ProductName, string? Note, string ProName, DateTimeOffset CreatedAt);

    public static void MapLinks(this IEndpointRouteBuilder app)
    {
        // ---------------- Pro side ----------------
        var pro = app.MapGroup("/api/pro/clients/{clientId:guid}").WithTags("Pro").RequireAuthorization(Policies.Pro);

        pro.MapPost("/invitation", async (HttpContext http, AppDbContext db, UserManager<AppUser> users, IEmailService mailer, IConfiguration config, TimeProvider clock) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            if (await db.ProClientLinks.AnyAsync(l => l.ClientProfileId == c.Id && l.RevokedAt == null))
                return Results.Problem("Ce dossier est déjà lié au compte du client.", statusCode: 409);
            var now = clock.GetUtcNow();
            await db.ProInvitations.Where(i => i.ClientProfileId == c.Id && i.AcceptedAt == null && i.ClosedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.ClosedAt, now));
            var token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(24));
            var inv = new ProInvitation { ClientProfileId = c.Id, ProUserId = c.ProUserId!.Value, TokenHash = Hash(token), CreatedAt = now, ExpiresAt = now + InvitationLifetime };
            db.ProInvitations.Add(inv);
            await db.SaveChangesAsync();
            var link = $"{IdentityEmailSender.WebUrl(config)}/app/invitation?code={token}";
            var emailed = c.ContactEmail is { } to && await mailer.SendAsync(EmailTemplates.ProInvitation(to, await ProNameAsync(db, users, inv.ProUserId), link));
            return Results.Ok(new InvitationCreated(link, inv.ExpiresAt, emailed));
        });

        pro.MapGet("/link", async (HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            var link = await db.ProClientLinks.AsNoTracking().FirstOrDefaultAsync(l => l.ClientProfileId == c.Id && l.RevokedAt == null);
            if (link is not null) return Results.Ok(new LinkStatus("linked", link.ConsentAt, null));
            var now = clock.GetUtcNow();
            var inv = await db.ProInvitations.AsNoTracking().Where(i => i.ClientProfileId == c.Id && i.AcceptedAt == null && i.ClosedAt == null && i.ExpiresAt > now)
                .OrderByDescending(i => i.CreatedAt).FirstOrDefaultAsync();
            return Results.Ok(inv is null ? new LinkStatus("none", null, null) : new LinkStatus("pending", inv.CreatedAt, inv.ExpiresAt));
        });

        pro.MapDelete("/link", async (HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            var now = clock.GetUtcNow();
            await db.ProClientLinks.Where(l => l.ClientProfileId == c.Id && l.RevokedAt == null).ExecuteUpdateAsync(s => s.SetProperty(l => l.RevokedAt, now));
            await db.ProInvitations.Where(i => i.ClientProfileId == c.Id && i.AcceptedAt == null && i.ClosedAt == null).ExecuteUpdateAsync(s => s.SetProperty(i => i.ClosedAt, now));
            return Results.NoContent();
        });

        // The client's own tracking (only with an active link).
        pro.MapGet("/app", async (DateOnly? date, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            var link = await db.ProClientLinks.AsNoTracking().FirstOrDefaultAsync(l => l.ClientProfileId == c.Id && l.RevokedAt == null);
            if (link is null) return Results.NotFound();
            var own = await db.Profiles.AsNoTracking().Include(p => p.Exercises).FirstOrDefaultAsync(p => p.UserId == link.UserId);
            if (own is null) return Results.Problem("Le client n'a pas encore rempli son profil dans l'app.", statusCode: 409);
            var d = date ?? DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            var targets = NutritionEndpoints.TargetsFor(own, engine, clock);
            var day = await TrackingEndpoints.DayAsync(db, own.Id, d);
            var habitLog = await db.HabitLogs.AsNoTracking().FirstOrDefaultAsync(x => x.ProfileId == own.Id && x.Date == d);
            var weights = await TrackingEndpoints.WeightHistoryAsync(db, own.Id, 180, d);
            return Results.Ok(new ClientAppData(d, own.UnitSystem, targets, day.Totals, day.Meals,
                TrackingEndpoints.ToHabits(d, habitLog, targets is null ? 8 : (int)Math.Round(targets.WaterCups)),
                weights.Entries, await TrackingEndpoints.StreakAsync(db, own.Id, d)));
        });

        pro.MapGet("/supplements", async (HttpContext http, AppDbContext db, IOptions<ShopOptions> shop) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            var list = await db.ClientSupplements.AsNoTracking().Where(s => s.ProfileId == c.Id).OrderBy(s => s.CreatedAt).ToListAsync();
            return Results.Ok(list.Select(s => new SupplementDto(s.Id, s.ProductId, ProductName(shop.Value, s.ProductId), s.Note, s.CreatedAt)));
        });

        pro.MapPost("/supplements", async (SupplementRequest r, HttpContext http, AppDbContext db, IOptions<ShopOptions> shop, TimeProvider clock, IamNutrition.Api.Notifications.Notifier notifier) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            if (!shop.Value.Products.ContainsKey(r.ProductId ?? "")) return Results.Problem("Produit inconnu.", statusCode: 400);
            if ((r.Note?.Length ?? 0) > 500) return Results.Problem("Note trop longue.", statusCode: 400);
            if (await db.ClientSupplements.AnyAsync(s => s.ProfileId == c.Id && s.ProductId == r.ProductId)) return Results.Problem("Déjà recommandé.", statusCode: 409);
            var s = new ClientSupplement { ProfileId = c.Id, ProductId = r.ProductId!, Note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim(), CreatedAt = clock.GetUtcNow() };
            db.ClientSupplements.Add(s);
            await db.SaveChangesAsync();
            await notifier.NotifyLinkedClientAsync(c.Id, new IamNutrition.Api.Notifications.PushMessage("I AM NUTRITION", "Ton professionnel t'a fait une nouvelle recommandation.", "/app", "pro"));
            return Results.Ok(new SupplementDto(s.Id, s.ProductId, ProductName(shop.Value, s.ProductId), s.Note, s.CreatedAt));
        });

        pro.MapDelete("/supplements/{sid:guid}", async (Guid sid, HttpContext http, AppDbContext db) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            var n = await db.ClientSupplements.Where(s => s.Id == sid && s.ProfileId == c.Id).ExecuteDeleteAsync();
            return n == 0 ? Results.NotFound() : Results.NoContent();
        });

        // ---------------- Client side ----------------
        var me = app.MapGroup("/api").RequireAuthorization();

        me.MapGet("/invitations/{code}", async (string code, AppDbContext db, UserManager<AppUser> users, TimeProvider clock) =>
        {
            var inv = await OpenInvitationAsync(db, code, clock);
            if (inv is null) return Results.NotFound();
            var file = await db.Profiles.AsNoTracking().FirstAsync(p => p.Id == inv.ClientProfileId);
            return Results.Ok(new InvitationInfo(await ProNameAsync(db, users, inv.ProUserId), $"{file.FirstName} {file.LastName?[..1]}".Trim() + (file.LastName is null ? "" : "."), inv.ExpiresAt));
        }).WithTags("Links");

        me.MapPost("/invitations/{code}/accept", async (string code, AcceptRequest r, HttpContext http, AppDbContext db, TimeProvider clock, ILoggerFactory lf) =>
        {
            if (!r.Consent) return Results.Problem("Ton consentement est requis pour lier ton compte.", statusCode: 400);
            var inv = await OpenInvitationAsync(db, code, clock, tracking: true);
            if (inv is null) return Results.NotFound();
            var userId = http.User.UserId();
            if (inv.ProUserId == userId) return Results.Problem("Tu ne peux pas accepter ta propre invitation.", statusCode: 400);
            var now = clock.GetUtcNow();
            // One active link per file; one active link per (pro, account).
            await db.ProClientLinks.Where(l => l.RevokedAt == null && (l.ClientProfileId == inv.ClientProfileId || (l.ProUserId == inv.ProUserId && l.UserId == userId)))
                .ExecuteUpdateAsync(s => s.SetProperty(l => l.RevokedAt, now));
            db.ProClientLinks.Add(new ProClientLink { ClientProfileId = inv.ClientProfileId, ProUserId = inv.ProUserId, UserId = userId, ConsentAt = now });
            inv.AcceptedAt = now;
            await db.SaveChangesAsync();
            lf.CreateLogger("Links").LogInformation("Lien pro-client accepté");
            return Results.NoContent();
        }).WithTags("Links");

        me.MapPost("/invitations/{code}/decline", async (string code, AppDbContext db, TimeProvider clock) =>
        {
            var inv = await OpenInvitationAsync(db, code, clock, tracking: true);
            if (inv is null) return Results.NotFound();
            inv.ClosedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.NoContent();
        }).WithTags("Links");

        me.MapGet("/account/pros", async (HttpContext http, AppDbContext db, UserManager<AppUser> users) =>
        {
            var uid = http.User.UserId();
            var links = await db.ProClientLinks.AsNoTracking().Where(l => l.UserId == uid && l.RevokedAt == null).OrderBy(l => l.ConsentAt).ToListAsync();
            var list = new List<MyPro>();
            foreach (var l in links) list.Add(new MyPro(l.Id, await ProNameAsync(db, users, l.ProUserId), l.ConsentAt));
            return Results.Ok(list);
        }).WithTags("Links");

        // Withdrawal of consent: immediate, the pro loses access to the account's data.
        me.MapDelete("/account/pros/{linkId:guid}", async (Guid linkId, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var uid = http.User.UserId();
            var n = await db.ProClientLinks.Where(l => l.Id == linkId && l.UserId == uid && l.RevokedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(l => l.RevokedAt, clock.GetUtcNow()));
            return n == 0 ? Results.NotFound() : Results.NoContent();
        }).WithTags("Links");

        me.MapGet("/shared/plans", async (HttpContext http, AppDbContext db, UserManager<AppUser> users) =>
        {
            var uid = http.User.UserId();
            var links = await db.ProClientLinks.AsNoTracking().Where(l => l.UserId == uid && l.RevokedAt == null).ToListAsync();
            var result = new List<SharedPlanSummary>();
            foreach (var l in links)
            {
                var name = await ProNameAsync(db, users, l.ProUserId);
                result.AddRange(await db.MealPlans.AsNoTracking().Where(m => m.ProfileId == l.ClientProfileId).OrderByDescending(m => m.UpdatedAt)
                    .Select(m => new SharedPlanSummary(m.Id, m.Name, m.Kind, name, m.UpdatedAt)).ToListAsync());
            }
            return Results.Ok(result);
        }).WithTags("Links");

        me.MapGet("/shared/plans/{planId:guid}", async (Guid planId, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var plan = await SharedPlanAsync(db, http, planId);
            if (plan is null) return Results.NotFound();
            var own = await TrackingEndpoints.ProfileAsync(db, http);
            return Results.Ok(MealPlanEndpoints.ToDto(plan, own is null ? null : NutritionEndpoints.TargetsFor(own, engine, clock)));
        }).WithTags("Links");

        me.MapGet("/shared/plans/{planId:guid}/grocery", async (Guid planId, HttpContext http, AppDbContext db) =>
        {
            var plan = await SharedPlanAsync(db, http, planId);
            return plan is null ? Results.NotFound() : Results.Ok(MealPlanEndpoints.Grocery(plan));
        }).WithTags("Links");

        me.MapPost("/shared/plans/{planId:guid}/to-journal", async (Guid planId, MealPlanEndpoints.ToJournalRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var plan = await SharedPlanAsync(db, http, planId);
            if (plan is null) return Results.NotFound();
            var own = await TrackingEndpoints.ProfileAsync(db, http);
            if (own is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            return await MealPlanEndpoints.CopyToJournalAsync(db, plan, own.Id, r, clock);
        }).WithTags("Links");

        me.MapGet("/shared/supplements", async (HttpContext http, AppDbContext db, UserManager<AppUser> users, IOptions<ShopOptions> shop) =>
        {
            var uid = http.User.UserId();
            var links = await db.ProClientLinks.AsNoTracking().Where(l => l.UserId == uid && l.RevokedAt == null).ToListAsync();
            var result = new List<SharedSupplement>();
            foreach (var l in links)
            {
                var name = await ProNameAsync(db, users, l.ProUserId);
                var items = await db.ClientSupplements.AsNoTracking().Where(s => s.ProfileId == l.ClientProfileId).OrderBy(s => s.CreatedAt).ToListAsync();
                result.AddRange(items.Select(s => new SharedSupplement(s.ProductId, ProductName(shop.Value, s.ProductId), s.Note, name, s.CreatedAt)));
            }
            return Results.Ok(result);
        }).WithTags("Links");
    }

    // ---------------- Helpers ----------------

    private static string Hash(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();

    private static Task<ProInvitation?> OpenInvitationAsync(AppDbContext db, string code, TimeProvider clock, bool tracking = false)
    {
        var h = Hash(code ?? "");
        var now = clock.GetUtcNow();
        var q = db.ProInvitations.Where(i => i.TokenHash == h && i.AcceptedAt == null && i.ClosedAt == null && i.ExpiresAt > now);
        return (tracking ? q : q.AsNoTracking()).FirstOrDefaultAsync();
    }

    private static async Task<MealPlan?> SharedPlanAsync(AppDbContext db, HttpContext http, Guid planId)
    {
        var uid = http.User.UserId();
        var files = await db.ProClientLinks.AsNoTracking().Where(l => l.UserId == uid && l.RevokedAt == null).Select(l => l.ClientProfileId).ToListAsync();
        return await db.MealPlans.AsNoTracking().Include(m => m.Items).ThenInclude(i => i.Food)
            .FirstOrDefaultAsync(m => m.Id == planId && m.ProfileId != null && files.Contains(m.ProfileId.Value));
    }

    /// <summary>Pro's display name: name of their access request, otherwise their email.</summary>
    internal static async Task<string> ProNameAsync(AppDbContext db, UserManager<AppUser> users, Guid proUserId)
    {
        var u = await users.FindByIdAsync(proUserId.ToString());
        if (u?.Email is not { } email) return "Ton professionnel";
        var req = await db.ProAccessRequests.AsNoTracking().Where(x => x.Email == email.ToLower()).Select(x => x.Name).FirstOrDefaultAsync();
        return req ?? email;
    }

    private static string ProductName(ShopOptions shop, string id) => shop.Products.TryGetValue(id, out var p) && p.Name.Length > 0 ? p.Name : id;
}
