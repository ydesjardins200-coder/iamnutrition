using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Email;
using IamNutrition.Api.Endpoints;
using Microsoft.Extensions.Options;
using Stripe;

namespace IamNutrition.Api.Shop;

/// <summary>
/// The shop's orders once paid: Admin › Commandes (what to ship, to whom, and a "shipped" mark), the recap shown on
/// the thank-you page, and the emails that follow a payment. Orders stay on Stripe: nothing is copied here, the
/// shipping date and the "confirmation sent" mark are notes left on Stripe's own record.
/// A delivery name and address are personal data: admin role only, and never written to the logs nor the action log.
/// </summary>
public static class ShopOrders
{
    public sealed record ShippedEdit(bool Shipped);
    /// <summary>
    /// What the buyer sees again after paying. The email is partly hidden: this page is reached by a link.
    /// ConfirmationByEmail: a confirmation is (being) emailed, so the page may say so; false while no email provider is set.
    /// </summary>
    public sealed record Receipt(List<OrderLine> Lines, long SubtotalCents, long ShippingCents, long TaxCents, long TotalCents, string? Email, string? ReceiptUrl, bool ConfirmationByEmail);

    private static bool Ready(StripeOptions s, IShopGateway g) => s.IsConfigured || g is FakeShopGateway;
    private static string Money(long cents) => (cents / 100m).ToString("N2", System.Globalization.CultureInfo.GetCultureInfo("fr-CA")) + " $";

    /// <summary>"julie@exemple.com" → "j•••@exemple.com".</summary>
    internal static string? Mask(string? email)
    {
        if (string.IsNullOrWhiteSpace(email)) return null;
        var at = email.IndexOf('@');
        return at < 1 ? null : $"{email[0]}•••{email[at..]}";
    }

    public static void MapShopOrders(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/admin/shop/orders").WithTags("Admin").RequireAuthorization(Policies.Admin);

        g.MapGet("/", async (IShopGateway gateway, IOptions<StripeOptions> stripe, CancellationToken ct) =>
        {
            if (!Ready(stripe.Value, gateway)) return Results.Ok(Array.Empty<ShopOrder>());
            try { return Results.Ok(await gateway.AllOrdersAsync(50, ct)); }
            catch (StripeException) { return Results.Problem("Les commandes ne sont pas disponibles pour le moment. Réessaie plus tard.", statusCode: 502); }
        });

        g.MapPut("/{id}/shipped", async (string id, ShippedEdit req, HttpContext http, AppDbContext db, IShopGateway gateway, IOptions<StripeOptions> stripe, TimeProvider clock, CancellationToken ct) =>
        {
            if (!Ready(stripe.Value, gateway)) return Results.NotFound();
            try
            {
                var order = await gateway.OrderAsync(id, ct);
                if (order is null) return Results.NotFound();
                await gateway.ShippedAsync(id, req.Shipped ? clock.GetUtcNow() : null, ct);
                // The action log names the order by its number or the end of its id, never by the buyer.
                await AdminEndpoints.AuditAsync(db, http, req.Shipped ? "shop.order.shipped" : "shop.order.unshipped", order.Number ?? $"…{id[^8..]}", Money(order.TotalCents));
                return Results.Ok(await gateway.OrderAsync(id, ct));
            }
            catch (StripeException) { return Results.Problem("Stripe n'a pas enregistré le changement. Réessaie dans un instant.", statusCode: 502); }
        });

        // The thank-you page: the order just paid, found by the session Stripe put in the return address.
        app.MapGet("/api/shop/receipt", async (string? session, IShopGateway gateway, IOptions<StripeOptions> stripe, IOptions<EmailOptions> mail, CancellationToken ct) =>
        {
            if (session is not { Length: > 10 and < 200 } id || !id.StartsWith("cs_", StringComparison.Ordinal) || !Ready(stripe.Value, gateway)) return Results.NotFound();
            try
            {
                var o = await gateway.OrderAsync(id, ct);
                return o is null ? Results.NotFound() : Results.Ok(new Receipt(o.Lines, o.SubtotalCents, o.ShippingCents, o.TaxCents, o.TotalCents, Mask(o.Email), o.ReceiptUrl, mail.Value.IsConfigured && !string.IsNullOrWhiteSpace(o.Email)));
            }
            catch (StripeException) { return Results.NotFound(); }
        }).AllowAnonymous().WithTags("Shop");
    }

    /// <summary>
    /// After a payment (Stripe's webhook): the confirmation to the buyer and the notice to the team, once per order.
    /// Never throws: the webhook must answer Stripe whatever happens to an email. Without an email provider nothing
    /// is sent and nothing is marked, so the order is simply waiting in Admin › Commandes.
    /// </summary>
    public static async Task NotifyPaidAsync(string id, IShopGateway gateway, IEmailService email, ShopOptions shop, string webUrl, ILogger log, CancellationToken ct = default)
    {
        try
        {
            var o = await gateway.OrderAsync(id, ct);
            if (o is null || o.NoticeSent) return;
            var sent = false;
            if (!string.IsNullOrWhiteSpace(o.Email)) sent |= await email.SendAsync(EmailTemplates.OrderConfirmation(o, webUrl), ct);
            if (!string.IsNullOrWhiteSpace(shop.OrdersEmail)) sent |= await email.SendAsync(EmailTemplates.OrderForTeam(shop.OrdersEmail.Trim(), o, webUrl), ct);
            if (sent) await gateway.NoticeSentAsync(id, ct);
        }
        catch (StripeException e) { log.LogWarning("Avis de commande non envoyé : {Error}", e.GetType().Name); }
    }
}
