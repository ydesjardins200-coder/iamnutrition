using Stripe;

namespace IamNutrition.Api.Shop;

public sealed record QuickCard(string Brand, string Last4);

public sealed record QuickAddress(string Name, string Line1, string? Line2, string City, string? State, string PostalCode, string Country);

/// <summary>What Stripe keeps for a member after a first order: a card and a delivery address. We store neither.</summary>
public sealed record QuickProfile(string? PaymentMethodId, QuickCard? Card, QuickAddress? Shipping)
{
    public static readonly QuickProfile None = new(null, null, null);
}

public sealed record QuickOrder(string Id, string? Number, long TotalCents, string? ReceiptUrl);

public sealed record OrderLine(string Name, long Qty);

/// <summary>One past shop order of a member, read from Stripe (we keep no copy).</summary>
public sealed record OrderRow(string Id, DateTimeOffset At, long TotalCents, List<OrderLine> Lines, string? Number, string? ReceiptUrl, DateTimeOffset? ShippedAt = null);

/// <summary>
/// One paid shop order as the team needs it to ship (Admin › Commandes) and as the confirmation email shows it: read
/// from Stripe, never copied. ShippedAt and NoticeSent are notes we leave on Stripe's own record (metadata).
/// </summary>
public sealed record ShopOrder(string Id, DateTimeOffset At, string? Number, string? CustomerName, string? Email, QuickAddress? Shipping,
    List<OrderLine> Lines, long SubtotalCents, long ShippingCents, long TaxCents, long TotalCents, string? ReceiptUrl, DateTimeOffset? ShippedAt, bool NoticeSent);

/// <summary>The card was refused, or the bank asks the member to confirm: the order is cancelled, nothing is charged.</summary>
public sealed class PaymentDeclinedException(string message) : Exception(message);

/// <summary>The total Stripe computes is not the one the member confirmed (taxes or prices moved): nothing is charged.</summary>
public sealed class TotalChangedException : Exception;

/// <summary>
/// One-click purchase: what we ask Stripe, behind an interface so the rules around it (who, what price, what total)
/// are tested without calling Stripe. The real one is <see cref="StripeShopGateway"/>.
/// </summary>
public interface IShopGateway
{
    Task<QuickProfile> ProfileAsync(string customerId, CancellationToken ct = default);
    /// <summary>Taxes in cents for this cart delivered at this address (0 when Stripe Tax is off).</summary>
    Task<long> TaxAsync(QuickAddress to, PricedCart cart, bool automaticTax, CancellationToken ct = default);
    /// <summary>
    /// Charges the saved card. <paramref name="requestKey"/> makes a repeated request (double click, retry) charge
    /// only once. Throws <see cref="TotalChangedException"/> when Stripe's total is not <paramref name="expectedTotalCents"/>.
    /// </summary>
    Task<QuickOrder> ChargeAsync(string customerId, QuickProfile profile, PricedCart cart, bool automaticTax, long expectedTotalCents, string requestKey, CancellationToken ct = default);
    /// <summary>The member's paid shop orders, newest first: the ones paid at the checkout and the one-click ones.</summary>
    Task<List<OrderRow>> OrdersAsync(string customerId, CancellationToken ct = default);
    /// <summary>Every paid shop order, newest first, with what is needed to ship it (admin only).</summary>
    Task<List<ShopOrder>> AllOrdersAsync(int limit = 50, CancellationToken ct = default);
    /// <summary>One paid shop order by its Stripe id (a checkout session cs_… or a one-click invoice in_…); null if it is not one.</summary>
    Task<ShopOrder?> OrderAsync(string id, CancellationToken ct = default);
    /// <summary>Notes the shipping date on the order (null: not shipped after all).</summary>
    Task ShippedAsync(string id, DateTimeOffset? at, CancellationToken ct = default);
    /// <summary>Notes that the confirmation was emailed, so a repeated webhook does not send it twice.</summary>
    Task NoticeSentAsync(string id, CancellationToken ct = default);
}

public sealed class StripeShopGateway(IStripeClient stripe) : IShopGateway
{
    private const string Currency = "cad";

