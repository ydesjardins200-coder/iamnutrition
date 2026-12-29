using System.Globalization;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Stripe;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Admin › Membres › Facturation: a member's payments and invoices, refund a payment, end or resume the
/// subscription. Admin role only. Stripe stays the place where the money is: these calls act on it and
/// copy the result back (same sync as the webhook). Every action needs a reason and goes to the action log.
/// Premium prices are not edited here (a Stripe price cannot be changed, only replaced).
/// </summary>
public static class AdminBillingEndpoints
{
    public sealed record BillingView(bool Configured, bool HasCustomer, List<PaymentRow> Payments, List<InvoiceRow> Invoices);
    public sealed record RefundRequest(string? PaymentId, long? AmountCents, string? Reason, bool CancelNow, Guid RequestId);
    public sealed record CancelRequest(bool Now, string? Reason);

    public static void MapAdminBilling(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/admin/members/{id:guid}/billing").WithTags("Admin").RequireAuthorization(Policies.Admin);

        g.MapGet("/", async (Guid id, AppDbContext db, IOptions<StripeOptions> opt, IBillingGateway billing, CancellationToken ct) =>
        {
            if (!await db.Users.AnyAsync(u => u.Id == id, ct)) return Results.NotFound();
            var customer = await CustomerAsync(db, id, ct);
            if (!opt.Value.IsConfigured || customer is null) return Results.Ok(new BillingView(opt.Value.IsConfigured, customer is not null, [], []));
            try { return Results.Ok(new BillingView(true, true, await billing.PaymentsAsync(customer, ct), await billing.InvoicesAsync(customer, ct))); }
            catch (StripeException) { return Results.Problem("Stripe ne répond pas pour le moment.", statusCode: 502); }
        });

        g.MapPost("/refund", async (Guid id, RefundRequest r, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IBillingGateway billing, TimeProvider clock, ILoggerFactory lf, CancellationToken ct) =>
        {
            if (!opt.Value.IsConfigured) return Results.Problem("Stripe n'est pas configuré.", statusCode: 503);
            if (Reason(r.Reason) is not { } reason) return Results.Problem("Écris la raison (de 5 à 200 caractères) : elle va au journal des actions.", statusCode: 400);
            if (string.IsNullOrWhiteSpace(r.PaymentId) || r.RequestId == Guid.Empty) return Results.Problem("Demande incomplète.", statusCode: 400);
            if (r.AmountCents is <= 0) return Results.Problem("Montant invalide.", statusCode: 400);
            var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct);
            var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == id, ct);
            if (user is null || sub is null || !sub.StripeCustomerId.StartsWith("cus_")) return Results.NotFound();
            try
            {
                var before = (await billing.PaymentsAsync(sub.StripeCustomerId, ct)).FirstOrDefault(p => p.Id == r.PaymentId);
                var after = await billing.RefundAsync(sub.StripeCustomerId, r.PaymentId, r.AmountCents, reason, r.RequestId.ToString("N"), ct);
                var refunded = after.RefundedCents - (before?.RefundedCents ?? 0);
                await AdminEndpoints.AuditAsync(db, http, "billing.refund", user.Email ?? "", $"{Money(refunded)} sur {Money(after.AmountCents)} · {reason}");
                // The pro's commission follows at once. Stripe's notice does the same a moment later, so a failure here is not lost.
                try { await ReferralEndpoints.SyncRefundAsync(db, billing, after.Id, clock, ct); }
                catch (StripeException e) { lf.CreateLogger("Billing.Refund").LogWarning("Ristourne non ajustée tout de suite : {Type}", e.GetType().Name); }
                if (r.CancelNow && sub.StripeSubscriptionId is { Length: > 0 } sid && sub.Status != "canceled")
                {
                    // The refund is done and logged: a failure here must not read as "refund refused".
                    try { if (!await ChangeAsync(db, id, opt.Value.Prices, () => billing.CancelAsync(sid, now: true, ct), ct)) return Busy(); }
                    catch (StripeException) { return Results.Problem("Le remboursement est fait, mais l'annulation de l'abonnement a échoué. Annule-le avec le bouton « Annuler l'abonnement ».", statusCode: 502); }
                    await AdminEndpoints.AuditAsync(db, http, "billing.cancel", user.Email ?? "", $"tout de suite, avec le remboursement · {reason}");
                }
                return Results.Ok(after);
            }
            catch (BillingRuleException e) { return Results.Problem(e.Message, statusCode: 409); }
            catch (StripeException e) { return Results.Problem($"Stripe a refusé le remboursement : {e.StripeError?.Message ?? "erreur inconnue"}", statusCode: 502); }
        });

        g.MapPost("/cancel", async (Guid id, CancelRequest r, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IBillingGateway billing, CancellationToken ct) =>
        {
            if (!opt.Value.IsConfigured) return Results.Problem("Stripe n'est pas configuré.", statusCode: 503);
            if (Reason(r.Reason) is not { } reason) return Results.Problem("Écris la raison (de 5 à 200 caractères) : elle va au journal des actions.", statusCode: 400);
            var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct);
            var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == id, ct);
            if (user is null || sub?.StripeSubscriptionId is not { Length: > 0 } sid) return Results.NotFound();
            if (sub.Status == "canceled") return Results.Problem("Cet abonnement est déjà terminé.", statusCode: 409);
            try { if (!await ChangeAsync(db, id, opt.Value.Prices, () => billing.CancelAsync(sid, r.Now, ct), ct)) return Busy(); }
            catch (StripeException e) { return Results.Problem($"Stripe a refusé l'annulation : {e.StripeError?.Message ?? "erreur inconnue"}", statusCode: 502); }
            await AdminEndpoints.AuditAsync(db, http, "billing.cancel", user.Email ?? "", $"{(r.Now ? "tout de suite" : "à la fin de la période payée")} · {reason}");
            return Results.NoContent();
        });

        g.MapPost("/resume", async (Guid id, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IBillingGateway billing, CancellationToken ct) =>
        {
            if (!opt.Value.IsConfigured) return Results.Problem("Stripe n'est pas configuré.", statusCode: 503);
            var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct);
            var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == id, ct);
            if (user is null || sub?.StripeSubscriptionId is not { Length: > 0 } sid) return Results.NotFound();
            if (!sub.CancelAtPeriodEnd || sub.Status == "canceled") return Results.Problem("Il n'y a pas d'annulation à défaire.", statusCode: 409);
            try { if (!await ChangeAsync(db, id, opt.Value.Prices, () => billing.ResumeAsync(sid, ct), ct)) return Busy(); }
            catch (StripeException e) { return Results.Problem($"Stripe a refusé : {e.StripeError?.Message ?? "erreur inconnue"}", statusCode: 502); }
            await AdminEndpoints.AuditAsync(db, http, "billing.resume", user.Email ?? "");
            return Results.NoContent();
        });
    }

    /// <summary>Changes the subscription in Stripe and copies the result, in the member's turn. False when the turn did not come.</summary>
    private static async Task<bool> ChangeAsync(AppDbContext db, Guid userId, StripePrices prices, Func<Task<Stripe.Subscription>> change, CancellationToken ct)
    {
        await using var turn = await MemberLock.TakeAsync(db, userId, ct);
        if (turn is null) return false;
        await BillingEndpoints.SyncAsync(db, await change(), prices);
        return true;
    }

    private static IResult Busy() => Results.Problem("Une autre opération est en cours sur cet abonnement : l'abonnement n'a pas changé. Réessaie dans un instant.", statusCode: 503);

    private static async Task<string?> CustomerAsync(AppDbContext db, Guid userId, CancellationToken ct) =>
        await db.Subscriptions.AsNoTracking().Where(s => s.UserId == userId && s.StripeCustomerId.StartsWith("cus_")).Select(s => s.StripeCustomerId).FirstOrDefaultAsync(ct);

    private static string? Reason(string? s) => (s ?? "").Trim() is { Length: >= 5 and <= 200 } r ? r : null;

    private static string Money(long cents) => (cents / 100m).ToString("0.00", CultureInfo.InvariantCulture).Replace('.', ',') + " $";
}
