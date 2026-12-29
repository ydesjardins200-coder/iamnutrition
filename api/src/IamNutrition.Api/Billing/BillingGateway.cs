using Stripe;

namespace IamNutrition.Api.Billing;

/// <summary>One payment of a member (a Stripe charge), as shown in Admin › Membres.</summary>
public sealed record PaymentRow(string Id, DateTimeOffset At, long AmountCents, long RefundedCents, string Currency, string Status, string? Description, string? ReceiptUrl)
{
    /// <summary>After a refund that went through: what was asked with it and could not be done. The refund itself is never to be sent again.</summary>
    public string? Warning { get; init; }
}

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
    /// <summary>Ends the subscription now (and voids what is still unpaid), or at the end of the paid period.</summary>
    Task<Subscription> CancelAsync(string subscriptionId, bool now, CancellationToken ct = default);
    /// <summary>Undoes "cancel at the end of the period".</summary>
    Task<Subscription> ResumeAsync(string subscriptionId, CancellationToken ct = default);
    /// <summary>A subscription as it stands now in Stripe: notices can arrive late or out of order. Null when it is unknown there.</summary>
    Task<Subscription?> SubscriptionAsync(string subscriptionId, CancellationToken ct = default);
    /// <summary>The customer's subscriptions that Stripe can still charge for (see <see cref="Data.Subscription.IsOngoing"/>).</summary>
    Task<List<Subscription>> OngoingAsync(string customerId, CancellationToken ct = default);
    /// <summary>Every subscription of the customer that is not over, whatever its state: even one whose first payment is still awaited.</summary>
    Task<List<Subscription>> UnfinishedAsync(string customerId, CancellationToken ct = default);
    /// <summary>
    /// Closes every Premium payment page this customer left open, so that two of them can never both be paid. The shop's stay open.
    /// Throws when one of them could not be closed (a payment is going through): the caller must not go on.
    /// </summary>
    Task CloseOpenCheckoutsAsync(string customerId, CancellationToken ct = default);
    Task<Stripe.Checkout.Session> OpenCheckoutAsync(Stripe.Checkout.SessionCreateOptions options, CancellationToken ct = default);
    /// <summary>Voids every invoice of this customer that Stripe could still collect, even from a subscription already over.</summary>
    Task VoidUnpaidAsync(string customerId, CancellationToken ct = default);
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
        // The same request, sent again because its answer got lost: already paid back, said as it is rather than "cannot be refunded".
        var done = await new RefundService(stripe).ListAsync(new RefundListOptions { Charge = paymentId, Limit = 100 }, cancellationToken: ct);
        if (done.Data.Any(x => x.Metadata?.GetValueOrDefault("request") == requestKey && x.Status is not ("failed" or "canceled"))) return Row(charge);
        var left = charge.Amount - charge.AmountRefunded;
        if (charge.Status != "succeeded" || left <= 0) throw new BillingRuleException("Ce paiement ne peut plus être remboursé.");
        if (amountCents is { } a && (a <= 0 || a > left)) throw new BillingRuleException("Le montant dépasse ce qu'il reste à rembourser.");
        var refund = await new RefundService(stripe).CreateAsync(
            new RefundCreateOptions { Charge = paymentId, Amount = amountCents, Reason = "requested_by_customer", Metadata = new() { ["note"] = note, ["request"] = requestKey } },
            new RequestOptions { IdempotencyKey = $"refund-{requestKey}" }, ct);
        // Counted here, not read again: a failure of that reading would look like a failed refund.
        return Row(charge) with { RefundedCents = charge.AmountRefunded + refund.Amount };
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
        if (now)
        {
            // Ending a subscription does not stop Stripe from trying the card again for an invoice already due (seen in the sandbox
            // on 29 December 2026). Those are voided first, so that a retry of this call after a failure still finds them.
            await VoidAsync(new InvoiceListOptions { Subscription = subscriptionId, Status = "open", Limit = 100 }, ct);
        }
        return now
            ? await subs.CancelAsync(subscriptionId, cancellationToken: ct)
            : await subs.UpdateAsync(subscriptionId, new SubscriptionUpdateOptions { CancelAtPeriodEnd = true }, cancellationToken: ct);
    }

    public Task<Subscription> ResumeAsync(string subscriptionId, CancellationToken ct = default) =>
        new SubscriptionService(stripe).UpdateAsync(subscriptionId, new SubscriptionUpdateOptions { CancelAtPeriodEnd = false }, cancellationToken: ct);

    public async Task<Subscription?> SubscriptionAsync(string subscriptionId, CancellationToken ct = default)
    {
        try { return await new SubscriptionService(stripe).GetAsync(subscriptionId, cancellationToken: ct); }
        catch (StripeException e) when (e.HttpStatusCode == System.Net.HttpStatusCode.NotFound) { return null; }
    }

    /// <summary>Every page of a list, read to the end before anything is changed: acting while paging would skip rows.</summary>
    private static async Task<List<T>> AllAsync<T>(IAsyncEnumerable<T> pages, CancellationToken ct)
    {
        var all = new List<T>();
        try { await foreach (var x in pages.WithCancellation(ct)) all.Add(x); }
        // A customer this Stripe account does not know (created with the test key, before going live) has nothing to charge.
        catch (StripeException e) when (e.StripeError is { Code: "resource_missing", Param: "customer" }) { }
        return all;
    }

    public async Task<List<Subscription>> OngoingAsync(string customerId, CancellationToken ct = default) =>
        (await UnfinishedAsync(customerId, ct)).Where(s => Data.Subscription.IsOngoingStatus(s.Status)).ToList();

    // Without a status, Stripe lists every subscription except the canceled ones.
    public async Task<List<Subscription>> UnfinishedAsync(string customerId, CancellationToken ct = default) =>
        (await AllAsync(new SubscriptionService(stripe).ListAutoPagingAsync(new SubscriptionListOptions { Customer = customerId, Limit = 100 }, cancellationToken: ct), ct))
            .Where(s => s.Status is not ("canceled" or "incomplete_expired")).ToList();

    public async Task CloseOpenCheckoutsAsync(string customerId, CancellationToken ct = default)
    {
        var sessions = new Stripe.Checkout.SessionService(stripe);
        var open = await AllAsync(sessions.ListAutoPagingAsync(new Stripe.Checkout.SessionListOptions { Customer = customerId, Status = "open", Limit = 100 }, cancellationToken: ct), ct);
        foreach (var id in open.Where(s => s.Mode == "subscription").Select(s => s.Id).ToList())
        {
            try
            {
                // Marked first: a page we closed ourselves is not a payment the member gave up (no reminder).
                await sessions.UpdateAsync(id, new Stripe.Checkout.SessionUpdateOptions { Metadata = new() { [BillingEndpoints.Replaced] = "1" } }, cancellationToken: ct);
                await sessions.ExpireAsync(id, cancellationToken: ct);
            }
            catch (StripeException)
            {
                // Paid or expired in the meantime: fine, the caller reads the subscriptions after. Still open: it could be paid, so stop here.
                if ((await sessions.GetAsync(id, cancellationToken: ct)).Status == "open") throw;
            }
        }
    }

    public Task<Stripe.Checkout.Session> OpenCheckoutAsync(Stripe.Checkout.SessionCreateOptions options, CancellationToken ct = default) =>
        new Stripe.Checkout.SessionService(stripe).CreateAsync(options, cancellationToken: ct);

    public Task VoidUnpaidAsync(string customerId, CancellationToken ct = default) =>
        VoidAsync(new InvoiceListOptions { Customer = customerId, Status = "open", Limit = 100 }, ct);

    private async Task VoidAsync(InvoiceListOptions which, CancellationToken ct)
    {
        var invoices = new InvoiceService(stripe);
        foreach (var id in (await AllAsync(invoices.ListAutoPagingAsync(which, cancellationToken: ct), ct)).Select(i => i.Id).ToList())
            await invoices.VoidInvoiceAsync(id, cancellationToken: ct);
    }
}
