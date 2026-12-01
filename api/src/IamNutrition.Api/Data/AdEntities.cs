namespace IamNutrition.Api.Data;

public enum AdKind { Internal, Sponsored }
/// <summary>Where it shows: the Aujourd'hui page, the Journal, or both.</summary>
public enum AdSlot { Today, Journal, Both }
/// <summary>Everyone, or free members only (Premium without that ad).</summary>
public enum AdAudience { All, FreeOnly }
public enum AdStatus { Draft, Pending, Approved, Rejected, Paused }

/// <summary>An ad or a tip in the member app (Admin › Publicités). Shown only once approved by the team.</summary>
public sealed class Ad
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public AdKind Kind { get; set; }
    public string? AdvertiserName { get; set; }
    public string Title { get; set; } = "";
    public string Body { get; set; } = "";
    public string CtaLabel { get; set; } = "En savoir plus";
    /// <summary>A page of the app ("/app/produits") or an https address.</summary>
    public string Url { get; set; } = "";
    public string? ImageUrl { get; set; }
    public AdSlot Slot { get; set; }
    public AdAudience Audience { get; set; }
    public DateOnly? StartsOn { get; set; }
    public DateOnly? EndsOn { get; set; }
    public AdStatus Status { get; set; }
    public string? RejectReason { get; set; }
    /// <summary>1–10: weight in the rotation when several ads share a space.</summary>
    public int Priority { get; set; } = 5;
    /// <summary>Totals only: nothing is kept about who saw or clicked.</summary>
    public long Impressions { get; set; }
    public long Clicks { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public Guid? CreatedByUserId { get; set; }
    public DateTimeOffset? ReviewedAt { get; set; }
    public Guid? ReviewedByUserId { get; set; }
}
