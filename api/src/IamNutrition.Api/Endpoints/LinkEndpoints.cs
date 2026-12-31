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
/// - Pro: invite (for nutrition, training or both), see the link status, revoke, read what the client shares (journal, weigh-ins and
///   habits; training sessions: see ProTrainingEndpoints), recommend supplements.
/// - Client: see the invitation, accept or decline, choose what is shared (two separate consents) and change it at any time,
///   list and revoke links, read the pro's plans (+ copy a day into the journal) and recommendations.
/// </summary>
public static class LinkEndpoints
{
    private static readonly TimeSpan InvitationLifetime = TimeSpan.FromDays(14);

    public sealed record InvitationCreated(string Link, DateTimeOffset ExpiresAt, bool Emailed);
    /// <summary>What the pro follows the client for. At least one.</summary>
    public sealed record ScopeRequest(bool Nutrition, bool Training);
    public sealed record LinkStatus(string Status, DateTimeOffset? Since, DateTimeOffset? ExpiresAt,
        bool Nutrition = true, bool Training = false, bool SharesJournal = false, bool SharesSessions = false);
    public sealed record ClientAppData(
        DateOnly Date, UnitSystem UnitSystem, NutritionTargets? Targets, NutrientTotals Consumed, List<TrackingEndpoints.MealDto> Meals,
        TrackingEndpoints.HabitsDto Habits, List<TrackingEndpoints.WeightPoint> Weights, int Streak);
    public sealed record InvitationInfo(string ProName, string FileName, DateTimeOffset ExpiresAt, bool Nutrition, bool Training, ReferralEndpoints.Earning? Commission);
    /// <summary>What the client shares. Consent alone is the page from before the two choices: it meant the journal.</summary>
    public sealed record AcceptRequest(bool? Consent, bool? ShareJournal, bool? ShareSessions);
    public sealed record ShareRequest(bool Journal, bool Sessions);
    public sealed record MyPro(Guid LinkId, string ProName, DateTimeOffset Since, bool Nutrition, bool Training, bool SharesJournal, bool SharesSessions);
    /// <summary>What anyone sees of a plan prepared for them, Premium or not. Opening it needs the feature "pro-plans" (Yan, 29 December 2026).</summary>
    public sealed record SharedPlanSummary(Guid Id, string Name, MealPlanKind Kind, string ProName, DateTimeOffset UpdatedAt, int FilledDays, string? Notes, bool Locked, bool Followed = false);
    public sealed record SupplementRequest(string ProductId, string? Note);
    public sealed record SupplementDto(Guid Id, string ProductId, string ProductName, string? Note, DateTimeOffset CreatedAt);
    public sealed record SharedSupplement(string ProductId, string ProductName, string? Note, string ProName, DateTimeOffset CreatedAt);

