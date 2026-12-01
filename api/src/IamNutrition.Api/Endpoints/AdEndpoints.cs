using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Advertising spaces in the member app (2 spaces: Aujourd'hui and Journal). An ad is internal ("Conseil": a tip,
/// one of our products, a new feature) or sponsored ("Commandité": an advertiser). Nothing is shown before the team
/// approves it. Counts of views and clicks are kept per ad, never per member (Law 25).
/// </summary>
public static class AdEndpoints
{
    public sealed record AdCard(Guid Id, AdKind Kind, string? AdvertiserName, string Title, string Body, string CtaLabel, string Url, string? ImageUrl);
    public sealed record AdminAd(Guid Id, AdKind Kind, string? AdvertiserName, string Title, string Body, string CtaLabel, string Url, string? ImageUrl,
        AdSlot Slot, AdAudience Audience, DateOnly? StartsOn, DateOnly? EndsOn, AdStatus Status, string? RejectReason, int Priority,
        long Impressions, long Clicks, bool Live, DateTimeOffset CreatedAt, DateTimeOffset? ReviewedAt);
    public sealed record AdEdit(AdKind Kind, string? AdvertiserName, string? Title, string? Body, string? CtaLabel, string? Url, string? ImageUrl,
        AdSlot Slot, AdAudience Audience, DateOnly? StartsOn, DateOnly? EndsOn, int Priority);
    public sealed record ReviewRequest(bool Approve, string? Reason);

    public static void MapAds(this IEndpointRouteBuilder app)
    {
        // Members: one ad for a space, or nothing.
        var m = app.MapGroup("/api/ads").WithTags("Ads").RequireAuthorization();
        m.MapGet("/{slot}", async (AdSlot slot, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (slot == AdSlot.Both) return Results.BadRequest();
            var premium = await PremiumHandler.IsPremiumAsync(http.User, db, clock);
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            var list = await Live(db.Ads.AsNoTracking(), today)
                .Where(a => a.Slot == slot || a.Slot == AdSlot.Both)
                .Where(a => !premium || a.Audience == AdAudience.All)
                .ToListAsync();
            if (list.Count == 0) return Results.NoContent();
            // Weighted by priority (1–10).
            var pick = Random.Shared.Next(list.Sum(a => a.Priority));
            var ad = list.First(a => (pick -= a.Priority) < 0);
            return Results.Ok(new AdCard(ad.Id, ad.Kind, ad.AdvertiserName, ad.Title, ad.Body, ad.CtaLabel, ad.Url, ad.ImageUrl));
        });
        m.MapPost("/{id:guid}/view", async (Guid id, AppDbContext db) =>
        {
            await db.Ads.Where(a => a.Id == id && a.Status == AdStatus.Approved).ExecuteUpdateAsync(s => s.SetProperty(a => a.Impressions, a => a.Impressions + 1));
            return Results.NoContent();
        });
        m.MapPost("/{id:guid}/click", async (Guid id, AppDbContext db) =>
        {
            await db.Ads.Where(a => a.Id == id && a.Status == AdStatus.Approved).ExecuteUpdateAsync(s => s.SetProperty(a => a.Clicks, a => a.Clicks + 1));
            return Results.NoContent();
        });

        // Team (admin and content): write and submit. Approving or refusing: admin only.
        var g = app.MapGroup("/api/admin/ads").WithTags("Admin").RequireAuthorization(Policies.Content);
        g.MapGet("/", async (AppDbContext db, TimeProvider clock) =>
        {
            var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            var list = await db.Ads.AsNoTracking().OrderByDescending(a => a.CreatedAt).ToListAsync();
            return Results.Ok(list.Select(a => ToAdmin(a, today)));
        });

        g.MapPost("/", async (AdEdit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var ad = new Ad { CreatedAt = clock.GetUtcNow(), CreatedByUserId = http.User.UserId() };
            if (Apply(ad, r) is { } err) return Results.Problem(err, statusCode: 400);
            db.Ads.Add(ad);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "ad.create", ad.Title);
            return Results.Ok(ToAdmin(ad, DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)));
        });

        // Any change sends an approved ad back to draft: the team approves what is actually shown.
        g.MapPut("/{id:guid}", async (Guid id, AdEdit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var ad = await db.Ads.FirstOrDefaultAsync(a => a.Id == id);
            if (ad is null) return Results.NotFound();
            if (Apply(ad, r) is { } err) return Results.Problem(err, statusCode: 400);
            if (ad.Status is AdStatus.Approved or AdStatus.Pending or AdStatus.Rejected) { ad.Status = AdStatus.Draft; ad.ReviewedAt = null; }
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "ad.edit", ad.Title);
            return Results.Ok(ToAdmin(ad, DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)));
        });

        g.MapPost("/{id:guid}/submit", async (Guid id, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var ad = await db.Ads.FirstOrDefaultAsync(a => a.Id == id);
            if (ad is null) return Results.NotFound();
            if (ad.Status is not (AdStatus.Draft or AdStatus.Rejected or AdStatus.Paused)) return Results.Problem("Cette publicité est déjà en approbation ou approuvée.", statusCode: 409);
            ad.Status = AdStatus.Pending;
            ad.RejectReason = null;
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "ad.submit", ad.Title);
            return Results.Ok(ToAdmin(ad, DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)));
        });

        g.MapPost("/{id:guid}/review", async (Guid id, ReviewRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var ad = await db.Ads.FirstOrDefaultAsync(a => a.Id == id);
            if (ad is null) return Results.NotFound();
            if (ad.Status != AdStatus.Pending) return Results.Problem("Seule une publicité en attente peut être approuvée ou refusée.", statusCode: 409);
            if (!r.Approve && string.IsNullOrWhiteSpace(r.Reason)) return Results.Problem("Indique le motif du refus.", statusCode: 400);
            if (r.Reason is { Length: > 300 }) return Results.Problem("Motif trop long.", statusCode: 400);
            ad.Status = r.Approve ? AdStatus.Approved : AdStatus.Rejected;
            ad.RejectReason = r.Approve ? null : r.Reason!.Trim();
            ad.ReviewedAt = clock.GetUtcNow();
            ad.ReviewedByUserId = http.User.UserId();
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, r.Approve ? "ad.approve" : "ad.reject", ad.Title, ad.RejectReason);
            return Results.Ok(ToAdmin(ad, DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)));
        }).RequireAuthorization(Policies.Admin);

        g.MapPost("/{id:guid}/pause", async (Guid id, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var ad = await db.Ads.FirstOrDefaultAsync(a => a.Id == id);
            if (ad is null) return Results.NotFound();
            if (ad.Status != AdStatus.Approved) return Results.Problem("Seule une publicité approuvée peut être mise en pause.", statusCode: 409);
            ad.Status = AdStatus.Paused;
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "ad.pause", ad.Title);
            return Results.Ok(ToAdmin(ad, DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime)));
        });

        g.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var ad = await db.Ads.FirstOrDefaultAsync(a => a.Id == id);
            if (ad is null) return Results.NotFound();
            db.Ads.Remove(ad);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "ad.delete", ad.Title);
            return Results.NoContent();
        });
    }

    private static IQueryable<Ad> Live(IQueryable<Ad> q, DateOnly today) =>
        q.Where(a => a.Status == AdStatus.Approved && (a.StartsOn == null || a.StartsOn <= today) && (a.EndsOn == null || a.EndsOn >= today));

    private static AdminAd ToAdmin(Ad a, DateOnly today) => new(a.Id, a.Kind, a.AdvertiserName, a.Title, a.Body, a.CtaLabel, a.Url, a.ImageUrl,
        a.Slot, a.Audience, a.StartsOn, a.EndsOn, a.Status, a.RejectReason, a.Priority, a.Impressions, a.Clicks,
        a.Status == AdStatus.Approved && (a.StartsOn == null || a.StartsOn <= today) && (a.EndsOn == null || a.EndsOn >= today), a.CreatedAt, a.ReviewedAt);

    /// <summary>Validates and copies an edit. Links: a page of the app ("/app/…") or an https address.</summary>
    internal static string? Apply(Ad ad, AdEdit r)
    {
        if (!Enum.IsDefined(r.Kind) || !Enum.IsDefined(r.Slot) || !Enum.IsDefined(r.Audience)) return "Valeur invalide.";
        var title = r.Title?.Trim() ?? "";
        var body = r.Body?.Trim() ?? "";
        var cta = string.IsNullOrWhiteSpace(r.CtaLabel) ? "En savoir plus" : r.CtaLabel.Trim();
        var url = r.Url?.Trim() ?? "";
        if (title.Length is < 3 or > 80) return "Titre : 3 à 80 caractères.";
        if (body.Length > 200) return "Texte : 200 caractères maximum.";
        if (cta.Length > 30) return "Bouton : 30 caractères maximum.";
        var internalPath = url.StartsWith('/') && !url.StartsWith("//") && !url.Contains('\\');
        var external = Uri.TryCreate(url, UriKind.Absolute, out var u) && u.Scheme == Uri.UriSchemeHttps;
        if (url.Length > 500 || !(internalPath || external)) return "Lien : une page de l'app (/app/…) ou une adresse https.";
        if (r.Kind == AdKind.Sponsored && string.IsNullOrWhiteSpace(r.AdvertiserName)) return "Nom de l'annonceur requis pour une publicité commanditée.";
        if (r.AdvertiserName is { Length: > 100 }) return "Nom de l'annonceur trop long.";
        if (r.ImageUrl is { Length: > 300 }) return "Adresse de l'image trop longue.";
        if (r.StartsOn is { } s && r.EndsOn is { } e && e < s) return "La fin doit suivre le début.";
        if (r.Priority is < 1 or > 10) return "Priorité : de 1 à 10.";
        ad.Kind = r.Kind;
        ad.AdvertiserName = r.Kind == AdKind.Sponsored ? r.AdvertiserName!.Trim() : null;
        ad.Title = title;
        ad.Body = body;
        ad.CtaLabel = cta;
        ad.Url = url;
        ad.ImageUrl = string.IsNullOrWhiteSpace(r.ImageUrl) ? null : r.ImageUrl.Trim();
        ad.Slot = r.Slot;
        ad.Audience = r.Audience;
        ad.StartsOn = r.StartsOn;
        ad.EndsOn = r.EndsOn;
        ad.Priority = r.Priority;
        return null;
    }
}