    public async Task<QuickProfile> ProfileAsync(string customerId, CancellationToken ct = default)
    {
        var customer = await new CustomerService(stripe).GetAsync(customerId, new CustomerGetOptions { Expand = ["invoice_settings.default_payment_method"] }, cancellationToken: ct);
        if (customer.Deleted == true) return QuickProfile.None;
        var pm = customer.InvoiceSettings?.DefaultPaymentMethod;
        if (pm?.Card is null)
            pm = (await new PaymentMethodService(stripe).ListAsync(new PaymentMethodListOptions { Customer = customerId, Type = "card", Limit = 1 }, cancellationToken: ct)).Data.FirstOrDefault();
        var card = pm?.Card is { } c ? new QuickCard(c.Brand ?? "carte", c.Last4 ?? "") : null;
        var a = customer.Shipping?.Address;
        var shipping = a is { Line1.Length: > 0, City.Length: > 0, PostalCode.Length: > 0, Country.Length: > 0 }
            ? new QuickAddress(customer.Shipping!.Name ?? customer.Name ?? "", a.Line1, string.IsNullOrWhiteSpace(a.Line2) ? null : a.Line2, a.City, a.State, a.PostalCode, a.Country)
            : null;
        return new QuickProfile(card is null ? null : pm!.Id, card, shipping);
    }

    private static AddressOptions Address(QuickAddress a) =>
        new() { Line1 = a.Line1, Line2 = a.Line2, City = a.City, State = a.State, PostalCode = a.PostalCode, Country = a.Country };

    public async Task<long> TaxAsync(QuickAddress to, PricedCart cart, bool automaticTax, CancellationToken ct = default)
    {
        if (!automaticTax) return 0;
        var calc = await new Stripe.Tax.CalculationService(stripe).CreateAsync(new Stripe.Tax.CalculationCreateOptions
        {
            Currency = Currency,
            CustomerDetails = new Stripe.Tax.CalculationCustomerDetailsOptions { Address = Address(to), AddressSource = "shipping" },
            LineItems = cart.Lines.Select(l => new Stripe.Tax.CalculationLineItemOptions { Amount = l.UnitPriceCents * l.Qty, Quantity = l.Qty, Reference = l.Id }).ToList(),
            ShippingCost = new Stripe.Tax.CalculationShippingCostOptions { Amount = cart.ShippingCents },
        }, cancellationToken: ct);
        return calc.TaxAmountExclusive;
    }

    public async Task<QuickOrder> ChargeAsync(string customerId, QuickProfile profile, PricedCart cart, bool automaticTax, long expectedTotalCents, string requestKey, CancellationToken ct = default)
    {
        if (profile.PaymentMethodId is null || profile.Shipping is null) throw new InvalidOperationException("Profil incomplet.");
        var invoices = new InvoiceService(stripe);
        // An invoice of its own (never the subscription's): the lines are attached to it, not left pending on the customer.
        var draft = await invoices.CreateAsync(new InvoiceCreateOptions
        {
            Customer = customerId,
            Currency = Currency,
            CollectionMethod = "charge_automatically",
            AutoAdvance = false,
            PendingInvoiceItemsBehavior = "exclude",
            DefaultPaymentMethod = profile.PaymentMethodId,
            Description = "Commande de la boutique I AM NUTRITION",
            AutomaticTax = new InvoiceAutomaticTaxOptions { Enabled = automaticTax },
            ShippingCost = new InvoiceShippingCostOptions
            {
                ShippingRateData = new InvoiceShippingCostShippingRateDataOptions
                {
                    Type = "fixed_amount",
                    DisplayName = cart.ShippingCents == 0 ? "Livraison gratuite" : "Livraison standard",
                    FixedAmount = new InvoiceShippingCostShippingRateDataFixedAmountOptions { Amount = cart.ShippingCents, Currency = Currency },
                },
            },
            ShippingDetails = new InvoiceShippingDetailsOptions { Name = profile.Shipping.Name, Address = Address(profile.Shipping) },
            Metadata = new Dictionary<string, string> { ["kind"] = "shop", ["source"] = "one-click" },
        }, new RequestOptions { IdempotencyKey = $"shop-invoice-{requestKey}" }, ct);

        var items = new InvoiceItemService(stripe);
        foreach (var l in cart.Lines)
            await items.CreateAsync(new InvoiceItemCreateOptions
            {
                Customer = customerId, Invoice = draft.Id, Currency = Currency,
                Amount = l.UnitPriceCents * l.Qty,
                Description = l.Qty > 1 ? $"{l.Name} × {l.Qty}" : l.Name,
                Metadata = new Dictionary<string, string> { ["productId"] = l.Id, ["qty"] = l.Qty.ToString() },
            }, new RequestOptions { IdempotencyKey = $"shop-item-{requestKey}-{l.Id}" }, ct);

        var invoice = await invoices.GetAsync(draft.Id, cancellationToken: ct);
        if (invoice.Status == "paid") return Order(invoice); // same request sent twice: charged once
        if (invoice.Status == "draft")
        {
            if (invoice.Total != expectedTotalCents)
            {
                await invoices.DeleteAsync(invoice.Id, cancellationToken: ct);
                throw new TotalChangedException();
            }
            invoice = await invoices.FinalizeInvoiceAsync(invoice.Id, new InvoiceFinalizeOptions { AutoAdvance = false }, cancellationToken: ct);
        }
        if (invoice.Status != "open") throw new PaymentDeclinedException("Cette commande ne peut plus être payée. Recommence.");
        try
        {
            invoice = await invoices.PayAsync(invoice.Id, new InvoicePayOptions { PaymentMethod = profile.PaymentMethodId, OffSession = true }, cancellationToken: ct);
        }
        catch (StripeException)
        {
            // Refused, the bank wants a confirmation we cannot show here, or the answer got lost: look at what Stripe kept.
            invoice = await invoices.GetAsync(invoice.Id, cancellationToken: ct);
        }
        if (invoice.Status != "paid")
        {
            // Cancel, so nothing stays owed and nothing is charged later.
            if (invoice.Status == "open") await invoices.VoidInvoiceAsync(invoice.Id, cancellationToken: ct);
            throw new PaymentDeclinedException("Ta carte n'a pas pu être débitée. Passe par la caisse pour la confirmer ou en choisir une autre.");
        }
        return Order(invoice);
    }

