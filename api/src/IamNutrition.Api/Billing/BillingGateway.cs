using Stripe;

namespace IamNutrition.Api.Billing;

/// <summary>One payment of a member (a Stripe charge), as shown in Admin › Membres.</summary>
public sealed record PaymentRow(string Id, DateTimeOffset At, long AmountCents, long RefundedCents, string Currency, string Status, string? Description, string? ReceiptUrl);

/// <summary>One invoice of a member, with the link to the page Stripe hosts.</summary>
public sealed record InvoiceRow(string Id, string? Number, DateTimeOffset At, long TotalCents, string Currency, string Status, string? Url, string? PdfUrl);

/// <summary>A payment that is not this member's, or an amount above what is left to refund.</summary>
public sealed class BillingRuleException(string message) : Exception(message);

/// <summary>
/// What the admin does in Stripe for a member, behind an interface so the rules around it (who, how much, the log)
/// are tested without calling Stripe. The real one is <see cref="StripeBillingGateway"/>.
/// </summary>
public interface IBillingGateway
{
    Task<List<PaymentRow>> PaymentsAsync(string customerId, CancellationToken ct = default);
    Task<List<InvoiceRow>> InvoicesAsync(string customerId, CancellationToken ct = default);
    /// <summary>
    /// Refunds a payment of this customer, in full (amount null) or in part. <paramref name="requestKey"/> makes a
    /// repeated request (double click, retry) refund only once.
    /// </summary>
    Task<PaymentRow> RefundAsync(string customerId, string paymentId, long? amountCents, string note, string requestKey, CancellationToken ct = default);
    /// <summary>One payment as it stands now in Stripe (how much was refunded).</summary>
    Task<PaymentRow> PaymentAsync(string paymentId, CancellationToken ct = default);
    /// <summary>What a payment paid: its invoice, or its checkout session when there is no invoice. Null when neither.</summary>
    Task<string?> SourceOfPaymentAsync(string paymentId, CancellationToken ct = default);
    /// <summary>Ends the subscription now, or at the end of the paid period.</summary>
    Task<Subscription> CancelAsync(string subscriptionId, bool now, CancellationToken ct = default);
    /// <summary>Undoes "cancel at the end of the period".</summary>
    Task<Subscription> ResumeAsync(string subscriptionId, CancellationToken ct = default);
}

public sealed class StripeBillingGateway(IStripeClient stripe) : IBillingGateway
{
    private static DateTimeOffset Utc(DateTime d) => new(DateTime.SpecifyKind(d, DateTimeKind.Utc));
    private static PaymentRow Row(Charge c) => new(c.Id, Utc(c.Created), c.Amount, c.AmountRefunded, c.Currency, c.Status, c.Description, c.ReceiptUrl);

    public async Task<List<PaymentRow>> PaymentsAsync(string customerId, CancellationToken ct = default) =>
        (await new ChargeService(stripe).ListAsync(new ChargeListOptions { Customer = customerId, Limit = 30 }, cancellationToken: ct)).Data.Select(Row).ToList();

    public async Task<List<InvoiceRow>> InvoicesAsync(string customerId, CancellationToken ct = default) =>
        (await new InvoiceService(stripe).ListAsync(new InvoiceListOptions { Customer = customerId, Limit = 30 }, cancellationToken: ct)).Data
            .Select(i => new InvoiceRow(i.Id, i.Number, Utc(i.Created), i.Total, i.Currency, i.Status, i.HostedInvoiceUrl, i.InvoicePdf)).ToList();

    public async Task<PaymentRow> RefundAsync(string customerId, string paymentId, long? amountCents, string note, string requestKey, CancellationToken ct = default)
    {
        var charges = new ChargeService(stripe);
        var charge = await charges.GetAsync(paymentId, cancellationToken: ct);
        // The id comes from the browser: never refund a payment that belongs to someone else.
        if (charge.CustomerId != customerId) throw new BillingRuleException("Ce paiement n'appartient pas à ce membre.");
        var left = charge.Amount - charge.AmountRefunded;
        if (charge.Status != "succeeded" || left <= 0) throw new BillingRuleException("Ce paiement ne peut plus être remboursé.");
        if (amountCents is { } a && (a <= 0 || a > left)) throw new BillingRuleException("Le montant dépasse ce qu'il reste à rembourser.");
        await new RefundService(stripe).CreateAsync(
            new RefundCreateOptions { Charge = paymentId, Amount = amountCents, Reason = "requested_by_customer", Metadata = new() { ["note"] = note } },
            new RequestOptions { IdempotencyKey = $"refund-{requestKey}" }, ct);
        return Row(await charges.GetAsync(paymentId, cancellationToken: ct));
    }

    public async Task<PaymentRow> PaymentAsync(string paymentId, CancellationToken ct = default) => Row(await new ChargeService(stripe).GetAsync(paymentId, cancellationToken: ct));

    // A charge no longer names its invoice: both are found through the payment intent.
    public async Task<string?> SourceOfPaymentAsync(string paymentId, CancellationToken ct = default)
    {
        if ((await new ChargeService(stripe).GetAsync(paymentId, cancellationToken: ct)).PaymentIntentId is not { Length: > 0 } intent) return null;
        var invoice = await new InvoicePaymentService(stripe).ListAsync(
            new InvoicePaymentListOptions { Payment = new() { Type = "payment_intent", PaymentIntent = intent }, Limit = 1 }, cancellationToken: ct);
        if (invoice.Data.FirstOrDefault()?.InvoiceId is { Length: > 0 } id) return id;
        var session = await new Stripe.Checkout.SessionService(stripe).ListAsync(new Stripe.Checkout.SessionListOptions { PaymentIntent = intent, Limit = 1 }, cancellationToken: ct);
        return session.Data.FirstOrDefault()?.Id;
    }

    public async Task<Subscription> CancelAsync(string subscriptionId, bool now, CancellationToken ct = default)
    {
        var subs = new SubscriptionService(stripe);
        return now
            ? await subs.CancelAsync(subscriptionId, cancellationToken: ct)
            : await subs.UpdateAsync(subscriptionId, new SubscriptionUpdateOptions { CancelAtPeriodEnd = true }, cancellationToken: ct);
    }

    public Task<Subscription> ResumeAsync(string subscriptionId, CancellationToken ct = default) =>
        new SubscriptionService(stripe).UpdateAsync(subscriptionId, new SubscriptionUpdateOptions { CancelAtPeriodEnd = false }, cancellationToken: ct);
}
