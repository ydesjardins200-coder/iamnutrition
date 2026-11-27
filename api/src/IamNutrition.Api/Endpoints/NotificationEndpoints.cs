using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Notifications;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Endpoints;

/// <summary>Notifications (Web Push): devices of the user, reminder preferences, test.</summary>
public static class NotificationEndpoints
{
    public sealed record SettingsDto(
        string TimeZone, bool MealsEnabled, string BreakfastAt, string LunchAt, string DinnerAt,
        bool WeighInEnabled, DayOfWeek WeighInDay, string WeighInAt, bool WaterEnabled, bool ProgramEnabled, bool ProEnabled, bool WeeklyRecapEnabled = true, bool FridgeEnabled = true, bool NewsEnabled = true);
    public sealed record ConfigDto(bool Enabled, string? PublicKey, int Devices, SettingsDto? Settings);
    public sealed record DeviceRequest(string? Endpoint, string? P256dh, string? Auth);

    public static void MapNotifications(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/notifications").WithTags("Notifications").RequireAuthorization();

        g.MapGet("/", async (HttpContext http, AppDbContext db, IOptions<PushOptions> o) =>
        {
            var uid = http.User.UserId();
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            var s = p is null ? null : await db.NotificationSettings.AsNoTracking().FirstOrDefaultAsync(x => x.ProfileId == p.Id) ?? new NotificationSettings { ProfileId = p.Id };
            return Results.Ok(new ConfigDto(o.Value.IsConfigured, o.Value.IsConfigured ? o.Value.PublicKey : null,
                await db.PushDevices.CountAsync(d => d.UserId == uid), s is null ? null : ToDto(s)));
        });

        g.MapPut("/settings", async (SettingsDto r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            if (!ValidZone(r.TimeZone)) return Results.Problem("Fuseau horaire invalide.", statusCode: 400);
            var times = new[] { r.BreakfastAt, r.LunchAt, r.DinnerAt, r.WeighInAt }.Select(ParseTime).ToArray();
            if (times.Any(t => t is null)) return Results.Problem("Heure invalide : choisis entre 5 h et 21 h 59.", statusCode: 400);
            if (!Enum.IsDefined(r.WeighInDay)) return Results.Problem("Jour invalide.", statusCode: 400);
            var s = await db.NotificationSettings.FirstOrDefaultAsync(x => x.ProfileId == p.Id);
            if (s is null) { s = new NotificationSettings { ProfileId = p.Id }; db.NotificationSettings.Add(s); }
            s.TimeZone = r.TimeZone; s.MealsEnabled = r.MealsEnabled;
            s.BreakfastAt = times[0]!.Value; s.LunchAt = times[1]!.Value; s.DinnerAt = times[2]!.Value;
            s.WeighInEnabled = r.WeighInEnabled; s.WeighInDay = r.WeighInDay; s.WeighInAt = times[3]!.Value;
            s.WaterEnabled = r.WaterEnabled; s.ProgramEnabled = r.ProgramEnabled; s.ProEnabled = r.ProEnabled; s.WeeklyRecapEnabled = r.WeeklyRecapEnabled;
            s.FridgeEnabled = r.FridgeEnabled; s.NewsEnabled = r.NewsEnabled;
            s.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(ToDto(s));
        });

        // This browser/phone accepted notifications: keep its subscription (re-assigned if another account used it).
        g.MapPost("/devices", async (DeviceRequest r, HttpContext http, AppDbContext db, IOptions<PushOptions> o, TimeProvider clock) =>
        {
            if (!o.Value.IsConfigured) return Results.Problem("Notifications non offertes.", statusCode: 404);
            if (r.Endpoint is not { Length: > 0 and <= 1000 } ep || !Uri.TryCreate(ep, UriKind.Absolute, out var u) || !o.Value.IsAllowed(u)
                || r.P256dh is not { Length: > 0 and <= 200 } || r.Auth is not { Length: > 0 and <= 100 })
                return Results.Problem("Abonnement invalide.", statusCode: 400);
            var uid = http.User.UserId();
            var d = await db.PushDevices.FirstOrDefaultAsync(x => x.Endpoint == ep);
            if (d is null && await db.PushDevices.CountAsync(x => x.UserId == uid) >= o.Value.MaxDevicesPerUser)
                return Results.Problem("Trop d'appareils pour ce compte. Désactive les notifications sur un ancien appareil.", statusCode: 400);
            if (d is null) db.PushDevices.Add(new PushDevice { UserId = uid, Endpoint = ep, P256dh = r.P256dh, Auth = r.Auth, CreatedAt = clock.GetUtcNow() });
            else { d.UserId = uid; d.P256dh = r.P256dh; d.Auth = r.Auth; }
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        g.MapDelete("/devices", async ([Microsoft.AspNetCore.Mvc.FromBody] DeviceRequest r, HttpContext http, AppDbContext db) =>
        {
            var uid = http.User.UserId();
            await db.PushDevices.Where(x => x.UserId == uid && x.Endpoint == r.Endpoint).ExecuteDeleteAsync();
            return Results.NoContent();
        });

        g.MapPost("/test", async (HttpContext http, Notifier notifier, IOptions<PushOptions> o) =>
        {
            if (!o.Value.IsConfigured) return Results.Problem("Notifications non offertes.", statusCode: 404);
            var sent = await notifier.SendToUserAsync(http.User.UserId(), new PushMessage("I AM NUTRITION", "Les notifications fonctionnent. À bientôt dans ton journal!", "/app", "test"));
            return Results.Ok(new { sent });
        }).RequireRateLimiting("public");

        // Admin: generate a new VAPID key pair (nothing is stored) to put in Push__PublicKey / Push__PrivateKey on Railway.
        app.MapGet("/api/admin/vapid-keys", () =>
        {
            var k = WebPush.VapidHelper.GenerateVapidKeys();
            return Results.Ok(new { publicKey = k.PublicKey, privateKey = k.PrivateKey });
        }).WithTags("Notifications").RequireAuthorization(Policies.Admin);
    }

    private static SettingsDto ToDto(NotificationSettings s) => new(
        s.TimeZone, s.MealsEnabled, Fmt(s.BreakfastAt), Fmt(s.LunchAt), Fmt(s.DinnerAt), s.WeighInEnabled, s.WeighInDay, Fmt(s.WeighInAt),
        s.WaterEnabled, s.ProgramEnabled, s.ProEnabled, s.WeeklyRecapEnabled, s.FridgeEnabled, s.NewsEnabled);

    private static string Fmt(TimeOnly t) => t.ToString("HH:mm");

    private static TimeOnly? ParseTime(string? v) =>
        TimeOnly.TryParseExact(v ?? "", "HH:mm", out var t) && t >= new TimeOnly(5, 0) && t < new TimeOnly(22, 0) ? t : null;

    private static bool ValidZone(string? id)
    {
        if (string.IsNullOrWhiteSpace(id) || id.Length > 64) return false;
        try { TimeZoneInfo.FindSystemTimeZoneById(id); return true; }
        catch (Exception e) when (e is TimeZoneNotFoundException or InvalidTimeZoneException) { return false; }
    }
}