    private static QuickOrder Order(Invoice i) => new(i.Id, i.Number, i.Total, i.HostedInvoiceUrl);

    private static DateTimeOffset Utc(DateTime d) => new(DateTime.SpecifyKind(d, DateTimeKind.Utc));
    private static bool IsShop(Dictionary<string, string>? m) => m is not null && m.TryGetValue("kind", out var k) && k == "shop";

    public async Task<List<OrderRow>> OrdersAsync(string customerId, CancellationToken ct = default)
    {
        var rows = new List<OrderRow>();
        // Paid at the checkout: a session, its lines, and the receipt of its charge.
        var sessions = await new Stripe.Checkout.SessionService(stripe).ListAsync(new Stripe.Checkout.SessionListOptions
        {
            Customer = customerId, Status = "complete", Limit = 30, Expand = ["data.line_items", "data.payment_intent.latest_charge"],
        }, cancellationToken: ct);
        foreach (var s in sessions.Data.Where(s => s.Mode == "payment" && s.PaymentStatus == "paid" && IsShop(s.Metadata)))
            rows.Add(new OrderRow(s.Id, Utc(s.Created), s.AmountTotal ?? 0,
                s.LineItems?.Data.Select(l => new OrderLine(l.Description ?? "Produit", l.Quantity ?? 1)).ToList() ?? [],
                null, s.PaymentIntent?.LatestCharge?.ReceiptUrl, Shipped(s.PaymentIntent?.Metadata)));
        // One click: an invoice of its own, one line per product ("Nom × 2").
        var invoices = await new InvoiceService(stripe).ListAsync(new InvoiceListOptions { Customer = customerId, Status = "paid", Limit = 30 }, cancellationToken: ct);
        foreach (var i in invoices.Data.Where(i => IsShop(i.Metadata)))
            rows.Add(new OrderRow(i.Id, Utc(i.Created), i.Total,
                i.Lines?.Data.Select(l => new OrderLine(l.Description ?? "Produit", 1)).ToList() ?? [], // the quantity is already in the description
                i.Number, i.HostedInvoiceUrl, Shipped(i.Metadata)));
        return rows.OrderByDescending(r => r.At).ToList();
    }

    // ----- For the team (Admin › Commandes) and the confirmation email -----

    private const string ShippedKey = "expedie", NoticeKey = "avis";
    private static readonly string[] SessionExpand = ["line_items", "payment_intent.latest_charge"];

    private static QuickAddress? To(string? name, Address? a) => a is { Line1.Length: > 0 }
        ? new QuickAddress(name ?? "", a.Line1, string.IsNullOrWhiteSpace(a.Line2) ? null : a.Line2, a.City ?? "", a.State, a.PostalCode ?? "", a.Country ?? "") : null;
    private static DateTimeOffset? Shipped(Dictionary<string, string>? m) =>
        m is not null && m.TryGetValue(ShippedKey, out var v) && DateTimeOffset.TryParse(v, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.RoundtripKind, out var d) ? d : null;
    private static bool Noticed(Dictionary<string, string>? m) => m is not null && m.TryGetValue(NoticeKey, out var v) && v == "1";

