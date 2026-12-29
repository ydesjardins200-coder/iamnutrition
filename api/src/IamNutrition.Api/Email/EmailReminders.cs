using System.Net.Mail;
using System.Security.Cryptography;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using IamNutrition.Api.Shop;
using IamNutrition.Core.Nutrition;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Stripe;

namespace IamNutrition.Api.Email;

/// <summary>
/// Emails that follow something started and left, and the calculator's results by email.
/// - Reminders (a payment of Premium or a shop order abandoned): to members only, never to a visitor; at most one a
///   week; off as soon as the member says so (Compte, or the link at the bottom of each one); and not sent at all
///   until an email provider AND the company's postal address are configured (Canada's anti-spam law).
/// - The calculator's results: one email asked for by the visitor, with their consent; the address is not kept.
/// Nothing personal is written to the logs (Law 25): the template's name only.
/// </summary>
public static class EmailReminders
{
    private const string Purpose = "email-reminders.unsubscribe.v1";
    private static readonly TimeSpan Pause = TimeSpan.FromDays(7);

    /// <summary>The link of a reminder email: says which member wants out, without a login, and cannot be guessed.</summary>
    public static string Token(IDataProtectionProvider dp, Guid userId) => dp.CreateProtector(Purpose).Protect(userId.ToString("N"));
    private static Guid? UserOf(IDataProtectionProvider dp, string? token)
    {
        if (token is not { Length: > 20 and < 600 }) return null;
        try { return Guid.ParseExact(dp.CreateProtector(Purpose).Unprotect(token), "N"); }
        catch (Exception e) when (e is CryptographicException or FormatException) { return null; }
    }

    public sealed record Preference(bool Reminders);
    public sealed record UnsubscribeRequest(string? Token);
    /// <param name="Website">Honeypot: a field people never see, filled only by robots.</param>
    public sealed record ResultsRequest(string? Email, bool Consent, NutritionEndpoints.CalcRequest? Answers, string? Website = null);

