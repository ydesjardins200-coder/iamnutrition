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
            PaymentRow? before, after;
            try
            {
                before = (await billing.PaymentsAsync(sub.StripeCustomerId, ct)).FirstOrDefault(p => p.Id == r.PaymentId);
                after = await billing.RefundAsync(sub.StripeCustomerId, r.PaymentId, r.AmountCents, reason, r.RequestId.ToString("N"), ct);
            }
            catch (BillingRuleException e) { return Results.Problem(e.Message, statusCode: 409); }
            catch (StripeException e) when (e.StripeError is not null && (int)e.HttpStatusCode is >= 400 and < 500 and not 409) { return Results.Problem($"Stripe a refusé le remboursement : {e.StripeError.Message ?? "erreur inconnue"}", statusCode: 502); }
            // No answer is not a refusal: the money may have left. The same form sent again carries the same number, so Stripe pays it back once.
            catch (Exception e) when (e is StripeException or HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested)
            {
                return Results.Problem("Stripe n'a pas répondu : on ne sait pas si le remboursement est passé. Clique encore sur « Rembourser » sans fermer ni changer ce formulaire (il ne sera jamais fait deux fois), ou vérifie le paiement dans Stripe.", statusCode: 502);
            }

            // From here the money is on its way back. Whatever fails next, the answer is "refunded", with a warning: never an error, which would
            // invite a second refund. Nor does closing the page stop the rest.
            var refunded = after.RefundedCents - (before?.RefundedCents ?? 0);
            await AdminEndpoints.AuditAsync(db, http, "billing.refund", user.Email ?? "", refunded > 0 ? $"{Money(refunded)} sur {Money(after.AmountCents)} · {reason}" : $"demande renvoyée, rien de plus : {Money(after.RefundedCents)} remboursés en tout sur {Money(after.AmountCents)} · {reason}");
            // The pro's commission follows at once. Stripe's notice does the same a moment later, so a failure here is not lost.
            try { await ReferralEndpoints.SyncRefundAsync(db, billing, after.Id, clock); }
            catch (Exception e) when (e is not OutOfMemoryException) { lf.CreateLogger("Billing.Refund").LogWarning("Ristourne non ajustée tout de suite : {Type}", e.GetType().Name); }
            if (!r.CancelNow) return Results.Ok(after);

            const string NotEnded = "Le remboursement est fait : ne le refais pas. Par contre, l'abonnement n'a pas été annulé. Utilise le bouton « Annuler l'abonnement ».";
            try
            {
                db.ChangeTracker.Clear();
                await using var turn = await MemberLock.TakeAsync(db, id);
                if (turn is null) return Results.Ok(after with { Warning = NotEnded });
                // Read again in the member's turn: it may have ended, or the account may be gone, while waiting.
                if (await FollowedAsync(db, id) is { } followed)
                {
                    await BillingEndpoints.SyncAsync(db, await billing.CancelAsync(followed.StripeSubscriptionId!, now: true), opt.Value.Prices);
                    await AdminEndpoints.AuditAsync(db, http, "billing.cancel", user.Email ?? "", $"tout de suite, avec le remboursement · {reason}");
                }
                return Results.Ok(after);
            }
            catch (Exception e) when (e is not OutOfMemoryException)
            {
                lf.CreateLogger("Billing.Refund").LogWarning("Abonnement non annulé après un remboursement : {Type}", e.GetType().Name);
                return Results.Ok(after with { Warning = NotEnded });
            }
        });

        g.MapPost("/cancel", async (Guid id, CancelRequest r, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IBillingGateway billing, CancellationToken ct) =>
        {
            if (!opt.Value.IsConfigured) return Results.Problem("Stripe n'est pas configuré.", statusCode: 503);
            if (Reason(r.Reason) is not { } reason) return Results.Problem("Écris la raison (de 5 à 200 caractères) : elle va au journal des actions.", statusCode: 400);
            // Read in the member's turn: what was true before the wait may not be anymore (account deleted, subscription over).
            return await MemberLock.RunAsync(db, id, async () =>
            {
                var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct);
                var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == id, ct);
                if (user is null || sub?.StripeSubscriptionId is not { Length: > 0 } sid) return Results.NotFound();
                if (sub.Status == "canceled") return Results.Problem("Cet abonnement est déjà terminé.", statusCode: 409);
                try { await BillingEndpoints.SyncAsync(db, await billing.CancelAsync(sid, r.Now, ct), opt.Value.Prices); }
                catch (StripeException e) { return Results.Problem($"Stripe a refusé l'annulation : {e.StripeError?.Message ?? "erreur inconnue"}", statusCode: 502); }
                await AdminEndpoints.AuditAsync(db, http, "billing.cancel", user.Email ?? "", $"{(r.Now ? "tout de suite" : "à la fin de la période payée")} · {reason}");
                return Results.NoContent();
            }, ct);
        });

        g.MapPost("/resume", async (Guid id, HttpContext http, AppDbContext db, IOptions<StripeOptions> opt, IBillingGateway billing, CancellationToken ct) =>
        {
            if (!opt.Value.IsConfigured) return Results.Problem("Stripe n'est pas configuré.", statusCode: 503);
            return await MemberLock.RunAsync(db, id, async () =>
            {
                var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct);
                var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == id, ct);
                if (user is null || sub?.StripeSubscriptionId is not { Length: > 0 } sid) return Results.NotFound();
                if (!sub.CancelAtPeriodEnd || sub.Status == "canceled") return Results.Problem("Il n'y a pas d'annulation à défaire.", statusCode: 409);
                try { await BillingEndpoints.SyncAsync(db, await billing.ResumeAsync(sid, ct), opt.Value.Prices); }
                catch (StripeException e) { return Results.Problem($"Stripe a refusé : {e.StripeError?.Message ?? "erreur inconnue"}", statusCode: 502); }
                await AdminEndpoints.AuditAsync(db, http, "billing.resume", user.Email ?? "");
                return Results.NoContent();
            }, ct);
        });
    }

    /// <summary>The member's subscription, if it is still there to end.</summary>
    private static Task<Data.Subscription?> FollowedAsync(AppDbContext db, Guid userId) =>
        db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId && s.StripeSubscriptionId != null && s.Status != "canceled");

    private static async Task<string?> CustomerAsync(AppDbContext db, Guid userId, CancellationToken ct) =>
        await db.Subscriptions.AsNoTracking().Where(s => s.UserId == userId && s.StripeCustomerId.StartsWith("cus_")).Select(s => s.StripeCustomerId).FirstOrDefaultAsync(ct);

    private static string? Reason(string? s) => (s ?? "").Trim() is { Length: >= 5 and <= 200 } r ? r : null;

    private static string Money(long cents) => (cents / 100m).ToString("0.00", CultureInfo.InvariantCulture).Replace('.', ',') + " $";
}
