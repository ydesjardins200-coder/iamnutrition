using Stripe;

namespace IamNutrition.Api.Billing;

/// <summary>
/// Test mode only (the Stripe key is a test key, <see cref="StripeOptions.IsTestMode"/>): what lets the team try the
/// paid parts of the app without typing a card. Stripe's hosted payment page cannot be pre-filled, so these go
/// around it: Stripe's own test Visa (4242) is saved on the member's Stripe customer, with a test name and address.
/// With a live key the routes that call this answer 404: nothing here can touch a real payment.
/// </summary>
public interface ITestPayments
{
    /// <summary>Saves the test card as the customer's default card, with a test name and delivery address. Returns the card's id.</summary>
    Task<string> UseTestCardAsync(string customerId, CancellationToken ct = default);
    /// <summary>Starts a subscription paid with that card, right away.</summary>
    Task<Stripe.Subscription> SubscribeAsync(string customerId, string paymentMethodId, string priceId, Guid userId, bool automaticTax, CancellationToken ct = default);
}

public sealed class StripeTestPayments(IStripeClient stripe) : ITestPayments
{
    /// <summary>Stripe's test payment method for a Visa that always succeeds (card 4242 4242 4242 4242).</summary>
    public const string TestCard = "pm_card_visa";
    public const string TestName = "Testeur I AM";
    public static readonly QuickTestAddress TestAddress = new("123, rue du Test", "Montréal", "QC", "H2X 1Y4", "CA", "5145550100");

    public sealed record QuickTestAddress(string Line1, string City, string State, string PostalCode, string Country, string Phone);

    public async Task<string> UseTestCardAsync(string customerId, CancellationToken ct = default)
    {
        var methods = new PaymentMethodService(stripe);
        // One test card per customer, however many times the button is used.
        var pm = (await methods.ListAsync(new PaymentMethodListOptions { Customer = customerId, Type = "card", Limit = 20 }, cancellationToken: ct)).Data.FirstOrDefault(m => m.Card?.Last4 == "4242")
            ?? await methods.AttachAsync(TestCard, new PaymentMethodAttachOptions { Customer = customerId }, cancellationToken: ct);
        var address = new AddressOptions { Line1 = TestAddress.Line1, City = TestAddress.City, State = TestAddress.State, PostalCode = TestAddress.PostalCode, Country = TestAddress.Country };
        await new CustomerService(stripe).UpdateAsync(customerId, new CustomerUpdateOptions
        {
            Name = TestName,
            Address = address,
            Shipping = new ShippingOptions { Name = TestName, Phone = TestAddress.Phone, Address = address },
            InvoiceSettings = new CustomerInvoiceSettingsOptions { DefaultPaymentMethod = pm.Id },
        }, cancellationToken: ct);
        return pm.Id;
    }

    public Task<Stripe.Subscription> SubscribeAsync(string customerId, string paymentMethodId, string priceId, Guid userId, bool automaticTax, CancellationToken ct = default) =>
        new SubscriptionService(stripe).CreateAsync(new SubscriptionCreateOptions
        {
            Customer = customerId,
            Items = [new SubscriptionItemOptions { Price = priceId, Quantity = 1 }],
            DefaultPaymentMethod = paymentMethodId,
            PaymentBehavior = "error_if_incomplete", // paid now or not created at all
            OffSession = true,
            AutomaticTax = automaticTax ? new SubscriptionAutomaticTaxOptions { Enabled = true } : null,
            Metadata = new Dictionary<string, string> { ["userId"] = userId.ToString(), ["source"] = "test-button" },
        }, cancellationToken: ct);
}
