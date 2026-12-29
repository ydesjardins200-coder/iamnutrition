namespace IamNutrition.Api.Billing;

public sealed class StripeOptions
{
    public string SecretKey { get; set; } = "";
    public string WebhookSecret { get; set; } = "";
    /// <summary>
    /// Publishable key (pk_…, not a secret): lets the app show Stripe's payment page inside our own pages instead of
    /// redirecting. Optional: the site can also carry it (NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY). Without any, the hosted page is used.
    /// </summary>
    public string PublishableKey { get; set; } = "";
    /// <summary>The publishable key, only when it is of the same kind (test or live) as the secret key: a mixed pair cannot pay.</summary>
    public string? UsablePublishableKey =>
        IsConfigured && PublishableKey.StartsWith(IsTestMode ? "pk_test_" : "pk_live_", StringComparison.Ordinal) ? PublishableKey : null;
    /// <summary>Enables Stripe Tax (GST/QST). Requires Stripe Tax to be configured in the dashboard.</summary>
    public bool AutomaticTax { get; set; }
    public StripePrices Prices { get; set; } = new();

    public bool IsConfigured => !string.IsNullOrWhiteSpace(SecretKey);
    /// <summary>Real money. What was written in the other mode is never counted with it (<see cref="Data.CommerceEvent.Live"/>).</summary>
    public bool IsLive => SecretKey.StartsWith("sk_live_", StringComparison.Ordinal) || SecretKey.StartsWith("rk_live_", StringComparison.Ordinal);
    /// <summary>A Stripe test key (sandbox): no real money moves. Opens the test-only payment shortcuts (<see cref="ITestPayments"/>).</summary>
    public bool IsTestMode => SecretKey.StartsWith("sk_test_", StringComparison.Ordinal) || SecretKey.StartsWith("rk_test_", StringComparison.Ordinal);
}

public sealed class StripePrices
{
    /// <summary>1 month: $9.99</summary>
    public string Monthly { get; set; } = "";
    /// <summary>6 months: $49.99 (recurring every 6 months)</summary>
    public string SixMonths { get; set; } = "";
    /// <summary>12 months: $79.99</summary>
    public string Yearly { get; set; } = "";
    /// <summary>Prices in dollars, for the admin dashboard's monthly recurring revenue (the source of truth stays Stripe).</summary>
    public decimal MonthlyAmount { get; set; } = 9.99m;
    public decimal SixMonthsAmount { get; set; } = 49.99m;
    public decimal YearlyAmount { get; set; } = 79.99m;

    public string? ForPlan(string plan) => plan switch
    {
        "monthly" => Monthly,
        "six_months" => SixMonths,
        "yearly" => Yearly,
        _ => null,
    } is { Length: > 0 } id ? id : null;

    public string? PlanFor(string? priceId) =>
        priceId is null ? null
        : priceId == Monthly ? "monthly"
        : priceId == SixMonths ? "six_months"
        : priceId == Yearly ? "yearly"
        : null;
}
