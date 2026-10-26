using System.Text.Json;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using WebPush;

namespace IamNutrition.Api.Notifications;

/// <summary>
/// Config section "Push" (Web Push, VAPID keys). Without keys the feature is hidden.
/// Generate the keys once: GET /api/admin/vapid-keys (admin), then set them on Railway.
/// </summary>
public sealed class PushOptions
{
    public string PublicKey { get; set; } = "";
    public string PrivateKey { get; set; } = "";
    /// <summary>Contact for the push services: "mailto:…" or the site URL. Default: App:WebUrl.</summary>
    public string Subject { get; set; } = "";
    /// <summary>Push services allowed as subscription endpoints (host or parent domain). Anything else is refused.</summary>
    public string[] AllowedHosts { get; set; } = ["fcm.googleapis.com", "push.services.mozilla.com", "web.push.apple.com", "notify.windows.com"];
    /// <summary>Devices per account (phone, tablet, computers).</summary>
    public int MaxDevicesPerUser { get; set; } = 10;
    /// <summary>Runs the reminder loop (off in tests, which call it directly).</summary>
    public bool Scheduler { get; set; } = true;
    public bool IsConfigured => PublicKey.Length > 0 && PrivateKey.Length > 0;
    public bool IsAllowed(Uri u) => u.Scheme == "https" && u.IsDefaultPort &&
        AllowedHosts.Any(h => u.Host.Equals(h, StringComparison.OrdinalIgnoreCase) || u.Host.EndsWith("." + h, StringComparison.OrdinalIgnoreCase));
}

/// <summary>What the phone shows. Never health values (Law 25): a neutral sentence and the page to open.</summary>
public sealed record PushMessage(string Title, string Body, string Url, string Tag);

public enum SendResult { Ok, Gone, Failed }

public interface IPushSender
{
    Task<SendResult> SendAsync(PushDevice device, PushMessage message, CancellationToken ct = default);
}

public sealed class WebPushSender(HttpClient http, IOptions<PushOptions> options, IConfiguration config, ILogger<WebPushSender> log) : IPushSender
{
    private readonly WebPushClient client = new(http);

    public async Task<SendResult> SendAsync(PushDevice device, PushMessage message, CancellationToken ct = default)
    {
        var o = options.Value;
        if (!o.IsConfigured) return SendResult.Failed;
        var subject = o.Subject.Length > 0 ? o.Subject : (config["App:WebUrl"] ?? "https://iamnutrition.netlify.app");
        var payload = JsonSerializer.Serialize(new { title = message.Title, body = message.Body, url = message.Url, tag = message.Tag });
        try
        {
            await client.SendNotificationAsync(new PushSubscription(device.Endpoint, device.P256dh, device.Auth), payload, new VapidDetails(subject, o.PublicKey, o.PrivateKey), ct);
            return SendResult.Ok;
        }
        catch (WebPushException e) when ((int)e.StatusCode is 404 or 410)
        {
            return SendResult.Gone;
        }
        catch (Exception e) when (e is WebPushException or HttpRequestException or TaskCanceledException)
        {
            log.LogWarning("Notification non envoyée : {Error}", e.GetType().Name);
            return SendResult.Failed;
        }
    }
}

/// <summary>Sends to every device of a user; removes the devices the push service says are gone.</summary>
public sealed class Notifier(AppDbContext db, IPushSender sender, TimeProvider clock)
{
    public async Task<int> SendToUserAsync(Guid userId, PushMessage message, CancellationToken ct = default)
    {
        var devices = await db.PushDevices.Where(d => d.UserId == userId).ToListAsync(ct);
        var sent = 0;
        foreach (var d in devices)
        {
            switch (await sender.SendAsync(d, message, ct))
            {
                case SendResult.Ok: sent++; d.LastSuccessAt = clock.GetUtcNow(); break;
                case SendResult.Gone: db.PushDevices.Remove(d); break;
            }
        }
        await db.SaveChangesAsync(ct);
        return sent;
    }

    /// <summary>Notifies the member linked to a pro's client file (if any) when the pro shares something.</summary>
    public async Task NotifyLinkedClientAsync(Guid clientFileId, PushMessage message, CancellationToken ct = default)
    {
        var userId = await db.ProClientLinks.Where(l => l.ClientProfileId == clientFileId && l.RevokedAt == null).Select(l => (Guid?)l.UserId).FirstOrDefaultAsync(ct);
        if (userId is null) return;
        var own = await db.Profiles.Where(p => p.UserId == userId).Select(p => (Guid?)p.Id).FirstOrDefaultAsync(ct);
        if (own is { } pid && await db.NotificationSettings.AnyAsync(s => s.ProfileId == pid && !s.ProEnabled, ct)) return;
        await SendToUserAsync(userId.Value, message, ct);
    }
}