    public static void MapLinks(this IEndpointRouteBuilder app)
    {
        // ---------------- Pro side ----------------
        var pro = app.MapGroup("/api/pro/clients/{clientId:guid}").WithTags("Pro").RequireAuthorization(Policies.Pro);

        pro.MapPost("/invitation", async (ScopeRequest? r, HttpContext http, AppDbContext db, UserManager<AppUser> users, IEmailService mailer, IConfiguration config, TimeProvider clock) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            r ??= new(true, false);
            if (!r.Nutrition && !r.Training) return NoScope();
            if (await db.ProClientLinks.AnyAsync(l => l.ClientProfileId == c.Id && l.RevokedAt == null))
                return Results.Problem("Ce dossier est déjà lié au compte du client.", statusCode: 409);
            var now = clock.GetUtcNow();
            await db.ProInvitations.Where(i => i.ClientProfileId == c.Id && i.AcceptedAt == null && i.ClosedAt == null)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.ClosedAt, now));
            var token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(24));
            var inv = new ProInvitation { ClientProfileId = c.Id, ProUserId = c.ProUserId!.Value, TokenHash = Hash(token), Nutrition = r.Nutrition, Training = r.Training, CreatedAt = now, ExpiresAt = now + InvitationLifetime };
            db.ProInvitations.Add(inv);
            await db.SaveChangesAsync();
            var link = $"{IdentityEmailSender.WebUrl(config)}/app/invitation?code={token}";
            var emailed = c.ContactEmail is { } to && await mailer.SendAsync(EmailTemplates.ProInvitation(to, await ProNameAsync(db, users, inv.ProUserId), link, inv.Nutrition, inv.Training));
            return Results.Ok(new InvitationCreated(link, inv.ExpiresAt, emailed));
        });

        pro.MapGet("/link", async (HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            var link = await db.ProClientLinks.AsNoTracking().FirstOrDefaultAsync(l => l.ClientProfileId == c.Id && l.RevokedAt == null);
            if (link is not null) return Results.Ok(new LinkStatus("linked", link.ConsentAt, null, link.Nutrition, link.Training, link.JournalConsentAt is not null, link.SessionsConsentAt is not null));
            var now = clock.GetUtcNow();
            var inv = await db.ProInvitations.AsNoTracking().Where(i => i.ClientProfileId == c.Id && i.AcceptedAt == null && i.ClosedAt == null && i.ExpiresAt > now)
                .OrderByDescending(i => i.CreatedAt).FirstOrDefaultAsync();
            return Results.Ok(inv is null ? new LinkStatus("none", null, null) : new LinkStatus("pending", inv.CreatedAt, inv.ExpiresAt, inv.Nutrition, inv.Training));
        });

        // Follow a linked client for something more, or something less. It opens none of the client's data: a new side is shared only when
        // the client says so, and a side dropped is closed at once.
        pro.MapPut("/link", async (ScopeRequest r, HttpContext http, AppDbContext db) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            if (!r.Nutrition && !r.Training) return NoScope();
            var link = await db.ProClientLinks.FirstOrDefaultAsync(l => l.ClientProfileId == c.Id && l.RevokedAt == null);
            if (link is null) return Results.NotFound();
            (link.Nutrition, link.Training) = (r.Nutrition, r.Training);
            if (!r.Nutrition) link.JournalConsentAt = null;
            if (!r.Training) link.SessionsConsentAt = null;
            await db.SaveChangesAsync();
            return Results.NoContent();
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

        // The client's own tracking (only while the client shares it).
        pro.MapGet("/app", async (DateOnly? date, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            var link = await db.ProClientLinks.AsNoTracking().FirstOrDefaultAsync(l => l.ClientProfileId == c.Id && l.RevokedAt == null);
            if (link is null) return Results.NotFound();
            if (link.JournalConsentAt is null) return Results.Problem("Ton client ne partage pas son journal.", statusCode: 403);
            var own = await db.Profiles.AsNoTracking().Include(p => p.Exercises).FirstOrDefaultAsync(p => p.UserId == link.UserId);
            if (own is null) return Results.Problem("Le client n'a pas encore rempli son profil dans l'app.", statusCode: 409);
            var d = date ?? DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            var targets = NutritionEndpoints.TargetsFor(own, engine, clock);
            var day = await TrackingEndpoints.DayAsync(db, own.Id, d);
            var habitLog = await db.HabitLogs.AsNoTracking().FirstOrDefaultAsync(x => x.ProfileId == own.Id && x.Date == d);
            var weights = await TrackingEndpoints.WeightHistoryAsync(db, own.Id, 180, d);
            return Results.Ok(new ClientAppData(d, own.UnitSystem, targets, day.Totals, day.Meals,
                TrackingEndpoints.ToHabits(d, habitLog, targets is null ? 8 : (int)Math.Round(targets.WaterCups), own.FastingHabit),
                weights.Entries, await TrackingEndpoints.StreakAsync(db, own.Id, d)));
        });

        pro.MapGet("/supplements", async (HttpContext http, AppDbContext db, ShopCatalog shop) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            var list = await db.ClientSupplements.AsNoTracking().Where(s => s.ProfileId == c.Id).OrderBy(s => s.CreatedAt).ToListAsync();
            var names = await shop.NamesAsync();
            return Results.Ok(list.Select(s => new SupplementDto(s.Id, s.ProductId, ProductName(names, s.ProductId), s.Note, s.CreatedAt)));
        });

        pro.MapPost("/supplements", async (SupplementRequest r, HttpContext http, AppDbContext db, ShopCatalog shop, TimeProvider clock, IamNutrition.Api.Notifications.Notifier notifier) =>
        {
            var c = await ProEndpoints.ClientAsync(db, http);
            if (c is null) return Results.NotFound();
            if (!(await shop.OptionsAsync()).Products.ContainsKey(r.ProductId ?? "")) return Results.Problem("Produit inconnu.", statusCode: 400);
            if ((r.Note?.Length ?? 0) > 500) return Results.Problem("Note trop longue.", statusCode: 400);
            if (await db.ClientSupplements.AnyAsync(s => s.ProfileId == c.Id && s.ProductId == r.ProductId)) return Results.Problem("Déjà recommandé.", statusCode: 409);
            var s = new ClientSupplement { ProfileId = c.Id, ProductId = r.ProductId!, Note = string.IsNullOrWhiteSpace(r.Note) ? null : r.Note.Trim(), CreatedAt = clock.GetUtcNow() };
            db.ClientSupplements.Add(s);
            await db.SaveChangesAsync();
            await notifier.NotifyLinkedClientAsync(c.Id, new IamNutrition.Api.Notifications.PushMessage("I AM NUTRITION", "Ton professionnel t'a fait une nouvelle recommandation.", "/app", "pro"));
            return Results.Ok(new SupplementDto(s.Id, s.ProductId, ProductName(await shop.NamesAsync(), s.ProductId), s.Note, s.CreatedAt));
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

        me.MapGet("/invitations/{code}", async (string code, HttpContext http, AppDbContext db, UserManager<AppUser> users, TimeProvider clock) =>
        {
            var inv = await OpenInvitationAsync(db, code, clock);
            if (inv is null) return Results.NotFound();
            var file = await db.Profiles.AsNoTracking().FirstAsync(p => p.Id == inv.ClientProfileId);
            return Results.Ok(new InvitationInfo(await ProNameAsync(db, users, inv.ProUserId), $"{file.FirstName} {file.LastName?[..1]}".Trim() + (file.LastName is null ? "" : "."), inv.ExpiresAt, inv.Nutrition, inv.Training, await ReferralEndpoints.EarningAsync(db, http.User.UserId(), inv.ProUserId)));
        }).WithTags("Links");

        me.MapPost("/invitations/{code}/accept", async (string code, AcceptRequest r, HttpContext http, AppDbContext db, TimeProvider clock, ILoggerFactory lf) =>
        {
            // Accepting links the account: the client receives the plans. Sharing is a choice, side by side, and can be nothing at all.
            if (r.Consent != true && r.ShareJournal is null && r.ShareSessions is null) return Results.Problem("Ton consentement est requis pour lier ton compte.", statusCode: 400);
            var inv = await OpenInvitationAsync(db, code, clock);
            if (inv is null) return Results.NotFound();
            var userId = http.User.UserId();
            if (inv.ProUserId == userId) return Results.Problem("Tu ne peux pas accepter ta propre invitation.", statusCode: 400);
            var linkId = Guid.NewGuid();
            var accepted = await db.Database.CreateExecutionStrategy().ExecuteAsync(async () =>
            {
                db.ChangeTracker.Clear();
                // A retry after a lost commit acknowledgement must not consume a second invitation.
                if (await db.ProClientLinks.AnyAsync(l => l.Id == linkId)) return true;
                await using var tx = await db.Database.BeginTransactionAsync();
                var now = clock.GetUtcNow();
                var claimed = await db.ProInvitations
                    .Where(i => i.Id == inv.Id && i.AcceptedAt == null && i.ClosedAt == null && i.ExpiresAt > now)
                    .ExecuteUpdateAsync(s => s.SetProperty(i => i.AcceptedAt, now));
                if (claimed != 1) return false;
                // One active link per file; one active link per (pro, account).
                await db.ProClientLinks.Where(l => l.RevokedAt == null && (l.ClientProfileId == inv.ClientProfileId || (l.ProUserId == inv.ProUserId && l.UserId == userId)))
                    .ExecuteUpdateAsync(s => s.SetProperty(l => l.RevokedAt, now));
                db.ProClientLinks.Add(new ProClientLink
                {
                    Id = linkId, ClientProfileId = inv.ClientProfileId, ProUserId = inv.ProUserId, UserId = userId, ConsentAt = now, Nutrition = inv.Nutrition, Training = inv.Training,
                    JournalConsentAt = inv.Nutrition && (r.ShareJournal ?? r.Consent == true) ? now : null,
                    SessionsConsentAt = inv.Training && r.ShareSessions == true ? now : null,
                });
                await db.SaveChangesAsync();
                await ReferralEndpoints.AttachAsync(db, userId, inv.ProUserId, clock);
                await tx.CommitAsync();
                return true;
            });
            if (!accepted) return Results.NotFound();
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
            foreach (var l in links) list.Add(new MyPro(l.Id, await ProNameAsync(db, users, l.ProUserId), l.ConsentAt, l.Nutrition, l.Training, l.JournalConsentAt is not null, l.SessionsConsentAt is not null));
            return Results.Ok(list);
        }).WithTags("Links");

        // The two consents, changed one by one: immediate. A date is kept while its consent holds.
        me.MapPut("/account/pros/{linkId:guid}", async (Guid linkId, ShareRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var uid = http.User.UserId();
            var l = await db.ProClientLinks.FirstOrDefaultAsync(x => x.Id == linkId && x.UserId == uid && x.RevokedAt == null);
            if (l is null) return Results.NotFound();
            l.JournalConsentAt = l.Nutrition && r.Journal ? l.JournalConsentAt ?? clock.GetUtcNow() : null;
            l.SessionsConsentAt = l.Training && r.Sessions ? l.SessionsConsentAt ?? clock.GetUtcNow() : null;
            await db.SaveChangesAsync();
            return Results.NoContent();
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
            var links = await db.ProClientLinks.AsNoTracking().Where(l => l.UserId == uid && l.RevokedAt == null && l.Nutrition).ToListAsync();
            var locked = !await TrainingEndpoints.ProPlansAsync(http);
            var followed = locked ? null : await db.Profiles.Where(p => p.UserId == uid).Select(p => p.FollowedPlanId).FirstOrDefaultAsync();
            var result = new List<SharedPlanSummary>();
            foreach (var l in links)
            {
                var name = await ProNameAsync(db, users, l.ProUserId);
                result.AddRange(await db.MealPlans.AsNoTracking().Where(m => m.ProfileId == l.ClientProfileId).OrderByDescending(m => m.UpdatedAt)
                    .Select(m => new SharedPlanSummary(m.Id, m.Name, m.Kind, name, m.UpdatedAt, m.Items.Select(i => i.DayIndex).Distinct().Count(), m.Notes, locked, m.Id == followed)).ToListAsync());
            }
            return Results.Ok(result);
        }).WithTags("Links");

        var open = me.MapGroup("").RequireAuthorization(Features.Policy(Features.ProPlans));
        open.MapGet("/shared/plans/{planId:guid}", async (Guid planId, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var plan = await SharedPlanAsync(db, http, planId);
            if (plan is null) return Results.NotFound();
            var own = await TrackingEndpoints.ProfileAsync(db, http);
            return Results.Ok(MealPlanEndpoints.ToDto(plan, own is null ? null : NutritionEndpoints.TargetsFor(own, engine, clock)));
        }).WithTags("Links");

        open.MapGet("/shared/plans/{planId:guid}/grocery", async (Guid planId, HttpContext http, AppDbContext db) =>
        {
            var plan = await SharedPlanAsync(db, http, planId);
            return plan is null ? Results.NotFound() : Results.Ok(MealPlanEndpoints.Grocery(plan));
        }).WithTags("Links");

        open.MapPost("/shared/plans/{planId:guid}/to-journal", async (Guid planId, MealPlanEndpoints.ToJournalRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var plan = await SharedPlanAsync(db, http, planId);
            if (plan is null) return Results.NotFound();
            var own = await TrackingEndpoints.ProfileAsync(db, http);
            if (own is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            return await MealPlanEndpoints.CopyToJournalAsync(db, plan, own.Id, r, clock);
        }).WithTags("Links");

        me.MapGet("/shared/supplements", async (HttpContext http, AppDbContext db, UserManager<AppUser> users, ShopCatalog shop) =>
        {
            var uid = http.User.UserId();
            var links = await db.ProClientLinks.AsNoTracking().Where(l => l.UserId == uid && l.RevokedAt == null).ToListAsync();
            var result = new List<SharedSupplement>();
            var names = await shop.NamesAsync();
            foreach (var l in links)
            {
                var name = await ProNameAsync(db, users, l.ProUserId);
                var items = await db.ClientSupplements.AsNoTracking().Where(s => s.ProfileId == l.ClientProfileId).OrderBy(s => s.CreatedAt).ToListAsync();
                result.AddRange(items.Select(s => new SharedSupplement(s.ProductId, ProductName(names, s.ProductId), s.Note, name, s.CreatedAt)));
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
        var files = await db.ProClientLinks.AsNoTracking().Where(l => l.UserId == uid && l.RevokedAt == null && l.Nutrition).Select(l => l.ClientProfileId).ToListAsync();
        return await db.MealPlans.AsNoTracking().Include(m => m.Items).ThenInclude(i => i.Food)
            .FirstOrDefaultAsync(m => m.Id == planId && m.ProfileId != null && files.Contains(m.ProfileId.Value));
    }

    private static IResult NoScope() => Results.Problem("Choisis nutrition, exercice ou les deux.", statusCode: 400);

    /// <summary>The name of the pro a client file belongs to.</summary>
    internal static async Task<string> ProNameOfFileAsync(AppDbContext db, Guid fileId) =>
        await db.Profiles.Where(f => f.Id == fileId).SelectMany(f => db.Users.Where(u => u.Id == f.ProUserId).Select(u => u.ProDisplayName)).FirstOrDefaultAsync()
            is { } n && !string.IsNullOrWhiteSpace(n) ? n : "Ton professionnel";

    /// <summary>Pro's display name, set by the admin when granting access (never their email, never public input).</summary>
    internal static async Task<string> ProNameAsync(AppDbContext db, UserManager<AppUser> users, Guid proUserId)
    {
        var u = await users.FindByIdAsync(proUserId.ToString());
        return string.IsNullOrWhiteSpace(u?.ProDisplayName) ? "Ton professionnel" : u.ProDisplayName;
    }

    private static string ProductName(Dictionary<string, string> names, string id) => names.TryGetValue(id, out var n) && n.Length > 0 ? n : id;
}