    private static ShopOrder From(Stripe.Checkout.Session s)
    {
        var to = s.CollectedInformation?.ShippingDetails;
        return new ShopOrder(s.Id, Utc(s.Created), null, to?.Name ?? s.CustomerDetails?.Name, s.CustomerDetails?.Email, To(to?.Name ?? s.CustomerDetails?.Name, to?.Address),
            s.LineItems?.Data.Select(l => new OrderLine(l.Description ?? "Produit", l.Quantity ?? 1)).ToList() ?? [],
            s.AmountSubtotal ?? 0, s.TotalDetails?.AmountShipping ?? 0, s.TotalDetails?.AmountTax ?? 0, s.AmountTotal ?? 0,
            s.PaymentIntent?.LatestCharge?.ReceiptUrl, Shipped(s.PaymentIntent?.Metadata), Noticed(s.PaymentIntent?.Metadata));
    }

    private static ShopOrder From(Invoice i)
    {
        // One-click: the quantity is already in each line's description. The tax is what is left of the total.
        var lines = i.Lines?.Data ?? [];
        var subtotal = lines.Sum(l => l.Amount);
        var shipping = i.ShippingCost?.AmountSubtotal ?? 0;
        return new ShopOrder(i.Id, Utc(i.Created), i.Number, i.ShippingDetails?.Name ?? i.CustomerName, i.CustomerEmail, To(i.ShippingDetails?.Name ?? i.CustomerName, i.ShippingDetails?.Address),
            lines.Select(l => new OrderLine(l.Description ?? "Produit", 1)).ToList(),
            subtotal, shipping, Math.Max(0, i.Total - subtotal - shipping), i.Total, i.HostedInvoiceUrl, Shipped(i.Metadata), Noticed(i.Metadata));
    }

    private static bool Paid(Stripe.Checkout.Session s) => s.Mode == "payment" && s.PaymentStatus == "paid" && IsShop(s.Metadata);

    public async Task<List<ShopOrder>> AllOrdersAsync(int limit = 50, CancellationToken ct = default)
    {
        var sessions = await new Stripe.Checkout.SessionService(stripe).ListAsync(new Stripe.Checkout.SessionListOptions
        {
            Status = "complete", Limit = limit, Expand = ["data.line_items", "data.payment_intent.latest_charge"],
        }, cancellationToken: ct);
        var invoices = await new InvoiceService(stripe).ListAsync(new InvoiceListOptions { Status = "paid", Limit = 100 }, cancellationToken: ct);
        return sessions.Data.Where(Paid).Select(From)
            .Concat(invoices.Data.Where(i => IsShop(i.Metadata)).Select(From))
            .OrderByDescending(o => o.At).Take(limit).ToList();
    }

    public async Task<ShopOrder?> OrderAsync(string id, CancellationToken ct = default)
    {
        try
        {
            if (id.StartsWith("cs_", StringComparison.Ordinal))
            {
                var s = await new Stripe.Checkout.SessionService(stripe).GetAsync(id, new Stripe.Checkout.SessionGetOptions { Expand = [.. SessionExpand] }, cancellationToken: ct);
                return Paid(s) ? From(s) : null;
            }
            if (id.StartsWith("in_", StringComparison.Ordinal))
            {
                var i = await new InvoiceService(stripe).GetAsync(id, cancellationToken: ct);
                return i.Status == "paid" && IsShop(i.Metadata) ? From(i) : null;
            }
            return null;
        }
        catch (StripeException e) when (e.HttpStatusCode == System.Net.HttpStatusCode.NotFound) { return null; }
    }

    /// <summary>
    /// Writes one note on the order's own Stripe record (an empty value removes it): the payment of a checkout
    /// session (a payment stays editable once paid), or the one-click invoice.
    /// </summary>
    private async Task NoteAsync(string id, string key, string value, CancellationToken ct)
    {
        var meta = new Dictionary<string, string> { [key] = value };
        if (id.StartsWith("cs_", StringComparison.Ordinal))
        {
            var s = await new Stripe.Checkout.SessionService(stripe).GetAsync(id, cancellationToken: ct);
            if (s.PaymentIntentId is { } pi && Paid(s)) await new PaymentIntentService(stripe).UpdateAsync(pi, new PaymentIntentUpdateOptions { Metadata = meta }, cancellationToken: ct);
        }
        else if (id.StartsWith("in_", StringComparison.Ordinal))
            await new InvoiceService(stripe).UpdateAsync(id, new InvoiceUpdateOptions { Metadata = meta }, cancellationToken: ct);
    }

