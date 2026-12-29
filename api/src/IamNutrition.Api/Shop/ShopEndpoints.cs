using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Stripe;
using Stripe.Checkout;

namespace IamNutrition.Api.Shop;

public static class ShopEndpoints
{
    /// <param name="From">"app" = started in the member's app: Stripe comes back to /app/produits.</param>
    /// <summary>Elements: our own checkout page; Embedded: Stripe's page inside ours. See <see cref="BillingEndpoints.CheckoutRequest"/>.</summary>
    public sealed record CheckoutRequest(List<CartItem>? Items, string? From = null, bool Embedded = false, bool Elements = false);
    /// <summary>TestMode: the Stripe key is a test key (the app may offer the test card and address).</summary>
    public sealed record QuickStatus(bool Ready, QuickCard? Card, QuickAddress? Shipping, bool TestMode = false);
    public sealed record QuickRequest(List<CartItem>? Items, long? ExpectedTotalCents = null, string? RequestKey = null);
    public sealed record QuickPreview(long SubtotalCents, long ShippingCents, long TaxCents, long TotalCents);
    public sealed record QuickDone(string? Number, long TotalCents, string? ReceiptUrl);

    private static IResult? Refuse(ShopPricing.Error error) => error switch
    {
        ShopPricing.Error.Empty => Results.Problem("Panier vide.", statusCode: 400),
        ShopPricing.Error.UnknownProduct => Results.Problem("Produit inconnu.", statusCode: 400),
        ShopPricing.Error.BadQuantity => Results.Problem("Quantité invalide.", statusCode: 400),
        ShopPricing.Error.PriceChanged => Results.Problem("Les prix ont changé.", statusCode: 409),
        ShopPricing.Error.NotConfigured => Results.Problem("La boutique n'est pas encore ouverte.", statusCode: 503),
        _ => null,
    };

    /// <summary>The saved card and address, usable only when both exist and we deliver to that country.</summary>
    private static async Task<(string? CustomerId, QuickProfile Profile, bool Ready)> QuickAsync(HttpContext http, AppDbContext db, IShopGateway gateway, ShopOptions shop, CancellationToken ct)
    {
        var userId = http.User.UserId();
        var customerId = await db.Subscriptions.AsNoTracking().Where(s => s.UserId == userId).Select(s => s.StripeCustomerId).FirstOrDefaultAsync(ct);
        if (string.IsNullOrEmpty(customerId)) return (null, QuickProfile.None, false);
        var p = await gateway.ProfileAsync(customerId, ct);
        var ready = p is { PaymentMethodId: not null, Shipping: not null } && shop.ShippingCountries.Contains(p.Shipping.Country, StringComparer.OrdinalIgnoreCase);
        return (customerId, p, ready);
    }

    private const string Unavailable = "Le paiement en 1 clic ne répond pas. Passe par la caisse ou réessaie plus tard.";

    private static bool PayReady(StripeOptions s, IShopGateway g) => s.IsConfigured || g is FakeShopGateway;

