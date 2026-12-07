using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Email;
using IamNutrition.Api.Shop;
using IamNutrition.Core.Nutrition;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace IamNutrition.Tests;

/// <summary>Reminder emails (a payment or an order left unfinished) and the calculator's results by email.</summary>
public sealed class EmailRemindersTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly EmailOptions On = new() { Provider = "resend", ApiKey = "re_test", From = "I AM NUTRITION <bonjour@exemple.com>", PostalAddress = "Entreprise inc., 1, rue Principale, Granby (Québec) J2G 0A0" };

    private async Task<(HttpClient Client, Guid Id, string Email)> MemberAsync()
    {
        var email = $"r{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var id = await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.Where(u => u.Email == email).Select(u => u.Id).SingleAsync();
        return (c, id, email);
    }

    private async Task<int> AbandonAsync(Stripe.Checkout.Session s, EmailOptions mail, FakeEmail emails, TestShopGateway? gateway = null)
    {
        using var scope = factory.Services.CreateScope();
        var sp = scope.ServiceProvider;
        var before = emails.Sent.Count;
        await EmailReminders.AbandonedAsync(s, sp.GetRequiredService<AppDbContext>(), gateway ?? new TestShopGateway(), emails, mail, sp.GetRequiredService<IDataProtectionProvider>(),
            sp.GetRequiredService<IOptions<StripeOptions>>().Value, "https://site.test", TimeProvider.System, NullLogger.Instance);
        return emails.Sent.Count - before;
    }

    private static Stripe.Checkout.Session Subscription(Guid user, string plan = "yearly") =>
        new() { Id = $"cs_test_{Guid.NewGuid():N}", Mode = "subscription", ClientReferenceId = user.ToString(), Created = DateTime.UtcNow.AddHours(-24), Metadata = new() { ["plan"] = plan } };

    [Fact]
    public async Task A_member_who_left_a_payment_gets_one_reminder_with_the_way_out()
    {
        var (_, id, email) = await MemberAsync();
        var emails = new FakeEmail();

        // Not until emails AND the company's postal address are set up.
        Assert.Equal(0, await AbandonAsync(Subscription(id), new EmailOptions(), emails));
        Assert.Equal(0, await AbandonAsync(Subscription(id), new EmailOptions { Provider = On.Provider, ApiKey = On.ApiKey, From = On.From }, emails));
        // A visitor (no account on the session) is never written to.
        Assert.Equal(0, await AbandonAsync(new Stripe.Checkout.Session { Id = "cs_test_visiteur", Mode = "subscription", Created = DateTime.UtcNow }, On, emails));

        Assert.Equal(1, await AbandonAsync(Subscription(id), On, emails));
        var m = emails.LastTo(email)!;
        Assert.Equal("payment-reminder", m.Template);
        Assert.Contains("https://site.test/app/abonnement/paiement?forfait=yearly", m.Text);
        Assert.Contains("(12 mois)", m.Text);
        Assert.Contains("https://site.test/desabonnement?jeton=", m.Text);
        Assert.Contains(On.PostalAddress, m.Text);

        // Several sessions for one visit (a duration changed on the page): still one email, and none for a week.
        Assert.Equal(0, await AbandonAsync(Subscription(id, "monthly"), On, emails));
    }

    [Fact]
    public async Task No_reminder_once_premium_or_after_saying_no()
    {
        var emails = new FakeEmail();

        // Paid in the end (another session went through): nothing to remind.
        var (_, paid, _) = await MemberAsync();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Subscriptions.Add(new Subscription { UserId = paid, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = "active", CurrentPeriodEnd = DateTimeOffset.UtcNow.AddMonths(1) });
            await db.SaveChangesAsync();
        }
        Assert.Equal(0, await AbandonAsync(Subscription(paid), On, emails));

        // Said no in Compte.
        var (client, off, _) = await MemberAsync();
        Assert.True((await client.GetFromJsonAsync<JsonElement>("/api/account/email-reminders")).GetProperty("reminders").GetBoolean());
        (await client.PutAsJsonAsync("/api/account/email-reminders", new { reminders = false })).EnsureSuccessStatusCode();
        Assert.Equal(0, await AbandonAsync(Subscription(off), On, emails));

        // Said no with the link of an email: no login, and a wrong link changes nothing.
        var (other, viaLink, _) = await MemberAsync();
        var anon = factory.NewClient();
        Assert.Equal(HttpStatusCode.NoContent, (await anon.PostAsJsonAsync("/api/email/unsubscribe", new { token = "pas-un-vrai-jeton-pas-un-vrai-jeton" })).StatusCode);
        Assert.True((await other.GetFromJsonAsync<JsonElement>("/api/account/email-reminders")).GetProperty("reminders").GetBoolean());
        string token;
        using (var scope = factory.Services.CreateScope()) token = EmailReminders.Token(scope.ServiceProvider.GetRequiredService<IDataProtectionProvider>(), viaLink);
        Assert.Equal(HttpStatusCode.NoContent, (await anon.PostAsJsonAsync("/api/email/unsubscribe", new { token })).StatusCode);
        Assert.False((await other.GetFromJsonAsync<JsonElement>("/api/account/email-reminders")).GetProperty("reminders").GetBoolean());
        Assert.Equal(0, await AbandonAsync(Subscription(viaLink), On, emails));
    }

    [Fact]
    public async Task A_shop_order_left_at_the_checkout_is_reminded_unless_one_was_paid_since()
    {
        var emails = new FakeEmail();
        var (_, id, email) = await MemberAsync();
        var customer = $"cus_{Guid.NewGuid():N}";
        Stripe.Checkout.Session Shop() => new() { Id = $"cs_test_{Guid.NewGuid():N}", Mode = "payment", ClientReferenceId = id.ToString(), CustomerId = customer, Created = DateTime.UtcNow.AddHours(-24), Metadata = new() { ["kind"] = "shop" } };

        // A second try that went through after this checkout was opened: no reminder.
        var paidSince = new TestShopGateway();
        paidSince.Orders.Add((customer, new OrderRow("in_test", DateTimeOffset.UtcNow.AddHours(-1), 8277, [new OrderLine("Protéine", 1)], null, null)));
        Assert.Equal(0, await AbandonAsync(Shop(), On, emails, paidSince));

        Assert.Equal(1, await AbandonAsync(Shop(), On, emails));
        var m = emails.LastTo(email)!;
        Assert.Equal("cart-reminder", m.Template);
        Assert.Contains("https://site.test/app/produits", m.Text);
        Assert.Contains("Ne plus recevoir ces rappels", m.Html);
    }

    [Fact]
    public async Task The_calculator_results_by_email_wait_for_an_email_provider()
    {
        // This API has no email provider: the site is told not to offer it, and a request is refused.
        var anon = factory.NewClient();
        Assert.False((await anon.GetFromJsonAsync<JsonElement>("/api/calc/email")).GetProperty("available").GetBoolean());
        var answers = new { age = 34, sex = "F", activityLevel = "Active", goal = "Lose", weightKg = 80, heightCm = 172 };
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await anon.PostAsJsonAsync("/api/calc/email", new { email = "visiteur@exemple.com", consent = true, answers })).StatusCode);

        // The email itself: the targets of the engine, a way to continue, and the promise that the address is not kept.
        using var scope = factory.Services.CreateScope();
        var t = scope.ServiceProvider.GetRequiredService<NutritionEngine>().Compute(new NutritionProfile(34, Sex.F, 80, 172, ActivityLevel.Active, Goal.Lose));
        var m = EmailTemplates.CalculatorResults("visiteur@exemple.com", t, "https://site.test");
        Assert.Equal("calculator-results", m.Template);
        Assert.Contains($"Calories par jour : {Math.Round(t.TargetKcal).ToString("N0", System.Globalization.CultureInfo.GetCultureInfo("fr-CA"))} kcal", m.Text);
        Assert.Contains("https://site.test/inscription", m.Text);
        Assert.Contains("nous ne gardons pas ton adresse", m.Text);
        Assert.DoesNotContain("Ne plus recevoir", m.Text); // not a reminder: asked for, sent once
    }
}
