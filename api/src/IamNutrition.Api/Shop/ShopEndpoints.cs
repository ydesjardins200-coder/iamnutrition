using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using Microsoft.Extensions.Options;
using Stripe;
using Stripe.Checkout;

namespace IamNutrition.Api.Shop;

public static class ShopEndpoints
{
    public sealed record CheckoutRequest(List<CartItem>? Items);

    public static void MapShop(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/shop").WithTags("Shop");

        // One-time purchase, with or without an account. Stripe collects email and delivery address.
        g.MapPost("/checkout", async (CheckoutRequest req, HttpContext http, ShopCatalog catalog, IOptions<StripeOptions> stripeOpt, IConfiguration config, IStripeClient stripe) =>
        {
            var shop = await catalog.OptionsAsync(); // prices and shipping from Admin › Boutique
            var (cart, error) = ShopPricing.Price(shop, req.Items);
            switch (error)
            {
                case ShopPricing.Error.Empty: return Results.Problem("Panier vide.", statusCode: 400);
                case ShopPricing.Error.UnknownProduct: return Results.Problem("Produit inconnu.", statusCode: 400);
                case ShopPricing.Error.BadQuantity: return Results.Problem("Quantité invalide.", statusCode: 400);
                case ShopPricing.Error.PriceChanged: return Results.Problem("Les prix ont changé.", statusCode: 409);
                case ShopPricing.Error.NotConfigured: return Results.Problem("La boutique n'est pas encore ouverte.", statusCode: 503);
            }
            var s = stripeOpt.Value;
            if (!s.IsConfigured) return Results.Problem("Le paiement n'est pas encore configuré.", statusCode: 503);

            var webUrl = (config["App:WebUrl"] ?? "http://localhost:3000").TrimEnd('/');
            var userId = http.User.Identity?.IsAuthenticated == true ? http.User.UserId().ToString() : null;
            var session = await new SessionService(stripe).CreateAsync(new SessionCreateOptions
            {
                Mode = "payment",
                Locale = "fr-CA",
                ClientReferenceId = userId,
                CustomerEmail = userId is null ? null : http.User.Identity?.Name,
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
                PhoneNumberCollection = new SessionPhoneNumberCollectionOptions { Enabled = true },
                AutomaticTax = s.AutomaticTax ? new SessionAutomaticTaxOptions { Enabled = true } : null,
                SuccessUrl = $"{webUrl}/boutique/merci?session_id={{CHECKOUT_SESSION_ID}}",
                CancelUrl = $"{webUrl}/#supplements",
                Metadata = new Dictionary<string, string> { ["kind"] = "shop" },
            });
            return Results.Ok(new BillingEndpoints.UrlResponse(session.Url));
        }).AllowAnonymous();
    }
}
