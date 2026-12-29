namespace IamNutrition.Api.Data;

/// <summary>
/// One commercial fact, written once (<see cref="Key"/>): a payment page opened, a payment Stripe confirmed, a cancellation…
/// Never what the member eats, weighs or answers (Law 25). What the database already tells (sign-up, profile, first meal) is
/// not copied here: the dashboard reads it where it is.
/// </summary>
public sealed class CommerceEvent
{
    // The same names as the audience measurement and docs/handoff/PREMIUM-CONVERSION-AUDIT.md.
    public const string PremiumCheckout = "premium_checkout_started";
    public const string ShopCheckout = "shop_checkout_started";
    public const string PremiumPurchase = "premium_purchase";
    public const string ShopPurchase = "shop_purchase";
    public const string Renewed = "subscription_renewed";
    /// <summary>A change of duration that was charged.</summary>
    public const string Changed = "subscription_changed";
    /// <summary>The member asked to stop: they keep Premium until the end of what is paid.</summary>
    public const string Cancelled = "subscription_cancelled";
    /// <summary>A cancellation taken back before the end.</summary>
    public const string Reactivated = "subscription_reactivated";
    /// <summary>The subscription is over (end of the period, unpaid, or ended by the team).</summary>
    public const string Expired = "subscription_expired";
    public const string PaymentFailed = "payment_failed";
    /// <summary>Amount given back. Negative when a refund failed after all.</summary>
    public const string Refund = "refund";

    public Guid Id { get; set; } = Guid.NewGuid();
    /// <summary>Unique: the same fact told twice (Stripe repeats its notices) is written once.</summary>
    public string Key { get; set; } = "";
    public string Name { get; set; } = "";
    /// <summary>Null for a visitor of the shop, and once the member deleted their account (the amount stays, without the person).</summary>
    public Guid? UserId { get; set; }
    /// <summary>The Stripe object it comes from: checkout session, invoice or subscription. For a refund: the sale it gives back (invoice or session).</summary>
    public string Source { get; set; } = "";
    /// <summary>For a refund: the Stripe payment it was made on.</summary>
    public string? Payment { get; set; }
    /// <summary>
    /// A refund Stripe told us about before the sale itself (its notices come in any order). Not counted until the sale is written;
    /// it stays so when the sale is older than these records.
    /// </summary>
    public bool Pending { get; set; }
    /// <summary>Real money (true) or Stripe's sandbox (false). The two are never added together, even after a change of key.</summary>
    public bool Live { get; set; }
    /// <summary>A tester, the team or a pro: set when the account goes, since nothing else would tell afterwards.</summary>
    public bool Internal { get; set; }
    public bool Shop { get; set; }
    /// <summary>monthly, six_months, yearly; null for the shop or when unknown.</summary>
    public string? Plan { get; set; }
    /// <summary>In cents, taxes included, as Stripe collected it.</summary>
    public long AmountCents { get; set; }
    public long TaxCents { get; set; }
    public DateTimeOffset At { get; set; } = DateTimeOffset.UtcNow;
}
