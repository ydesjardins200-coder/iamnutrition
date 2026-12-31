using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Stripe;
using Stripe.Checkout;
using Subscription = IamNutrition.Api.Data.Subscription;

namespace IamNutrition.Api.Billing;

public static class BillingEndpoints
{
    /// <summary>
    /// Elements: our own payment page, Stripe only draws the card fields in it. Embedded: Stripe's whole page inside ours
    /// (kept for a site not yet updated). Both answer with a client secret instead of a URL (no redirect).
    /// </summary>
    public sealed record CheckoutRequest(string Plan, bool Embedded = false, bool Elements = false);
    public sealed record UrlResponse(string Url);
    /// <summary>Url for the page hosted by Stripe, ClientSecret for a payment shown inside our pages: one or the other.</summary>
    public sealed record CheckoutResponse(string? Url, string? ClientSecret);
    public sealed record BillingConfig(string? PublishableKey, bool TestMode);
    /// <summary>
    /// TestMode: the Stripe key is a test key, the app may show the test-card shortcuts.
    /// NeedsPayment: the last payment was declined; the member updates their card in the portal instead of subscribing again.
    /// </summary>
    public sealed record BillingStatus(bool Premium, string Status, string? Plan, DateTimeOffset? CurrentPeriodEnd, bool CancelAtPeriodEnd, bool TestMode = false, bool NeedsPayment = false);

    public static void MapBilling(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/billing").WithTags("Billing");

        g.MapGet("/status", async (HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, TimeProvider clock) =>
        {
            var userId = http.User.UserId();
            var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId);
            return Status(sub, opt.Value, clock.GetUtcNow());
        }).RequireAuthorization();

        // What the browser needs to show Stripe's payment page inside the app (nothing secret here).
        g.MapGet("/config", (IOptions<StripeOptions> opt) => new BillingConfig(opt.Value.UsablePublishableKey, opt.Value.IsTestMode)).AllowAnonymous();

        g.MapPost("/checkout", async (CheckoutRequest req, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IConfiguration config, IStripeClient stripe, IBillingGateway billing, TimeProvider clock, ILoggerFactory lf, CancellationToken ct) =>
        {
            var o = opt.Value;
            var priceId = o.Prices.ForPlan(req.Plan);
            if (priceId is null) return Results.Problem("Forfait inconnu ou non configuré.", statusCode: 400);

            var userId = http.User.UserId();
            // In the member's turn from the first check to the new page: of two requests at once, the second closes the page of the first.
            return await MemberLock.RunAsync(db, userId, async () =>
            {
                if (!await db.Users.AnyAsync(u => u.Id == userId, ct)) return Results.Unauthorized(); // deleted while waiting
                var sub = await GetOrCreateCustomerAsync(db, stripe, userId, http.User.Identity?.Name);
                try
                {
                    // The pages left open are closed first, then Stripe is asked: a payment finished in another tab is seen here.
                    await billing.CloseOpenCheckoutsAsync(sub.StripeCustomerId, ct);
                    if (await AlreadySubscribedAsync(db, billing, sub, ct) is { } refused) return refused;
                }
                catch (StripeException) { return Results.Problem("Un paiement est peut-être déjà en cours. Attends une minute, puis réessaie.", statusCode: 502); }

                var webUrl = WebUrl(config);
                var inPage = req.Elements || req.Embedded;
                var session = await billing.OpenCheckoutAsync(new SessionCreateOptions
                {
                    Mode = "subscription",
                    Customer = sub.StripeCustomerId,
                    ClientReferenceId = userId.ToString(),
                    LineItems = [new() { Price = priceId, Quantity = 1 }],
                    // Inside our page: one return address. Hosted by Stripe: where to come back after paying, or giving up.
                    UiMode = UiMode(req.Elements, req.Embedded),
                    ReturnUrl = inPage ? $"{webUrl}/app/abonnement?succes=1&session_id={{CHECKOUT_SESSION_ID}}" : null,
                    SuccessUrl = inPage ? null : $"{webUrl}/app/abonnement?succes=1&session_id={{CHECKOUT_SESSION_ID}}",
                    CancelUrl = inPage ? null : $"{webUrl}/tarifs?annule=1",
                    Locale = "fr-CA",
                    AutomaticTax = o.AutomaticTax ? new SessionAutomaticTaxOptions { Enabled = true } : null,
                    CustomerUpdate = o.AutomaticTax ? new SessionCustomerUpdateOptions { Address = "auto" } : null,
                    BillingAddressCollection = o.AutomaticTax ? "required" : null,
                    // Which duration was chosen: read back if this payment is left unfinished (the reminder leads to the same one).
                    Metadata = new Dictionary<string, string> { ["plan"] = req.Plan },
                    SubscriptionData = new SessionSubscriptionDataOptions
                    {
                        Metadata = new Dictionary<string, string> { ["userId"] = userId.ToString() },
                    },
                }, ct);
                await Commerce.StartedAsync(db, session.Id, session.Livemode, userId, shop: false, req.Plan, clock.GetUtcNow(), lf.CreateLogger("Billing.Commerce"), ct);
                return Results.Ok(new CheckoutResponse(session.Url, session.ClientSecret));
            }, ct);
        }).RequireAuthorization();

