using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Notifications;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Admin › Notifications: one push notification to all members, to Premium members or to free members.
/// Reaches only members who turned notifications on and kept "Nouvelles" on. Admin role only, at most
/// 3 sends per 24 hours, each one written to the action log (which is also the history shown on the page).
/// Sent during the request, one member after the other: fine for a few thousand devices; beyond that, move it to a queue.
/// </summary>
public static class BroadcastEndpoints
{
    public const string Action = "broadcast.send";
    public const int MaxPerDay = 3;

    public sealed record Reach(int All, int Premium, int Free);
    public sealed record Past(DateTimeOffset At, string ActorEmail, string Title, string? Details);
    public sealed record State(bool Configured, Reach Reach, int SentLast24h, int MaxPerDay, List<Past> History);
    public sealed record Draft(string? Title, string? Body, string? Url, string? Audience);
    public sealed record Result(int Members, int Devices);

    public static void MapBroadcasts(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/admin/broadcasts").WithTags("Admin").RequireAuthorization(Policies.Admin);

        g.MapGet("/", async (AppDbContext db, IOptions<PushOptions> o, TimeProvider clock, CancellationToken ct) =>
        {
            var now = clock.GetUtcNow();
            var (all, premium) = await RecipientsAsync(db, now, ct);
            var history = await db.AdminAudit.AsNoTracking().Where(a => a.Action == Action).OrderByDescending(a => a.At).Take(20)
                .Select(a => new Past(a.At, a.ActorEmail, a.Target, a.Details)).ToListAsync(ct);
            return Results.Ok(new State(o.Value.IsConfigured, new Reach(all.Count, premium.Count, all.Count - premium.Count),
                history.Count(h => h.At > now.AddHours(-24)), MaxPerDay, history));
        });

        // To the admin's own devices, to see it on a real phone before everyone does.
        g.MapPost("/test", async (Draft r, HttpContext http, Notifier notifier, IOptions<PushOptions> o) =>
        {
            if (!o.Value.IsConfigured) return Results.Problem("Les notifications ne sont pas configurées (clés Push sur Railway).", statusCode: 409);
            if (Invalid(r, needAudience: false) is { } err) return Results.Problem(err, statusCode: 400);
            var sent = await notifier.SendToUserAsync(http.User.UserId(), Message(r));
            return Results.Ok(new Result(sent > 0 ? 1 : 0, sent));
        });

        g.MapPost("/", async (Draft r, HttpContext http, AppDbContext db, Notifier notifier, IOptions<PushOptions> o, TimeProvider clock, CancellationToken ct) =>
        {
            if (!o.Value.IsConfigured) return Results.Problem("Les notifications ne sont pas configurées (clés Push sur Railway).", statusCode: 409);
            if (Invalid(r, needAudience: true) is { } err) return Results.Problem(err, statusCode: 400);
            var now = clock.GetUtcNow();
            if (await db.AdminAudit.CountAsync(a => a.Action == Action && a.At > now.AddHours(-24), ct) >= MaxPerDay)
                return Results.Problem($"Déjà {MaxPerDay} envois dans les dernières 24 heures. Trop de notifications, et les membres les désactivent.", statusCode: 429);

            var (all, premium) = await RecipientsAsync(db, now, ct);
            var to = r.Audience switch { "premium" => premium, "free" => all.Except(premium).ToHashSet(), _ => all };
            // Logged first: a second click while this one is still sending counts against the daily limit.
            var label = r.Audience switch { "premium" => "membres Premium", "free" => "membres gratuits", _ => "tous les membres" };
            await AdminEndpoints.AuditAsync(db, http, Action, r.Title!.Trim(), $"« {r.Body!.Trim()} » → {label}");
            int members = 0, devices = 0;
            var message = Message(r);
            foreach (var userId in to)
            {
                var n = await notifier.SendToUserAsync(userId, message, ct);
                if (n > 0) { members++; devices += n; }
            }
            await AdminEndpoints.AuditAsync(db, http, "broadcast.result", r.Title.Trim(), $"{members} membres, {devices} appareils");
            return Results.Ok(new Result(members, devices));
        });
    }

    private static PushMessage Message(Draft r) => new(r.Title!.Trim(), r.Body!.Trim(), string.IsNullOrWhiteSpace(r.Url) ? "/app" : r.Url.Trim(), "annonce");

    private static string? Invalid(Draft r, bool needAudience)
    {
        var (title, body, url) = ((r.Title ?? "").Trim(), (r.Body ?? "").Trim(), (r.Url ?? "").Trim());
        if (title.Length is < 3 or > 50) return "Titre : de 3 à 50 caractères.";
        if (body.Length is < 5 or > 140) return "Texte : de 5 à 140 caractères.";
        if (url.Length > 0 && !(url == "/app" || url.StartsWith("/app/") || url.StartsWith("/app?")) || url.Length > 200) return "Page à ouvrir : une page de l'app (/app/…).";
        if (needAudience && r.Audience is not ("all" or "premium" or "free")) return "Choisis à qui l'envoyer.";
        return null;
    }

    /// <summary>Members who can receive it (a device, "Nouvelles" not turned off), and those of them who are Premium.</summary>
    private static async Task<(HashSet<Guid> All, HashSet<Guid> Premium)> RecipientsAsync(AppDbContext db, DateTimeOffset now, CancellationToken ct)
    {
        var withDevice = (await db.PushDevices.AsNoTracking().Select(d => d.UserId).Distinct().ToListAsync(ct)).ToHashSet();
        var optedOut = await (from s in db.NotificationSettings.AsNoTracking()
                              join p in db.Profiles.AsNoTracking() on s.ProfileId equals p.Id
                              where !s.NewsEnabled && p.UserId != null
                              select p.UserId!.Value).ToListAsync(ct);
        withDevice.ExceptWith(optedOut);

        var premium = (await db.Subscriptions.AsNoTracking().ToListAsync(ct)).Where(s => s.IsPremium(now)).Select(s => s.UserId).ToHashSet();
        premium.UnionWith(await db.Users.AsNoTracking().Where(u => u.OfferedPremiumUntil > now).Select(u => u.Id).ToListAsync(ct));
        string[] staff = [Roles.Admin, Roles.Pro, Roles.Content];
        premium.UnionWith(await (from ur in db.UserRoles join role in db.Roles on ur.RoleId equals role.Id where staff.Contains(role.Name) select ur.UserId).ToListAsync(ct));
        premium.IntersectWith(withDevice);
        return (withDevice, premium);
    }
}
