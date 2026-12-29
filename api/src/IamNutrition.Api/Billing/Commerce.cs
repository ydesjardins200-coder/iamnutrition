using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Stripe;
using Subscription = IamNutrition.Api.Data.Subscription;

namespace IamNutrition.Api.Billing;

/// <summary>
/// Writes the commercial facts (<see cref="CommerceEvent"/>). Payments come only from Stripe's signed notices, never from the
/// browser. Counting must not get in the way of paying: a fact already written is left alone.
/// </summary>
public static class Commerce
{
    /// <summary>Writes the fact once. True when it is new.</summary>
    private static async Task<bool> WriteAsync(AppDbContext db, CommerceEvent e, CancellationToken ct = default)
    {
        if (await db.CommerceEvents.AnyAsync(x => x.Key == e.Key, ct)) return false;
        db.CommerceEvents.Add(e);
        try { await db.SaveChangesAsync(ct); return true; }
        catch (DbUpdateException) { db.Entry(e).State = EntityState.Detached; return false; } // the same notice delivered twice at once
    }

    private static Task<Guid?> UserOfAsync(AppDbContext db, string? customerId, CancellationToken ct) => string.IsNullOrEmpty(customerId)
        ? Task.FromResult<Guid?>(null)
        : db.Subscriptions.AsNoTracking().Where(s => s.StripeCustomerId == customerId).Select(s => (Guid?)s.UserId).FirstOrDefaultAsync(ct);

    /// <summary>A payment page opened: Premium and the shop are two different journeys.</summary>
    public static Task StartedAsync(AppDbContext db, string sessionId, Guid? userId, bool shop, string? plan, DateTimeOffset at, CancellationToken ct = default) =>
        WriteAsync(db, new CommerceEvent
        {
            Key = $"{sessionId}:started", Source = sessionId, Name = shop ? CommerceEvent.ShopCheckout : CommerceEvent.PremiumCheckout,
            UserId = userId, Shop = shop, Plan = plan, At = at,
        }, ct);

    /// <summary>A paid invoice: a first payment, a renewal, a change of duration, or a one-click order.</summary>
    public static async Task InvoicePaidAsync(AppDbContext db, Invoice i, StripePrices prices, DateTimeOffset at, CancellationToken ct = default)
    {
        if (i.AmountPaid <= 0) return; // nothing collected (paid by a credit)
        var shop = i.Metadata is { } m && m.TryGetValue("kind", out var k) && k == "shop";
        var userId = await UserOfAsync(db, i.CustomerId, ct);
        if (!shop && userId is null) return; // a subscription that is not a member's
        await WriteAsync(db, new CommerceEvent
        {
            Key = $"{i.Id}:paid", Source = i.Id, UserId = userId, Shop = shop, Plan = shop ? null : PlanOf(i, prices),
            Name = shop ? CommerceEvent.ShopPurchase : i.BillingReason switch
            {
                "subscription_cycle" => CommerceEvent.Renewed,
                "subscription_update" => CommerceEvent.Changed,
                _ => CommerceEvent.PremiumPurchase,
            },
            AmountCents = i.AmountPaid, TaxCents = Math.Max(0, i.Total - (i.TotalExcludingTax ?? i.Total)), At = at,
        }, ct);
    }

    /// <summary>A shop order paid at the checkout (it has no invoice).</summary>
    public static async Task ShopPaidAsync(AppDbContext db, Stripe.Checkout.Session s, DateTimeOffset at, CancellationToken ct = default) =>
        await WriteAsync(db, new CommerceEvent
        {
            Key = $"{s.Id}:paid", Source = s.Id, Name = CommerceEvent.ShopPurchase, Shop = true, UserId = await UserOfAsync(db, s.CustomerId, ct),
            AmountCents = s.AmountTotal ?? 0, TaxCents = s.TotalDetails?.AmountTax ?? 0, At = at,
        }, ct);

    /// <summary>A card declined for a subscription: one line per attempt.</summary>
    public static async Task PaymentFailedAsync(AppDbContext db, Invoice i, StripePrices prices, DateTimeOffset at, CancellationToken ct = default)
    {
        if (await UserOfAsync(db, i.CustomerId, ct) is not { } userId) return;
        await WriteAsync(db, new CommerceEvent
        {
            Key = $"{i.Id}:failed:{i.AttemptCount}", Source = i.Id, Name = CommerceEvent.PaymentFailed, UserId = userId, Plan = PlanOf(i, prices), At = at,
        }, ct);
    }

    /// <summary>
    /// Brings the refunds of a payment in line with Stripe's total for it. Only the difference is written, so it can run any number
    /// of times, in any order: the notice repeats, a refund in several parts, a refund that fails afterwards.
    /// </summary>
    public static async Task RefundedAsync(AppDbContext db, IBillingGateway billing, string paymentId, DateTimeOffset at, CancellationToken ct = default)
    {
        if (await billing.SourceOfPaymentAsync(paymentId, ct) is not { } source) return;
        var paid = await db.CommerceEvents.AsNoTracking().FirstOrDefaultAsync(e => e.Key == source + ":paid", ct);
        if (paid is null) return; // a payment older than these counts
        var total = (await billing.PaymentAsync(paymentId, ct)).RefundedCents;
        var written = await db.CommerceEvents.AsNoTracking().Where(e => e.Source == paymentId && e.Name == CommerceEvent.Refund).Select(e => e.AmountCents).ToListAsync(ct);
        var change = total - written.Sum();
        if (change == 0) return;
        await WriteAsync(db, new CommerceEvent
        {
            Key = $"{paymentId}:refund:{written.Count + 1}", Source = paymentId, Name = CommerceEvent.Refund, UserId = paid.UserId, Shop = paid.Shop, Plan = paid.Plan,
            AmountCents = change, TaxCents = paid.AmountCents > 0 ? (long)Math.Round((decimal)change * paid.TaxCents / paid.AmountCents, MidpointRounding.AwayFromZero) : 0, At = at,
        }, ct);
    }

    /// <summary>What changed for a subscription between our last copy and Stripe's state: asked to stop, changed their mind, over.</summary>
    public static async Task SubscriptionChangedAsync(AppDbContext db, string? beforeId, string before, bool wasEnding, Subscription now, string? plan, CancellationToken ct = default)
    {
        if (now.StripeSubscriptionId is not { } id || beforeId != id) return; // a new subscription: its payment is the fact
        string? name = Subscription.IsOngoingStatus(before) && now.Status == "canceled" ? CommerceEvent.Expired
            : !now.IsOngoing ? null
            : !wasEnding && now.CancelAtPeriodEnd ? CommerceEvent.Cancelled
            : wasEnding && !now.CancelAtPeriodEnd ? CommerceEvent.Reactivated : null;
        if (name is null) return;
        var n = await db.CommerceEvents.CountAsync(e => e.Source == id && e.Name == name, ct);
        await WriteAsync(db, new CommerceEvent { Key = $"{id}:{name}:{n + 1}", Source = id, Name = name, UserId = now.UserId, Plan = plan, At = now.UpdatedAt }, ct);
    }

    private static string? PlanOf(Invoice i, StripePrices prices) =>
        i.Lines?.Data?.OrderByDescending(l => l.Amount).Select(l => prices.PlanFor(l.Pricing?.PriceDetails?.PriceId)).FirstOrDefault(p => p is not null);
}