    public static void MapEmailReminders(this IEndpointRouteBuilder app)
    {
        // Compte: the member's own choice.
        var mine = app.MapGroup("/api/account/email-reminders").WithTags("Account").RequireAuthorization();
        mine.MapGet("/", async (HttpContext http, AppDbContext db) =>
        {
            var id = http.User.UserId();
            return Results.Ok(new Preference(await db.Users.Where(u => u.Id == id).Select(u => u.EmailReminders).FirstOrDefaultAsync()));
        });
        mine.MapPut("/", async (Preference req, HttpContext http, AppDbContext db) =>
        {
            var id = http.User.UserId();
            await db.Users.Where(u => u.Id == id).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailReminders, req.Reminders));
            return Results.Ok(req);
        });

        // The link at the bottom of a reminder: no login. Asked by a button on the page, not by opening the link
        // (mail scanners open links), and always answered the same way.
        app.MapPost("/api/email/unsubscribe", async (UnsubscribeRequest req, AppDbContext db, IDataProtectionProvider dp) =>
        {
            if (UserOf(dp, req.Token) is { } id) await db.Users.Where(u => u.Id == id).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailReminders, false));
            return Results.NoContent();
        }).WithTags("Email").AllowAnonymous().RequireRateLimiting("forms");

        // The calculator's results by email: offered by the site only when emails can be sent.
        app.MapGet("/api/calc/email", (IOptions<EmailOptions> o) => Results.Ok(new { available = o.Value.IsConfigured })).WithTags("Nutrition").AllowAnonymous();
        app.MapPost("/api/calc/email", async (ResultsRequest req, NutritionEngine engine, IEmailService email, IOptions<EmailOptions> o, IConfiguration config, CancellationToken ct) =>
        {
            if (!o.Value.IsConfigured) return Results.Problem("L'envoi par courriel n'est pas disponible pour le moment.", statusCode: 503);
            if (!string.IsNullOrEmpty(req.Website)) return Results.NoContent(); // a robot: answered like a success, nothing sent
            if (!req.Consent) return Results.Problem("Ton accord est requis pour t'envoyer ton bilan.", statusCode: 400);
            var to = req.Email?.Trim();
            if (to is not { Length: > 3 and <= 254 } || !MailAddress.TryCreate(to, out var parsed) || parsed.Address != to) return Results.Problem("Adresse courriel invalide.", statusCode: 400);
            if (req.Answers is not { } r) return Results.Problem("Réponses manquantes.", statusCode: 400);
            if (r.Age is < 18 or > 100) return Results.Problem("Le calcul est offert de 18 à 100 ans.", statusCode: 400);
            var kg = r.WeightKg ?? (r.WeightLb is { } lb ? NutritionEngine.LbToKg(lb) : (double?)null);
            var cm = r.HeightCm ?? (r.HeightFeet is { } ft ? NutritionEngine.FeetInchesToCm(ft, r.HeightInches ?? 0) : (double?)null);
            if (kg is null || cm is null) return Results.Problem("Poids et taille requis.", statusCode: 400);
            NutritionTargets targets;
            try
            {
                // Computed again here from the answers: the email never carries numbers the browser sent.
                targets = engine.Compute(new NutritionProfile(r.Age, r.Sex, kg.Value, cm.Value, r.ActivityLevel, r.Goal, GoalAdjustmentPct: r.GoalAdjustmentPct),
                    r.Exercises?.Select(x => new ExerciseMinutes(x.ActivityCode, x.MinutesPerDay)));
            }
            catch (ArgumentException ex) { return Results.Problem(ex.Message, statusCode: 400); }
            var webUrl = (config["App:WebUrl"] ?? "http://localhost:3000").TrimEnd('/');
            return await email.SendAsync(EmailTemplates.CalculatorResults(to, targets, webUrl), ct)
                ? Results.NoContent()
                : Results.Problem("Le courriel n'a pas pu être envoyé. Réessaie dans un instant.", statusCode: 502);
        }).WithTags("Nutrition").AllowAnonymous().RequireRateLimiting("forms");
    }

    /// <summary>
    /// Stripe says a checkout session expired without a payment. If it was a member's, and they have not paid since,
    /// one reminder. Never throws: the webhook must answer Stripe whatever happens here.
    /// </summary>
    public static async Task AbandonedAsync(Stripe.Checkout.Session s, AppDbContext db, IShopGateway gateway, IEmailService email, EmailOptions mail,
        IDataProtectionProvider dp, StripeOptions stripe, string webUrl, TimeProvider clock, ILogger log, CancellationToken ct = default)
    {
        try
        {
            if (!mail.CanSendReminders || !Guid.TryParse(s.ClientReferenceId, out var userId)) return; // a visitor is never written to
            if (s.Metadata?.ContainsKey(BillingEndpoints.Replaced) == true) return; // closed by us: the member opened another payment page
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
            var now = clock.GetUtcNow();
            if (user is not { EmailReminders: true, Email.Length: > 0 } || (user.LastReminderEmailAt is { } last && now - last < Pause)) return;

            var footer = new EmailTemplates.ReminderFooter($"{webUrl}/desabonnement?jeton={Uri.EscapeDataString(Token(dp, userId))}", mail.PostalAddress.Trim());
            EmailMessage message;
            if (s.Mode == "subscription")
            {
                // Premium since (paid another way, or offered): nothing to remind.
                if (user.OfferedPremiumUntil is { } until && until > now) return;
                var sub = await db.Subscriptions.AsNoTracking().FirstOrDefaultAsync(x => x.UserId == userId, ct);
                if (sub is { IsOngoing: true }) return;
                var plan = s.Metadata is { } m && m.TryGetValue("plan", out var p) && stripe.Prices.ForPlan(p) is not null ? p : null;
                var label = plan switch { "monthly" => "1 mois", "six_months" => "6 mois", "yearly" => "12 mois", _ => null };
                message = EmailTemplates.PaymentReminder(user.Email, label, $"{webUrl}/app/abonnement/paiement{(plan is null ? "" : $"?forfait={plan}")}", footer);
            }
            else if (s.Mode == "payment" && s.Metadata is { } sm && sm.TryGetValue("kind", out var kind) && kind == "shop" && s.CustomerId is { Length: > 0 } customer)
            {
                // An order paid after this checkout was opened (a second try that went through): nothing to remind.
                var opened = new DateTimeOffset(DateTime.SpecifyKind(s.Created, DateTimeKind.Utc));
                if ((await gateway.OrdersAsync(customer, ct)).Any(o => o.At >= opened)) return;
                message = EmailTemplates.CartReminder(user.Email, $"{webUrl}/app/produits", footer);
            }
            else return;

            if (!await email.SendAsync(message, ct)) return;
            user.LastReminderEmailAt = now;
            await db.SaveChangesAsync(ct);
        }
        catch (StripeException e) { log.LogWarning("Rappel non envoyé : {Error}", e.GetType().Name); }
    }
}
