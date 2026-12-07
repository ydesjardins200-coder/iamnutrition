namespace IamNutrition.Api.Billing;

public sealed class StripeOptions
{
    public string SecretKey { get; set; } = "";
    public string WebhookSecret { get; set; } = "";
    /// <summary>Enables Stripe Tax (GST/QST). Requires Stripe Tax to be configured in the dashboard.</summary>
    public bool AutomaticTax { get; set; }
    public StripePrices Prices { get; set; } = new();

    public bool IsConfigured => !string.IsNullOrWhiteSpace(SecretKey);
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