    public static void MapShop(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/shop").WithTags("Shop");

        // One-time purchase, with or without an account. Stripe collects email and delivery address.
        g.MapPost("/checkout", async (CheckoutRequest req, HttpContext http, AppDbContext db, ShopCatalog catalog, IOptions<StripeOptions> stripeOpt, IConfiguration config, IStripeClient stripe, ILoggerFactory lf) =>
        {
            var shop = await catalog.OptionsAsync(); // prices and shipping from Admin › Boutique
            var (cart, error) = ShopPricing.Price(shop, req.Items);
            if (Refuse(error) is { } refused) return refused;
            var s = stripeOpt.Value;
            if (!s.IsConfigured) return Results.Problem("Le paiement n'est pas encore configuré.", statusCode: 503);

            var webUrl = (config["App:WebUrl"] ?? "http://localhost:3000").TrimEnd('/');
            var member = http.User.Identity?.IsAuthenticated == true;
            var userId = member ? http.User.UserId().ToString() : null;
            // A member pays as their Stripe customer: the card and the delivery address stay there for the next order (one click).
            var customerId = member ? (await BillingEndpoints.GetOrCreateCustomerAsync(db, stripe, http.User.UserId(), http.User.Identity?.Name)).StripeCustomerId : null;
            var inApp = member && req.From == "app";
            var thanks = inApp ? $"{webUrl}/app/produits?merci=1&session_id={{CHECKOUT_SESSION_ID}}" : $"{webUrl}/boutique/merci?session_id={{CHECKOUT_SESSION_ID}}";
            var inPage = req.Elements || req.Embedded;
            var session = await new SessionService(stripe).CreateAsync(new SessionCreateOptions
            {
                Mode = "payment",
                Locale = "fr-CA",
                ClientReferenceId = userId,
                Customer = customerId,
                CustomerUpdate = customerId is null ? null : new SessionCustomerUpdateOptions { Shipping = "auto", Address = "auto", Name = "auto" },
                PaymentIntentData = customerId is null ? null : new SessionPaymentIntentDataOptions { SetupFutureUsage = "off_session" },
                LineItems = cart!.Lines.Select(l => new SessionLineItemOptions
                {
                    Quantity = l.Qty,
                    PriceData = new SessionLineItemPriceDataOptions
                    {
                        Currency = "cad",
                        UnitAmount = l.UnitPriceCents,
                        ProductData = new SessionLineItemPriceDataProductDataOptions { Name = l.Name, Metadata = new() { ["productId"] = l.Id } },
                    },
                }).ToList(),
                ShippingAddressCollection = new SessionShippingAddressCollectionOptions { AllowedCountries = [.. shop.ShippingCountries] },
                ShippingOptions =
                [
                    new SessionShippingOptionOptions
                    {
                        ShippingRateData = new SessionShippingOptionShippingRateDataOptions
                        {
                            Type = "fixed_amount",
                            DisplayName = cart.ShippingCents == 0 ? "Livraison gratuite" : "Livraison standard",
                            FixedAmount = new SessionShippingOptionShippingRateDataFixedAmountOptions { Amount = cart.ShippingCents, Currency = "cad" },
                        },
                    },
                ],
                // Our own page asks for no phone number (one field less); Stripe's pages keep asking for it.
                PhoneNumberCollection = req.Elements ? null : new SessionPhoneNumberCollectionOptions { Enabled = true },
                AutomaticTax = s.AutomaticTax ? new SessionAutomaticTaxOptions { Enabled = true } : null,
                UiMode = BillingEndpoints.UiMode(req.Elements, req.Embedded),
                ReturnUrl = inPage ? thanks : null,
                SuccessUrl = inPage ? null : thanks,
                CancelUrl = inPage ? null : inApp ? $"{webUrl}/app/produits" : $"{webUrl}/boutique",
                Metadata = new Dictionary<string, string> { ["kind"] = "shop" },
            });
            await Commerce.StartedAsync(db, session.Id, session.Livemode, member ? http.User.UserId() : null, shop: true, null, DateTimeOffset.UtcNow, lf.CreateLogger("Billing.Commerce"));
            return Results.Ok(new BillingEndpoints.CheckoutResponse(session.Url, session.ClientSecret));
        }).AllowAnonymous();

        // "Mes commandes": read from Stripe each time (we keep no copy of the orders).
        g.MapGet("/orders", async (HttpContext http, AppDbContext db, IShopGateway gateway, IOptions<StripeOptions> stripeOpt, CancellationToken ct) =>
        {
            if (!PayReady(stripeOpt.Value, gateway)) return Results.Ok(Array.Empty<OrderRow>());
            var userId = http.User.UserId();
            var customerId = await db.Subscriptions.AsNoTracking().Where(s => s.UserId == userId).Select(s => s.StripeCustomerId).FirstOrDefaultAsync(ct);
            if (string.IsNullOrEmpty(customerId)) return Results.Ok(Array.Empty<OrderRow>());
            try { return Results.Ok(await gateway.OrdersAsync(customerId, ct)); }
            catch (StripeException) { return Results.Problem("Tes commandes ne sont pas disponibles pour le moment. Réessaie plus tard.", statusCode: 502); }
        }).RequireAuthorization();

        // ----- One-click purchase (members): the card and the address of a previous order, kept by Stripe. -----
        var q = g.MapGroup("/quick").RequireAuthorization();

        q.MapGet("/", async (HttpContext http, AppDbContext db, ShopCatalog catalog, IShopGateway gateway, IOptions<StripeOptions> stripeOpt, CancellationToken ct) =>
        {
            var test = stripeOpt.Value.IsTestMode;
            if (!PayReady(stripeOpt.Value, gateway)) return Results.Ok(new QuickStatus(false, null, null));
            try
            {
                var (_, p, ready) = await QuickAsync(http, db, gateway, await catalog.OptionsAsync(), ct);
                return Results.Ok(ready ? new QuickStatus(true, p.Card, p.Shipping, test) : new QuickStatus(false, null, null, test));
            }
            catch (StripeException) { return Results.Ok(new QuickStatus(false, null, null, test)); } // Stripe down: the regular checkout stays available
        });

        // What the member is about to pay, taxes included, before confirming.
        q.MapPost("/preview", async (QuickRequest req, HttpContext http, AppDbContext db, ShopCatalog catalog, IShopGateway gateway, IOptions<StripeOptions> stripeOpt, CancellationToken ct) =>
        {
            var shop = await catalog.OptionsAsync();
            var (cart, error) = ShopPricing.Price(shop, req.Items);
            if (Refuse(error) is { } refused) return refused;
            if (!PayReady(stripeOpt.Value, gateway)) return Results.Problem("Le paiement n'est pas encore configuré.", statusCode: 503);
            try
            {
                var (_, p, ready) = await QuickAsync(http, db, gateway, shop, ct);
                if (!ready) return Results.Problem("Passe par la caisse pour ta première commande.", statusCode: 409);
                var tax = await gateway.TaxAsync(p.Shipping!, cart!, stripeOpt.Value.AutomaticTax, ct);
                return Results.Ok(new QuickPreview(cart!.SubtotalCents, cart.ShippingCents, tax, cart.SubtotalCents + cart.ShippingCents + tax));
            }
            catch (StripeException) { return Results.Problem(Unavailable, statusCode: 502); }
        });

        q.MapPost("/buy", async (QuickRequest req, HttpContext http, AppDbContext db, ShopCatalog catalog, IShopGateway gateway, IOptions<StripeOptions> stripeOpt, ILoggerFactory lf, CancellationToken ct) =>
        {
            if (req.ExpectedTotalCents is not { } expected || expected <= 0) return Results.Problem("Total manquant.", statusCode: 400);
            if (req.RequestKey is not { Length: >= 8 and <= 64 } key || !key.All(c => char.IsAsciiLetterOrDigit(c) || c == '-')) return Results.Problem("Demande invalide.", statusCode: 400);
            var shop = await catalog.OptionsAsync();
            var (cart, error) = ShopPricing.Price(shop, req.Items);
            if (Refuse(error) is { } refused) return refused;
            if (!PayReady(stripeOpt.Value, gateway)) return Results.Problem("Le paiement n'est pas encore configuré.", statusCode: 503);
            try
            {
                var (customerId, p, ready) = await QuickAsync(http, db, gateway, shop, ct);
                if (!ready) return Results.Problem("Passe par la caisse pour ta première commande.", statusCode: 409);
                // The key is tied to the member: someone else's key never replays an order.
                var order = await gateway.ChargeAsync(customerId!, p, cart!, stripeOpt.Value.AutomaticTax, expected, $"{http.User.UserId():N}-{key}", ct);
                lf.CreateLogger("Shop.Quick").LogInformation("Commande en 1 clic payée : {Invoice}", order.Id);
                return Results.Ok(new QuickDone(order.Number, order.TotalCents, order.ReceiptUrl));
            }
            catch (TotalChangedException) { return Results.Problem("Le total a changé. Vérifie le nouveau montant.", statusCode: 409); }
            catch (PaymentDeclinedException e) { return Results.Problem(e.Message, statusCode: 402); }
            catch (StripeException) { return Results.Problem(Unavailable, statusCode: 502); }
        });
    }
}
