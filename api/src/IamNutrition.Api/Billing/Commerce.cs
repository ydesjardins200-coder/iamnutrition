using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Stripe;
using Subscription = IamNutrition.Api.Data.Subscription;

namespace IamNutrition.Api.Billing;

/// <summary>
/// Writes the commercial facts (<see cref="CommerceEvent"/>). Payments come only from Stripe's signed notices, never from the
/// browser. A fact already written is left alone; any other failure is thrown, so that Stripe sends its notice again.
/// </summary>
public static class Commerce
{
    /// <summary>The names that mean money came in.</summary>
    public static readonly string[] Sales = [CommerceEvent.PremiumPurchase, CommerceEvent.Renewed, CommerceEvent.Changed, CommerceEvent.ShopPurchase];

    /// <summary>Writes the fact once.</summary>
    private static async Task WriteAsync(AppDbContext db, CommerceEvent e, CancellationToken ct = default)
    {
        if (await db.CommerceEvents.AnyAsync(x => x.Key == e.Key, ct)) return;
        db.CommerceEvents.Add(e);
        try { await db.SaveChangesAsync(ct); }
        // The same notice delivered twice at once. Only that: a lost connection or a bad value must not pass for "already written".
        catch (DbUpdateException x) when (x.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation, ConstraintName: "IX_CommerceEvents_Key" })
        {
            db.Entry(e).State = EntityState.Detached;
        }
    }

    private static Task<Guid?> UserOfAsync(AppDbContext db, string? customerId, CancellationToken ct) => string.IsNullOrEmpty(customerId)
        ? Task.FromResult<Guid?>(null)
        : db.Subscriptions.AsNoTracking().Where(s => s.StripeCustomerId == customerId).Select(s => (Guid?)s.UserId).FirstOrDefaultAsync(ct);

    /// <summary>A payment page opened: Premium and the shop are two different journeys. Never stands in the way of the payment itself.</summary>
    public static async Task StartedAsync(AppDbContext db, string sessionId, bool live, Guid? userId, bool shop, string? plan, DateTimeOffset at, ILogger log, CancellationToken ct = default)
    {
        var e = new CommerceEvent
        {
            Key = $"{sessionId}:started", Source = sessionId, Live = live, Name = shop ? CommerceEvent.ShopCheckout : CommerceEvent.PremiumCheckout,
            UserId = userId, Shop = shop, Plan = plan, At = at,
        };
        try { await WriteAsync(db, e, ct); }
        catch (Exception x) when (x is DbUpdateException or NpgsqlException or InvalidOperationException)
        {
            db.Entry(e).State = EntityState.Detached;
            log.LogWarning("Ouverture de paiement non comptée : {Error}", x.GetType().Name);
        }
    }

    internal static bool IsShop(Invoice i) => i.Metadata is { } m && m.TryGetValue("kind", out var k) && k == "shop";
    /// <summary>Said by the invoice itself. An invoice made by hand in Stripe's dashboard is neither Premium nor the shop.</summary>
    internal static bool IsSubscription(Invoice i) =>
        !string.IsNullOrEmpty(i.Parent?.SubscriptionDetails?.SubscriptionId) || i.BillingReason?.StartsWith("subscription", StringComparison.Ordinal) == true;

    /// <summary>A paid invoice: a first payment, a renewal, a change of duration, or a one-click order. False: try again later.</summary>
    public static async Task<bool> InvoicePaidAsync(AppDbContext db, Invoice i, StripePrices prices, DateTimeOffset at, CancellationToken ct = default)
    {
        var shop = IsShop(i);
        if (i.AmountPaid <= 0 || (!shop && !IsSubscription(i))) return true; // nothing collected (paid by a credit), or not ours
        var userId = await UserOfAsync(db, i.CustomerId, ct);
        if (!shop && userId is null) return true; // a subscription that is not a member's
        return await SaleAsync(db, new CommerceEvent
        {
            Key = $"{i.Id}:paid", Source = i.Id, Live = i.Livemode, UserId = userId, Shop = shop, Plan = shop ? null : PlanOf(i, prices),
            Name = shop ? CommerceEvent.ShopPurchase : i.BillingReason switch
            {
                "subscription_create" => CommerceEvent.PremiumPurchase,
                "subscription_cycle" => CommerceEvent.Renewed,
                _ => CommerceEvent.Changed, // charged between two periods
            },
            AmountCents = i.AmountPaid, TaxCents = Math.Max(0, i.Total - (i.TotalExcludingTax ?? i.Total)), At = at,
        }, ct);
    }

    /// <summary>A shop order paid at the checkout (it has no invoice). False: try again later.</summary>
    public static async Task<bool> ShopPaidAsync(AppDbContext db, Stripe.Checkout.Session s, DateTimeOffset at, CancellationToken ct = default) =>
        await SaleAsync(db, new CommerceEvent
        {
            Key = $"{s.Id}:paid", Source = s.Id, Live = s.Livemode, Name = CommerceEvent.ShopPurchase, Shop = true, UserId = await UserOfAsync(db, s.CustomerId, ct),
            AmountCents = s.AmountTotal ?? 0, TaxCents = s.TotalDetails?.AmountTax ?? 0, At = at,
        }, ct);

    /// <summary>Writes a sale, then gives it the refunds that were told before it.</summary>
    private static async Task<bool> SaleAsync(AppDbContext db, CommerceEvent sale, CancellationToken ct)
    {
        await using var turn = await MemberLock.TakeSaleAsync(db, sale.Source, ct);
        if (turn is null) return false;
        await WriteAsync(db, sale, ct);
        await SettleAsync(db, sale.Source, ct);
        return true;
    }

    /// <summary>The payments of a sale that already have a refund on record: told before the sale, their commission is still to be taken back.</summary>
    public static Task<List<string>> RefundedPaymentsAsync(AppDbContext db, string source, CancellationToken ct = default) =>
        db.CommerceEvents.AsNoTracking().Where(e => e.Source == source && e.Name == CommerceEvent.Refund && e.Payment != null).Select(e => e.Payment!).Distinct().ToListAsync(ct);

    /// <summary>A card declined, for a subscription or a one-click order: one line per attempt.</summary>
    public static async Task PaymentFailedAsync(AppDbContext db, Invoice i, StripePrices prices, DateTimeOffset at, CancellationToken ct = default)
    {
        var shop = IsShop(i);
        if (!shop && !IsSubscription(i)) return;
        var userId = await UserOfAsync(db, i.CustomerId, ct);
        if (!shop && userId is null) return;
        await WriteAsync(db, new CommerceEvent
        {
            Key = $"{i.Id}:failed:{i.AttemptCount}", Source = i.Id, Live = i.Livemode, Name = CommerceEvent.PaymentFailed, UserId = userId, Shop = shop, Plan = shop ? null : PlanOf(i, prices), At = at,
        }, ct);
    }

    /// <summary>
    /// Brings the refunds of a payment in line with Stripe's total for it. Only the difference is written, so it can run any number
    /// of times, in any order: a notice repeated, two at once, a refund in several parts, one that fails afterwards, or one that
    /// comes before the sale. False: try again later.
    /// </summary>
    public static async Task<bool> RefundedAsync(AppDbContext db, IBillingGateway billing, string paymentId, bool live, DateTimeOffset at, CancellationToken ct = default)
    {
        if (await billing.SourceOfPaymentAsync(paymentId, ct) is not { } source) return true; // paid for nothing of ours
        await using var turn = await MemberLock.TakeSaleAsync(db, source, ct);
        if (turn is null) return false;
        // Stripe's total is read in the turn: of two notices at once, the last to write is the last to have read.
        var total = (await billing.PaymentAsync(paymentId, ct)).RefundedCents;
        var written = await db.CommerceEvents.AsNoTracking().Where(e => e.Payment == paymentId && e.Name == CommerceEvent.Refund).Select(e => e.AmountCents).ToListAsync(ct);
        if (total != written.Sum())
            await WriteAsync(db, new CommerceEvent
            {
                Key = $"{paymentId}:refund:{written.Count + 1}", Source = source, Payment = paymentId, Live = live, Name = CommerceEvent.Refund,
                AmountCents = total - written.Sum(), Pending = true, At = at,
            }, ct);
        await SettleAsync(db, source, ct);
        return true;
    }

    /// <summary>
    /// Copies onto the refunds of a sale what only the sale knows: whose, which journey, and the tax in it. The tax of each line is the
    /// difference between two rounded totals, so a sale given back in ten parts gives back exactly its tax.
    /// </summary>
    private static async Task SettleAsync(AppDbContext db, string source, CancellationToken ct)
    {
        var sale = await db.CommerceEvents.AsNoTracking().FirstOrDefaultAsync(e => e.Key == source + ":paid", ct);
        if (sale is null) return;
        long given = 0, tax = 0;
        foreach (var r in (await db.CommerceEvents.Where(e => e.Source == source && e.Name == CommerceEvent.Refund).ToListAsync(ct)).OrderBy(e => e.Payment, StringComparer.Ordinal).ThenBy(e => e.Key.Length).ThenBy(e => e.Key, StringComparer.Ordinal))
        {
            given += r.AmountCents;
            var due = sale.AmountCents > 0 ? (long)Math.Round((decimal)given * sale.TaxCents / sale.AmountCents, MidpointRounding.AwayFromZero) : 0;
            (r.UserId, r.Shop, r.Plan, r.Internal, r.Pending, r.TaxCents) = (sale.UserId, sale.Shop, sale.Plan, sale.Internal, false, due - tax);
            tax = due;
        }
        await db.SaveChangesAsync(ct);
    }

    /// <summary>
    /// What changed for a subscription between our last copy and Stripe's state: asked to stop, changed their mind, over. Added to the
    /// same save as the new state, in the member's turn: one is never written without the other.
    /// </summary>
    public static async Task AddChangeAsync(AppDbContext db, string? beforeId, string before, bool wasEnding, Subscription now, string? plan)
    {
        if (now.StripeSubscriptionId is not { } id || beforeId != id) return; // a new subscription: its payment is the fact
        string? name = Subscription.IsOngoingStatus(before) && now.Status == "canceled" ? CommerceEvent.Expired
            : !now.IsOngoing ? null
            : !wasEnding && now.CancelAtPeriodEnd ? CommerceEvent.Cancelled
            : wasEnding && !now.CancelAtPeriodEnd ? CommerceEvent.Reactivated : null;
        if (name is null) return;
        // An account being deleted ends its subscription without the prices at hand: the plan is the one last paid for.
        plan ??= await db.CommerceEvents.AsNoTracking().Where(e => e.UserId == now.UserId && !e.Shop && e.Plan != null && Sales.Contains(e.Name)).OrderByDescending(e => e.At).Select(e => e.Plan).FirstOrDefaultAsync();
        var n = await db.CommerceEvents.CountAsync(e => e.Source == id && e.Name == name);
        db.CommerceEvents.Add(new CommerceEvent { Key = $"{id}:{name}:{n + 1}", Source = id, Live = now.LiveMode, Name = name, UserId = now.UserId, Plan = plan, At = now.UpdatedAt });
    }

    private static string? PlanOf(Invoice i, StripePrices prices) =>
        i.Lines?.Data?.OrderByDescending(l => l.Amount).Select(l => prices.PlanFor(l.Pricing?.PriceDetails?.PriceId)).FirstOrDefault(p => p is not null);
}
