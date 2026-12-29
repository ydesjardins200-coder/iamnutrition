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
    /// <summary>TestMode: the Stripe key is a test key, the app may show the test-card shortcuts.</summary>
    public sealed record BillingStatus(bool Premium, string Status, string? Plan, DateTimeOffset? CurrentPeriodEnd, bool CancelAtPeriodEnd, bool TestMode = false);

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

        g.MapPost("/checkout", async (CheckoutRequest req, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IConfiguration config, IStripeClient stripe) =>
        {
            var o = opt.Value;
            var priceId = o.Prices.ForPlan(req.Plan);
            if (priceId is null) return Results.Problem("Forfait inconnu ou non configuré.", statusCode: 400);

            var userId = http.User.UserId();
            var sub = await GetOrCreateCustomerAsync(db, stripe, userId, http.User.Identity?.Name);
            if (sub.IsPremium(DateTimeOffset.UtcNow))
                return Results.Problem("Abonnement déjà actif. Utilisez le portail pour changer de forfait.", statusCode: 409);

            var webUrl = WebUrl(config);
            var inPage = req.Elements || req.Embedded;
            var session = await new SessionService(stripe).CreateAsync(new SessionCreateOptions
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
                AllowPromotionCodes = true,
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
            });
            return Results.Ok(new CheckoutResponse(session.Url, session.ClientSecret));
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
        t.MapPost("/subscribe", async (CheckoutRequest req, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IStripeClient stripe, ITestPayments test, TimeProvider clock, CancellationToken ct) =>
        {
            var o = opt.Value;
            if (!o.IsTestMode) return Results.NotFound();
            var priceId = o.Prices.ForPlan(req.Plan);
            if (priceId is null) return Results.Problem("Forfait inconnu ou non configuré.", statusCode: 400);
            var userId = http.User.UserId();
            try
            {
                var sub = await GetOrCreateCustomerAsync(db, stripe, userId, http.User.Identity?.Name);
                if (sub.IsPremium(clock.GetUtcNow())) return Results.Problem("Abonnement déjà actif.", statusCode: 409);
                var card = await test.UseTestCardAsync(sub.StripeCustomerId, ct);
                // The webhook brings the same state a moment later; copying it now shows Premium without waiting.
                await SyncAsync(db, await test.SubscribeAsync(sub.StripeCustomerId, card, priceId, userId, o.AutomaticTax, ct));
            }
            catch (StripeException) { return Results.Problem("Stripe n'a pas pu créer l'abonnement de test. Réessaie dans un instant.", statusCode: 502); }
            return Results.Ok(Status(await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId), o, clock.GetUtcNow()));
        });
    }

    private static BillingStatus Status(Subscription? sub, StripeOptions o, DateTimeOffset now) => sub is null
        ? new BillingStatus(false, "none", null, null, false, o.IsTestMode)
        : new BillingStatus(sub.IsPremium(now), sub.Status, o.Prices.PlanFor(sub.StripePriceId), sub.CurrentPeriodEnd, sub.CancelAtPeriodEnd, o.IsTestMode);

    /// <summary>Checkout Session ui_mode for the full payment page shown inside our own page.</summary>
    internal const string EmbeddedPage = "embedded_page";
    /// <summary>Checkout Session ui_mode for our own payment page, built with Stripe's Elements (card fields, wallets, address).</summary>
    internal const string ElementsPage = "elements";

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
        sub = new Subscription { UserId = userId, StripeCustomerId = customer.Id };
        db.Subscriptions.Add(sub);
        await db.SaveChangesAsync();
        return sub;
    }

    internal static async Task<IResult> HandleWebhookAsync(HttpRequest request, AppDbContext db, IOptions<StripeOptions> opt, IStripeClient stripe, ILoggerFactory lf,
        IamNutrition.Api.Shop.IShopGateway shopGateway, IamNutrition.Api.Email.IEmailService email, IOptions<IamNutrition.Api.Shop.ShopOptions> shop, IConfiguration config,
        IOptions<IamNutrition.Api.Email.EmailOptions> mail, Microsoft.AspNetCore.DataProtection.IDataProtectionProvider dp, TimeProvider clock, IBillingGateway billing)
    {
        // A paid shop order: the confirmation to the buyer and the notice to the team (once, see ShopOrders).
        Task NotifyShopAsync(string id) => IamNutrition.Api.Shop.ShopOrders.NotifyPaidAsync(id, shopGateway, email, shop.Value, WebUrl(config), lf.CreateLogger("Shop.Orders"));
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
            case EventTypes.CheckoutSessionCompleted when evt.Data.Object is Session { SubscriptionId: { } subId }:
                // Re-read the subscription to get the full state.
                await SyncAsync(db, await new SubscriptionService(stripe).GetAsync(subId));
                break;
            // Commission of the pro who referred this member (Admin › Ristournes): subscription invoices and one-click orders…
            case EventTypes.InvoicePaid when evt.Data.Object is Invoice inv:
                await IamNutrition.Api.Endpoints.ReferralEndpoints.RecordAsync(db, inv.CustomerId,
                    inv.Metadata is { } im && im.TryGetValue("kind", out var k) && k == "shop" ? ReferralKind.Shop : ReferralKind.Subscription,
                    inv.Id, inv.Subtotal, evt.Created);
                if (inv.Metadata is { } om && om.TryGetValue("kind", out var ok) && ok == "shop") await NotifyShopAsync(inv.Id);
                break;
            // …and shop orders paid at the checkout (no invoice for those).
            case EventTypes.CheckoutSessionCompleted when evt.Data.Object is Session { Mode: "payment", PaymentStatus: "paid" } shopSession
                && shopSession.Metadata is { } sm && sm.TryGetValue("kind", out var sk) && sk == "shop":
                await IamNutrition.Api.Endpoints.ReferralEndpoints.RecordAsync(db, shopSession.CustomerId, ReferralKind.Shop, shopSession.Id, shopSession.AmountSubtotal ?? 0, evt.Created);
                await NotifyShopAsync(shopSession.Id);
                break;
            // A payment refunded, in full or in part, here or in Stripe's dashboard (or a refund that failed after all): the commission follows.
            case EventTypes.ChargeRefunded when evt.Data.Object is Charge charge:
                await IamNutrition.Api.Endpoints.ReferralEndpoints.SyncRefundAsync(db, billing, charge.Id, clock);
                break;
            case EventTypes.RefundUpdated or EventTypes.RefundFailed when evt.Data.Object is Refund { ChargeId: { Length: > 0 } refunded }:
                await IamNutrition.Api.Endpoints.ReferralEndpoints.SyncRefundAsync(db, billing, refunded, clock);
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
                if (evt.Data.Object is Stripe.Subscription s) await SyncAsync(db, s);
                break;
        }
        log.LogInformation("Webhook Stripe traité : {Type} {Id}", evt.Type, evt.Id);
        return Results.Ok();
    }

    /// <summary>Copies the Stripe state into our table (idempotent). Looks up by customer.</summary>
    public static async Task SyncAsync(AppDbContext db, Stripe.Subscription s)
    {
        var row = await db.Subscriptions.FirstOrDefaultAsync(x => x.StripeCustomerId == s.CustomerId);
        if (row is null)
        {
            if (!s.Metadata.TryGetValue("userId", out var uid) || !Guid.TryParse(uid, out var userId)) return;
            row = new Subscription { UserId = userId, StripeCustomerId = s.CustomerId };
            db.Subscriptions.Add(row);
        }
        // Ignore an older event for a replaced subscription.
        if (row.StripeSubscriptionId is not null && row.StripeSubscriptionId != s.Id && s.Status is "canceled" or "incomplete_expired")
            return;

        var item = s.Items?.Data?.FirstOrDefault();
        row.StripeSubscriptionId = s.Id;
        row.StripePriceId = item?.Price?.Id;
        row.Status = s.Status;
        row.CurrentPeriodEnd = item is null ? null : new DateTimeOffset(DateTime.SpecifyKind(item.CurrentPeriodEnd, DateTimeKind.Utc));
        row.CancelAtPeriodEnd = s.CancelAtPeriodEnd;
        row.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
    }
}