    public Task ShippedAsync(string id, DateTimeOffset? at, CancellationToken ct = default) =>
        NoteAsync(id, ShippedKey, at?.ToString("O", System.Globalization.CultureInfo.InvariantCulture) ?? "", ct);
    public Task NoticeSentAsync(string id, CancellationToken ct = default) => NoteAsync(id, NoticeKey, "1", ct);
}

/// <summary>
/// For the end-to-end tests and the demos, only when Stripe has no key (Shop:Gateway=Fake): every member who has
/// a customer row gets a test card and address, and "orders" charge nothing.
/// </summary>
public sealed class FakeShopGateway : IShopGateway
{
    private readonly HashSet<string> _keys = [];
    public Task<QuickProfile> ProfileAsync(string customerId, CancellationToken ct = default) =>
        Task.FromResult(new QuickProfile("pm_fake", new QuickCard("visa", "4242"), new QuickAddress("Julie Test", "123, rue Principale", null, "Montréal", "QC", "H2X 1Y4", "CA")));
    public Task<long> TaxAsync(QuickAddress to, PricedCart cart, bool automaticTax, CancellationToken ct = default) =>
        Task.FromResult((long)Math.Round((cart.SubtotalCents + cart.ShippingCents) * 0.14975m, MidpointRounding.AwayFromZero));
    public async Task<QuickOrder> ChargeAsync(string customerId, QuickProfile profile, PricedCart cart, bool automaticTax, long expectedTotalCents, string requestKey, CancellationToken ct = default)
    {
        var total = cart.SubtotalCents + cart.ShippingCents + await TaxAsync(profile.Shipping!, cart, automaticTax, ct);
        if (total != expectedTotalCents) throw new TotalChangedException();
        lock (_keys)
            if (_keys.Add(requestKey))
                _orders.Add((customerId, new OrderRow($"in_fake_{requestKey}", DateTimeOffset.UtcNow, total, cart.Lines.Select(l => new OrderLine(l.Name, l.Qty)).ToList(), "TEST-0001", null)));
        return new QuickOrder($"in_fake_{requestKey}", "TEST-0001", total, null);
    }
    private readonly List<(string Customer, OrderRow Row)> _orders = [];
    private readonly Dictionary<string, DateTimeOffset> _shipped = [];
    private readonly HashSet<string> _noticed = [];
    private ShopOrder Full(OrderRow r)
    {
        // What the fake charged: the same tax rule as TaxAsync, shipping read back from the total.
        var tax = (long)Math.Round(r.TotalCents - r.TotalCents / 1.14975m, MidpointRounding.AwayFromZero);
        return new ShopOrder(r.Id, r.At, r.Number, "Julie Test", "julie.test@exemple.com", new QuickAddress("Julie Test", "123, rue Principale", null, "Montréal", "QC", "H2X 1Y4", "CA"),
            r.Lines, r.TotalCents - tax, 0, tax, r.TotalCents, r.ReceiptUrl, _shipped.TryGetValue(r.Id, out var at) ? at : null, _noticed.Contains(r.Id));
    }
    public Task<List<ShopOrder>> AllOrdersAsync(int limit = 50, CancellationToken ct = default)
    {
        lock (_keys) return Task.FromResult(_orders.Select(o => Full(o.Row)).OrderByDescending(o => o.At).Take(limit).ToList());
    }
    public Task<ShopOrder?> OrderAsync(string id, CancellationToken ct = default)
    {
        lock (_keys) return Task.FromResult(_orders.Where(o => o.Row.Id == id).Select(o => Full(o.Row)).FirstOrDefault());
    }
    public Task ShippedAsync(string id, DateTimeOffset? at, CancellationToken ct = default)
    {
        lock (_keys) { if (at is { } d) _shipped[id] = d; else _shipped.Remove(id); }
        return Task.CompletedTask;
    }
    public Task NoticeSentAsync(string id, CancellationToken ct = default)
    {
        lock (_keys) _noticed.Add(id);
        return Task.CompletedTask;
    }
    public Task<List<OrderRow>> OrdersAsync(string customerId, CancellationToken ct = default)
    {
        lock (_keys) return Task.FromResult(_orders.Where(o => o.Customer == customerId).Select(o => o.Row with { ShippedAt = _shipped.TryGetValue(o.Row.Id, out var at) ? at : null }).OrderByDescending(r => r.At).ToList());
    }
}
