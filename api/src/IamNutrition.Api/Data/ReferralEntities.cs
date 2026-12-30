namespace IamNutrition.Api.Data;

/// <summary>A pro's promo code (one per pro): given to new members, it credits the pro with a commission ("ristourne").</summary>
public sealed class ProPromoCode
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProUserId { get; set; }
    /// <summary>Upper case, letters and digits, 4 to 20.</summary>
    public string Code { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>
/// "This member came through this pro": attribution only, one per member, set once. It gives the pro no access to
/// the member's data (that stays the invitation with consent, <see cref="ProClientLink"/>).
/// </summary>
public sealed class Referral
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid ProUserId { get; set; }
    /// <summary>The code as entered (kept if the pro changes code later).</summary>
    public string Code { get; set; } = "";
    /// <summary>The Stripe subscription the member already had when they were referred: the pro did not bring it, it earns them nothing.</summary>
    public string? ExistingSubscriptionId { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public enum ReferralKind { Subscription, Shop }

/// <summary>
/// One commission line: a payment by a referred member, at the rate of that day. Lines are never edited: a refund adds a
/// negative line (<see cref="ReversesId"/>), so a commission already paid out is taken off the next payout.
/// </summary>
public sealed class ReferralEarning
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProUserId { get; set; }
    /// <summary>Null once the member deleted their account (the line stays for the accounting).</summary>
    public Guid? UserId { get; set; }
    public ReferralKind Kind { get; set; }
    /// <summary>For a correction after a refund: the line it corrects. Null for a commission.</summary>
    public Guid? ReversesId { get; set; }
    /// <summary>Stripe invoice or checkout session: the same payment never counts twice. Unique to itself for a correction.</summary>
    public string SourceId { get; set; } = "";
    /// <summary>What the member paid before taxes and shipping, in cents.</summary>
    public long BaseCents { get; set; }
    public decimal RatePct { get; set; }
    public long CommissionCents { get; set; }
    public DateTimeOffset At { get; set; } = DateTimeOffset.UtcNow;
    /// <summary>When the team marked it as paid to the pro. Null = owed.</summary>
    public DateTimeOffset? PaidOutAt { get; set; }
}

/// <summary>Commission rates (single row, Id = 1), set in Admin › Ristournes. 0 = no commission.</summary>
public sealed class ReferralSettings
{
    public int Id { get; set; } = 1;
    public decimal SubscriptionRatePct { get; set; }
    public decimal ShopRatePct { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}