        g.MapPost("/portal", async (HttpContext http, AppDbContext db, IConfiguration config, IStripeClient stripe) =>
        {
            var userId = http.User.UserId();
            var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId);
            if (sub is null) return Results.Problem("Aucun abonnement.", statusCode: 404);
            var session = await new Stripe.BillingPortal.SessionService(stripe).CreateAsync(new Stripe.BillingPortal.SessionCreateOptions
            {
                Customer = sub.StripeCustomerId,
                ReturnUrl = $"{WebUrl(config)}/app/abonnement",
                Locale = "fr-CA",
            });
            return Results.Ok(new UrlResponse(session.Url));
        }).RequireAuthorization();

        g.MapPost("/webhook", HandleWebhookAsync).AllowAnonymous().ExcludeFromDescription();

        // ----- Test mode only (Stripe test key): the paid parts of the app without typing a card. 404 with a live key. -----
        var t = g.MapGroup("/test").RequireAuthorization();

        // Stripe's test Visa (4242) and a test delivery address on the member's Stripe customer: the one-click purchase works right away.
        t.MapPost("/card", async (HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IStripeClient stripe, ITestPayments test, CancellationToken ct) =>
        {
            if (!opt.Value.IsTestMode) return Results.NotFound();
            try
            {
                var sub = await GetOrCreateCustomerAsync(db, stripe, http.User.UserId(), http.User.Identity?.Name);
                await test.UseTestCardAsync(sub.StripeCustomerId, ct);
                return Results.NoContent();
            }
            catch (StripeException) { return Results.Problem("Stripe n'a pas accepté la carte de test. Réessaie dans un instant.", statusCode: 502); }
        });

        // Premium in one touch, paid with the test card (no hosted payment page).
        t.MapPost("/subscribe", async (CheckoutRequest req, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IStripeClient stripe, IBillingGateway billing, ITestPayments test, TimeProvider clock, CancellationToken ct) =>
        {
            var o = opt.Value;
            if (!o.IsTestMode) return Results.NotFound();
            var priceId = o.Prices.ForPlan(req.Plan);
            if (priceId is null) return Results.Problem("Forfait inconnu ou non configuré.", statusCode: 400);
            var userId = http.User.UserId();
            return await MemberLock.RunAsync(db, userId, async () =>
            {
                if (!await db.Users.AnyAsync(u => u.Id == userId, ct)) return Results.Unauthorized();
                try
                {
                    var sub = await GetOrCreateCustomerAsync(db, stripe, userId, http.User.Identity?.Name);
                    await billing.CloseOpenCheckoutsAsync(sub.StripeCustomerId, ct);
                    if (await AlreadySubscribedAsync(db, billing, sub, ct) is { } refused) return refused;
                    var card = await test.UseTestCardAsync(sub.StripeCustomerId, ct);
                    // The webhook brings the same state a moment later; copying it now shows Premium without waiting.
                    await SyncAsync(db, await test.SubscribeAsync(sub.StripeCustomerId, card, priceId, userId, o.AutomaticTax, ct));
                }
                catch (StripeException) { return Results.Problem("Stripe n'a pas pu créer l'abonnement de test. Réessaie dans un instant.", statusCode: 502); }
                return Results.Ok(Status(await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId), o, clock.GetUtcNow()));
            }, ct);
        });
    }

    private static BillingStatus Status(Subscription? sub, StripeOptions o, DateTimeOffset now) => sub is null
        ? new BillingStatus(false, "none", null, null, false, o.IsTestMode)
        : new BillingStatus(sub.IsPremium(now), sub.Status, o.Prices.PlanFor(sub.StripePriceId), sub.CurrentPeriodEnd, sub.CancelAtPeriodEnd, o.IsTestMode, sub.NeedsPayment);

    /// <summary>
    /// 409 when Stripe can still charge this member for a subscription, in good standing or not. Stripe itself is asked, not only
    /// our copy: a notice may not have arrived yet. After a declined payment, a second subscription would mean two charges.
    /// </summary>
    internal static async Task<IResult?> AlreadySubscribedAsync(AppDbContext db, IBillingGateway billing, Subscription sub, CancellationToken ct)
    {
        var ongoing = await billing.OngoingAsync(sub.StripeCustomerId, ct);
        // The one in good standing first, if there are several.
        if (ongoing.OrderBy(s => Subscription.IsUnpaid(s.Status)).FirstOrDefault() is not { } live) return null;
        await SyncAsync(db, live);
        return Subscription.IsUnpaid(live.Status)
            ? Results.Problem("Ton dernier paiement n'a pas fonctionné. Mets ta carte à jour dans Abonnement : ton forfait reprend, sans payer deux fois.", statusCode: 409)
            : Results.Problem("Tu as déjà un abonnement actif. Tu peux le gérer dans Abonnement.", statusCode: 409);
    }

    /// <summary>Checkout Session ui_mode for the full payment page shown inside our own page.</summary>
    internal const string EmbeddedPage = "embedded_page";
    /// <summary>Checkout Session ui_mode for our own payment page, built with Stripe's Elements (card fields, wallets, address).</summary>
    internal const string ElementsPage = "elements";
    /// <summary>Metadata of a checkout session we closed because the member opened another one.</summary>
    internal const string Replaced = "replaced";

    /// <summary>The ui_mode of a session: our own page first, then Stripe's page inside ours, else the page hosted by Stripe (null).</summary>
    public static string? UiMode(bool elements, bool embedded) => elements ? ElementsPage : embedded ? EmbeddedPage : null;

    private static string WebUrl(IConfiguration config) => (config["App:WebUrl"] ?? "http://localhost:3000").TrimEnd('/');

    internal static async Task<Subscription> GetOrCreateCustomerAsync(AppDbContext db, IStripeClient stripe, Guid userId, string? email)
    {
        var sub = await db.Subscriptions.FirstOrDefaultAsync(s => s.UserId == userId);
        if (sub is not null) return sub;
        var customer = await new CustomerService(stripe).CreateAsync(new CustomerCreateOptions
        {
            Email = email,
            PreferredLocales = ["fr-CA", "en-CA"],
            Metadata = new Dictionary<string, string> { ["userId"] = userId.ToString() },
        });
        sub = new Subscription { UserId = userId, StripeCustomerId = customer.Id, LiveMode = customer.Livemode };
        db.Subscriptions.Add(sub);
        await db.SaveChangesAsync();
        return sub;
    }

    internal static async Task<IResult> HandleWebhookAsync(HttpRequest request, AppDbContext db, IOptions<StripeOptions> opt, IStripeClient stripe, ILoggerFactory lf,
        IamNutrition.Api.Shop.IShopGateway shopGateway, IamNutrition.Api.Email.IEmailService email, IOptions<IamNutrition.Api.Shop.ShopOptions> shop, IConfiguration config,
        IOptions<IamNutrition.Api.Email.EmailOptions> mail, Microsoft.AspNetCore.DataProtection.IDataProtectionProvider dp, TimeProvider clock, IBillingGateway billing)
    {
        // A paid shop order: the confirmation to the buyer and the notice to the team, once (see ShopOrders). In the sale's turn: of two
        // notices at once, the second sees that the first was sent. False when the turn did not come: Stripe sends the notice again.
        async Task<bool> NotifyShopAsync(string id)
        {
            await using var turn = await MemberLock.TakeSaleAsync(db, id);
            if (turn is null) return false;
            await IamNutrition.Api.Shop.ShopOrders.NotifyPaidAsync(id, shopGateway, email, shop.Value, WebUrl(config), lf.CreateLogger("Shop.Orders"));
            return true;
        }
        // A refund can be told before the sale: the commission just written then follows it at once.
        async Task TakeBackAsync(string sale)
        {
            foreach (var payment in await Commerce.RefundedPaymentsAsync(db, sale)) await IamNutrition.Api.Endpoints.ReferralEndpoints.SyncRefundAsync(db, billing, payment, clock);
        }
        var log = lf.CreateLogger("Billing.Webhook");
        if (string.IsNullOrWhiteSpace(opt.Value.WebhookSecret))
        {
            log.LogError("Stripe:WebhookSecret non configuré");
            return Results.StatusCode(503);
        }
        var json = await new StreamReader(request.Body).ReadToEndAsync();
        Event evt;
        try
        {
            evt = EventUtility.ConstructEvent(json, request.Headers["Stripe-Signature"], opt.Value.WebhookSecret, throwOnApiVersionMismatch: false);
        }
        catch (Exception ex) when (ex is StripeException or ArgumentException or FormatException or System.Text.Json.JsonException)
        {
            log.LogWarning("Webhook Stripe rejeté : {Message}", ex.Message);
            return Results.BadRequest();
        }

        switch (evt.Type)
        {
            case EventTypes.CheckoutSessionCompleted when evt.Data.Object is Session { SubscriptionId: { } subId } done:
                if (!await FollowAsync(db, billing, subId, done.CustomerId, done.ClientReferenceId, null, opt.Value.Prices, log)) return Results.StatusCode(503);
                break;
            // Commission of the pro who referred this member (Admin › Ristournes): subscription invoices and one-click orders…
            case EventTypes.InvoicePaid when evt.Data.Object is Invoice inv:
                if (!await Commerce.InvoicePaidAsync(db, inv, opt.Value.Prices, evt.Created)) return Results.StatusCode(503);
                var order = Commerce.IsShop(inv);
                // An invoice made by hand in Stripe is neither: no commission on it.
                if (order || Commerce.IsSubscription(inv))
                {
                    await IamNutrition.Api.Endpoints.ReferralEndpoints.RecordAsync(db, inv.CustomerId, order ? ReferralKind.Shop : ReferralKind.Subscription, inv.Id, inv.Subtotal, evt.Created, inv.Parent?.SubscriptionDetails?.SubscriptionId);
                    await TakeBackAsync(inv.Id);
                }
                if (order && !await NotifyShopAsync(inv.Id)) return Results.StatusCode(503);
                break;
            // …and shop orders paid at the checkout (no invoice for those).
            case EventTypes.CheckoutSessionCompleted when evt.Data.Object is Session { Mode: "payment", PaymentStatus: "paid" } shopSession
                && shopSession.Metadata is { } sm && sm.TryGetValue("kind", out var sk) && sk == "shop":
                if (!await Commerce.ShopPaidAsync(db, shopSession, evt.Created)) return Results.StatusCode(503);
                await IamNutrition.Api.Endpoints.ReferralEndpoints.RecordAsync(db, shopSession.CustomerId, ReferralKind.Shop, shopSession.Id, shopSession.AmountSubtotal ?? 0, evt.Created);
                await TakeBackAsync(shopSession.Id);
                if (!await NotifyShopAsync(shopSession.Id)) return Results.StatusCode(503);
                break;
            case EventTypes.InvoicePaymentFailed when evt.Data.Object is Invoice declined:
                await Commerce.PaymentFailedAsync(db, declined, opt.Value.Prices, evt.Created);
                break;
            // A payment refunded, in full or in part, here or in Stripe's dashboard (or a refund that failed after all): the commission follows.
            case EventTypes.ChargeRefunded when evt.Data.Object is Charge charge:
                await IamNutrition.Api.Endpoints.ReferralEndpoints.SyncRefundAsync(db, billing, charge.Id, clock);
                if (!await Commerce.RefundedAsync(db, billing, charge.Id, evt.Livemode, evt.Created)) return Results.StatusCode(503);
                break;
            case EventTypes.RefundUpdated or EventTypes.RefundFailed when evt.Data.Object is Refund { ChargeId: { Length: > 0 } refunded }:
                await IamNutrition.Api.Endpoints.ReferralEndpoints.SyncRefundAsync(db, billing, refunded, clock);
                if (!await Commerce.RefundedAsync(db, billing, refunded, evt.Livemode, evt.Created)) return Results.StatusCode(503);
                break;
            // A payment page or a checkout opened by a member and left: one reminder (see EmailReminders; off until emails are set up).
            case EventTypes.CheckoutSessionExpired when evt.Data.Object is Session expired:
                await IamNutrition.Api.Email.EmailReminders.AbandonedAsync(expired, db, shopGateway, email, mail.Value, dp, opt.Value, WebUrl(config), clock, lf.CreateLogger("Email.Reminders"));
                break;
            case EventTypes.CustomerSubscriptionCreated:
            case EventTypes.CustomerSubscriptionUpdated:
            case EventTypes.CustomerSubscriptionDeleted:
            case EventTypes.CustomerSubscriptionPaused:
            case EventTypes.CustomerSubscriptionResumed:
                if (evt.Data.Object is Stripe.Subscription s && !await FollowAsync(db, billing, s.Id, s.CustomerId, s.Metadata?.GetValueOrDefault("userId"), s, opt.Value.Prices, log))
                    return Results.StatusCode(503);
                break;
        }
        log.LogInformation("Webhook Stripe traité : {Type} {Id}", evt.Type, evt.Id);
        return Results.Ok();
    }

    /// <summary>
    /// Follows a notice about a subscription. Stripe does not deliver them in order (an old "active" can arrive after "canceled"), so
    /// the notice only says which subscription to read again, in the member's turn: of two notices at once, the last to write is
    /// the last to have read. False when the member's turn did not come: Stripe sends the notice again.
    /// </summary>
    private static async Task<bool> FollowAsync(AppDbContext db, IBillingGateway billing, string subscriptionId, string? customerId, string? userId, Stripe.Subscription? notice, StripePrices prices, ILogger log)
    {
        var member = await db.Subscriptions.AsNoTracking().Where(x => x.StripeCustomerId == customerId).Select(x => (Guid?)x.UserId).FirstOrDefaultAsync()
            ?? (Guid.TryParse(userId, out var id) ? id : null);
        if (member is null) return true; // not a member's subscription
        await using var turn = await MemberLock.TakeAsync(db, member.Value);
        if (turn is null) return false;
        var now = await billing.SubscriptionAsync(subscriptionId);
        // Gone from Stripe: only an ending may still be copied from the notice, never an old "active".
        if (now is null && notice is { Status: "canceled" or "incomplete_expired" }) now = notice;
        if (now is null) { log.LogWarning("Abonnement {Id} introuvable chez Stripe : avis ignoré", subscriptionId); return true; }
        if (!await SyncAsync(db, now, prices) && Subscription.IsOngoingStatus(now.Status))
            log.LogError("Abonnement {Id} encore actif chez Stripe pour un compte supprimé : à annuler dans Stripe", subscriptionId);
        return true;
    }

    /// <summary>Copies the Stripe state into our table (idempotent). Looks up by customer. False when the account no longer exists.</summary>
    public static async Task<bool> SyncAsync(AppDbContext db, Stripe.Subscription s, StripePrices? prices = null)
    {
        var row = await db.Subscriptions.FirstOrDefaultAsync(x => x.StripeCustomerId == s.CustomerId);
        if (row is null)
        {
            if (!s.Metadata.TryGetValue("userId", out var uid) || !Guid.TryParse(uid, out var userId)) return false;
            // A notice that arrives after the account was deleted must not bring anything back.
            if (!await db.Users.AnyAsync(u => u.Id == userId)) return false;
            row = new Subscription { UserId = userId, StripeCustomerId = s.CustomerId };
            db.Subscriptions.Add(row);
        }
        // Ignore an older event for a replaced subscription.
        if (row.StripeSubscriptionId is not null && row.StripeSubscriptionId != s.Id && s.Status is "canceled" or "incomplete_expired")
            return true;
        // Another subscription of the same customer replaces the one we follow only if it is paid: an attempt left unpaid never takes Premium away.
        if (row.IsOngoing && row.StripeSubscriptionId is not null && row.StripeSubscriptionId != s.Id && s.Status is not ("active" or "trialing"))
            return true;

        var (beforeId, before, wasEnding) = (row.StripeSubscriptionId, row.Status, row.CancelAtPeriodEnd);
        var item = s.Items?.Data?.FirstOrDefault();
        row.StripeSubscriptionId = s.Id;
        row.StripePriceId = item?.Price?.Id;
        row.Status = s.Status;
        row.CurrentPeriodEnd = item is null ? null : new DateTimeOffset(DateTime.SpecifyKind(item.CurrentPeriodEnd, DateTimeKind.Utc));
        // Ending on a date (cancel_at) is the same news for the member as ending with the period.
        row.CancelAtPeriodEnd = s.CancelAtPeriodEnd || s.CancelAt is not null;
        row.LiveMode = s.Livemode;
        row.UpdatedAt = DateTimeOffset.UtcNow;
        await Commerce.AddChangeAsync(db, beforeId, before, wasEnding, row, prices?.PlanFor(row.StripePriceId));
        await db.SaveChangesAsync();
        return true;
    }
}
