using IamNutrition.Api.Endpoints;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace IamNutrition.Tests;

/// <summary>
/// API started on a real Postgres (a temporary database per test run).
/// Server: TEST_PG env var (default: Host=localhost;Username=postgres;Password=dev).
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string WebhookSecret = "whsec_test_secret";
    public FakeEmail Emails { get; } = new();
    public FakeOpenFoodFacts OpenFoodFacts { get; } = new();
    public FakePush Push { get; } = new();
    public FakeBilling Billing { get; } = new();
    public TestShopGateway Shop { get; } = new();
    public FakeTestPayments TestPayments { get; } = new();
    public FakeExternalIdentity External { get; } = new();
    private readonly string _db = $"iam_test_{Guid.NewGuid():N}";
    private static string Server => Environment.GetEnvironmentVariable("TEST_PG") ?? "Host=localhost;Username=postgres;Password=dev";
    public string ConnectionString => $"{Server};Database={_db}";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Default", ConnectionString);
        builder.UseSetting("Templates:SeedExamples", "false");
        builder.UseSetting("Stripe:WebhookSecret", WebhookSecret);
        builder.UseSetting("Stripe:SecretKey", "sk_test_fake_never_called"); // Stripe "configured": the tests go through FakeBilling
        builder.UseSetting("Stripe:Prices:Monthly", "price_monthly_test");
        builder.UseSetting("Stripe:Prices:Yearly", "price_yearly_test");
        builder.UseSetting("Admin:Email", "admin@test.local");
        builder.UseSetting("Admin:Password", "AdminPass123");
        builder.UseSetting("RateLimits:FormsPer10Min", "1000");
        builder.UseSetting("RateLimits:AuthPerMinute", "10000");
        builder.UseSetting("Push:PublicKey", "test-public-key");
        builder.UseSetting("Push:PrivateKey", "test-private-key");
        builder.UseSetting("Push:Scheduler", "false");
        builder.UseSetting("Push:AllowedHosts:0", "push.test");
        builder.ConfigureTestServices(s =>
        {
            s.RemoveAll<IEmailService>();
            s.RemoveAll<IamNutrition.Api.Notifications.IPushSender>();
            s.AddSingleton<IamNutrition.Api.Notifications.IPushSender>(Push);
            s.RemoveAll<IamNutrition.Api.Billing.IBillingGateway>();
            s.AddSingleton<IamNutrition.Api.Billing.IBillingGateway>(Billing);
            s.RemoveAll<IamNutrition.Api.Shop.IShopGateway>();
            s.AddSingleton<IamNutrition.Api.Shop.IShopGateway>(Shop);
            s.RemoveAll<IamNutrition.Api.Billing.ITestPayments>();
            TestPayments.Billing = Billing;
            s.AddSingleton<IamNutrition.Api.Billing.ITestPayments>(TestPayments);
            s.RemoveAll<IamNutrition.Api.MealPhoto.IMealPhotoAnalyzer>();
            s.AddSingleton<IamNutrition.Api.MealPhoto.IMealPhotoAnalyzer, IamNutrition.Api.MealPhoto.FakeMealPhotoAnalyzer>();
            s.RemoveAll<IamNutrition.Api.MealPhoto.IRecipeIdeas>();
            s.AddSingleton<IamNutrition.Api.MealPhoto.IRecipeIdeas, IamNutrition.Api.MealPhoto.FakeRecipeIdeas>();
            s.RemoveAll<IamNutrition.Api.MealPhoto.INutritionLabelReader>();
            s.AddSingleton<IamNutrition.Api.MealPhoto.INutritionLabelReader, IamNutrition.Api.MealPhoto.FakeNutritionLabelReader>();
            s.RemoveAll<IamNutrition.Api.MealPhoto.IMealTextParser>();
            s.AddSingleton<IamNutrition.Api.MealPhoto.IMealTextParser, IamNutrition.Api.MealPhoto.FakeMealTextParser>();
            s.RemoveAll<IamNutrition.Api.Foods.IOpenFoodFacts>();
            s.AddSingleton<IamNutrition.Api.Foods.IOpenFoodFacts>(OpenFoodFacts);
            s.AddSingleton<IEmailService>(Emails);
            s.RemoveAll<IamNutrition.Api.Auth.IExternalIdentity>();
            s.AddSingleton<IamNutrition.Api.Auth.IExternalIdentity>(External);
        });
    }

    public Task InitializeAsync() => Task.CompletedTask;

    async Task IAsyncLifetime.DisposeAsync()
    {
        await base.DisposeAsync();
        NpgsqlConnection.ClearAllPools();
        await using var conn = new NpgsqlConnection($"{Server};Database=postgres");
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand($"DROP DATABASE IF EXISTS \"{_db}\" WITH (FORCE)", conn);
        await cmd.ExecuteNonQueryAsync();
    }

    public EmailMessage EmailsLast(string to, string template) =>
        Emails.Sent.Last(m => m.To.Equals(to, StringComparison.OrdinalIgnoreCase) && m.Template == template);

    public HttpClient NewClient() => CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
}

/// <summary>Captures notifications; endpoints containing "gone" answer like an expired subscription.</summary>
public sealed class FakePush : IamNutrition.Api.Notifications.IPushSender
{
    public System.Collections.Concurrent.ConcurrentQueue<(string Endpoint, IamNutrition.Api.Notifications.PushMessage Message)> Sent { get; } = new();
    public Task<IamNutrition.Api.Notifications.SendResult> SendAsync(PushDevice device, IamNutrition.Api.Notifications.PushMessage message, CancellationToken ct = default)
    {
        if (device.Endpoint.Contains("gone")) return Task.FromResult(IamNutrition.Api.Notifications.SendResult.Gone);
        Sent.Enqueue((device.Endpoint, message));
        return Task.FromResult(IamNutrition.Api.Notifications.SendResult.Ok);
    }
    public List<string> For(string endpoint) => Sent.Where(x => x.Endpoint == endpoint).Select(x => x.Message.Body).ToList();
}

/// <summary>Stripe for the admin billing tests: payments kept in memory, same rules as the real gateway.</summary>
public sealed class FakeBilling : IamNutrition.Api.Billing.IBillingGateway
{
    private readonly Dictionary<string, (string Customer, IamNutrition.Api.Billing.PaymentRow Row)> _payments = new();
    private readonly HashSet<string> _keys = [];
    public Dictionary<string, Stripe.Subscription> Subscriptions { get; } = new();

    public void AddPayment(string customer, string id, long cents) =>
        _payments[id] = (customer, new(id, DateTimeOffset.UtcNow, cents, 0, "cad", "succeeded", "Abonnement", $"https://pay.stripe.test/{id}"));
    /// <summary>The invoice or checkout session each payment paid (see SourceOfPaymentAsync).</summary>
    public Dictionary<string, string> Sources { get; } = new();
    public void SetRefunded(string id, long cents) => _payments[id] = (_payments[id].Customer, _payments[id].Row with { RefundedCents = cents });
    /// <summary>Runs after a payment was read and before the answer is used: what a slow network does.</summary>
    public Func<IamNutrition.Api.Billing.PaymentRow, Task>? AfterRead { get; set; }
    public async Task<IamNutrition.Api.Billing.PaymentRow> PaymentAsync(string paymentId, CancellationToken ct = default)
    {
        var row = _payments[paymentId].Row;
        if (AfterRead is { } wait) await wait(row);
        return row;
    }
    public Task<string?> SourceOfPaymentAsync(string paymentId, CancellationToken ct = default) => Task.FromResult(Sources.GetValueOrDefault(paymentId));
    public Stripe.Subscription AddSubscription(string customer, string id) => Subscriptions[id] = new Stripe.Subscription
    {
        Id = id, CustomerId = customer, Status = "active", Metadata = new(),
        Items = new Stripe.StripeList<Stripe.SubscriptionItem> { Data = [new Stripe.SubscriptionItem { Price = new Stripe.Price { Id = "price_yearly_test" }, CurrentPeriodEnd = DateTime.UtcNow.AddDays(200) }] },
    };

    public Task<List<IamNutrition.Api.Billing.PaymentRow>> PaymentsAsync(string customerId, CancellationToken ct = default) =>
        Task.FromResult(_payments.Values.Where(p => p.Customer == customerId).Select(p => p.Row).ToList());
    public Task<List<IamNutrition.Api.Billing.InvoiceRow>> InvoicesAsync(string customerId, CancellationToken ct = default) =>
        Task.FromResult(new List<IamNutrition.Api.Billing.InvoiceRow> { new("in_1", "IAM-0001", DateTimeOffset.UtcNow, 7999, "cad", "paid", "https://invoice.stripe.test/in_1", null) });
    public Task<IamNutrition.Api.Billing.PaymentRow> RefundAsync(string customerId, string paymentId, long? amountCents, string note, string requestKey, CancellationToken ct = default)
    {
        if (!_payments.TryGetValue(paymentId, out var p) || p.Customer != customerId) throw new IamNutrition.Api.Billing.BillingRuleException("Ce paiement n'appartient pas à ce membre.");
        if (!_keys.Add(requestKey)) return Task.FromResult(p.Row); // same request sent twice: refunded once
        var left = p.Row.AmountCents - p.Row.RefundedCents;
        if (left <= 0) throw new IamNutrition.Api.Billing.BillingRuleException("Ce paiement ne peut plus être remboursé.");
        if (amountCents is { } a && a > left) throw new IamNutrition.Api.Billing.BillingRuleException("Le montant dépasse ce qu'il reste à rembourser.");
        var row = p.Row with { RefundedCents = p.Row.RefundedCents + (amountCents ?? left) };
        _payments[paymentId] = (customerId, row);
        return Task.FromResult(row);
    }
    public Task<Stripe.Subscription> CancelAsync(string subscriptionId, bool now, CancellationToken ct = default)
    {
        var s = Subscriptions[subscriptionId];
        Check(s.CustomerId, "cancel");
        Changeable(s);
        if (now) { s.Status = "canceled"; s.CancelAtPeriodEnd = false; } else s.CancelAtPeriodEnd = true;
        return Task.FromResult(s);
    }
    public Task<Stripe.Subscription> ResumeAsync(string subscriptionId, CancellationToken ct = default)
    {
        var s = Subscriptions[subscriptionId];
        Changeable(s);
        s.CancelAtPeriodEnd = false;
        return Task.FromResult(s);
    }
    /// <summary>As Stripe answers (checked in the sandbox on 29 December 2026): a canceled subscription cannot be ended again nor resumed.</summary>
    private static void Changeable(Stripe.Subscription s) { if (s.Status == "canceled") throw new Stripe.StripeException("A canceled subscription can only update its cancellation_details and metadata."); }
    /// <summary>Set to make Stripe unavailable for a customer, at a given step ("close", "ongoing", "void", "cancel").</summary>
    public HashSet<(string Customer, string Step)> Down { get; } = [];
    private void Check(string customer, string step) { if (Down.Contains((customer, step))) throw new Stripe.StripeException("indisponible"); }
    public Task<Stripe.Subscription?> SubscriptionAsync(string subscriptionId, CancellationToken ct = default) => Task.FromResult(Subscriptions.GetValueOrDefault(subscriptionId));
    public Task<List<Stripe.Subscription>> OngoingAsync(string customerId, CancellationToken ct = default)
    {
        Check(customerId, "ongoing");
        return Task.FromResult(Subscriptions.Values.Where(s => s.CustomerId == customerId && Subscription.IsOngoingStatus(s.Status)).ToList());
    }

    public Task<List<Stripe.Subscription>> UnfinishedAsync(string customerId, CancellationToken ct = default)
    {
        Check(customerId, "ongoing");
        return Task.FromResult(Subscriptions.Values.Where(s => s.CustomerId == customerId && s.Status is not ("canceled" or "incomplete_expired")).ToList());
    }

    /// <summary>Payment pages, as Stripe keeps them. The waits leave time for a second request to slip in, as the network does.</summary>
    public System.Collections.Concurrent.ConcurrentDictionary<string, Stripe.Checkout.Session> Pages { get; } = new();
    public IEnumerable<Stripe.Checkout.Session> OpenPages(string customer) => Pages.Values.Where(p => p.CustomerId == customer && p.Status == "open");
    public void AddPage(string customer, string mode) { var id = $"cs_{Guid.NewGuid():N}"; Pages[id] = new() { Id = id, CustomerId = customer, Mode = mode, Status = "open" }; }
    public async Task CloseOpenCheckoutsAsync(string customerId, CancellationToken ct = default)
    {
        Check(customerId, "close");
        foreach (var p in OpenPages(customerId).Where(p => p.Mode == "subscription").ToList()) p.Status = "expired";
        await Task.Delay(40, ct);
    }
    public async Task<Stripe.Checkout.Session> OpenCheckoutAsync(Stripe.Checkout.SessionCreateOptions o, CancellationToken ct = default)
    {
        await Task.Delay(40, ct);
        var id = $"cs_{Guid.NewGuid():N}";
        return Pages[id] = new() { Id = id, CustomerId = o.Customer, Mode = o.Mode, Status = "open", ClientSecret = id + "_secret" };
    }
    public List<string> Voided { get; } = [];
    public Task VoidUnpaidAsync(string customerId, CancellationToken ct = default) { Check(customerId, "void"); lock (Voided) Voided.Add(customerId); return Task.CompletedTask; }
}

public sealed class FixedClock(DateTimeOffset now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => now;
}

/// <summary>Open Food Facts stand-in: one known product, one incomplete, everything else not found.</summary>
public sealed class FakeOpenFoodFacts : IamNutrition.Api.Foods.IOpenFoodFacts
{
    public int Calls;
    public Task<(IamNutrition.Api.Foods.OffResult, IamNutrition.Api.Foods.OffProduct?)> GetAsync(string code, CancellationToken ct = default)
    {
        Interlocked.Increment(ref Calls);
        return Task.FromResult(code switch
        {
            "0055000000017" => (IamNutrition.Api.Foods.OffResult.Found, new IamNutrition.Api.Foods.OffProduct(code, "Poitrine de poulet grillée (Test)", false, 165, 31, 0, 3.6, null))!,
            "06038300000016" => (IamNutrition.Api.Foods.OffResult.Incomplete, (IamNutrition.Api.Foods.OffProduct?)null),
            "08714300000017" or "08714300000024" => (IamNutrition.Api.Foods.OffResult.Found, new IamNutrition.Api.Foods.OffProduct(code, "Gomme Pure Fresh (Mentos)", false, 375, 0, 95, 1, null, 1.5, "1 gomme"))!,
            "0068700000014" => (IamNutrition.Api.Foods.OffResult.Found, new IamNutrition.Api.Foods.OffProduct(code, "Lait 2 % (Natrel)", true, 50, 3.4, 4.8, 2, null, 250, null, PackageQuantity: 4000))!,
            _ => (IamNutrition.Api.Foods.OffResult.NotFound, (IamNutrition.Api.Foods.OffProduct?)null),
        });
    }
}

/// <summary>Captures sent emails instead of calling the provider.</summary>
public sealed class FakeEmail : IEmailService
{
    public System.Collections.Concurrent.ConcurrentQueue<EmailMessage> Sent { get; } = new();
    public Task<bool> SendAsync(EmailMessage message, CancellationToken ct = default) { Sent.Enqueue(message); return Task.FromResult(true); }
    public EmailMessage? LastTo(string to) => Sent.LastOrDefault(m => m.To.Equals(to, StringComparison.OrdinalIgnoreCase));
}

public sealed class ApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private async Task<HttpClient> SignedInAsync(string? email = null, string password = "Password123", bool confirmed = true)
    {
        email ??= $"u{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        if (email != "admin@test.local")
        {
            (await c.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
            if (confirmed)
            {
                using var scope = factory.Services.CreateScope();
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true));
            }
        }
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password })).EnsureSuccessStatusCode();
        return c;
    }

    [Fact]
    public async Task Health_and_migrations_and_seed()
    {
        var c = factory.NewClient();
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/health")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/health/ready")).StatusCode);
        var res = await c.GetAsync("/api/meta/activity-levels");
        Assert.Equal("nosniff", res.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("no-store", res.Headers.CacheControl?.ToString());
        Assert.Equal("direct", (await c.GetFromJsonAsync<JsonElement>("/api/meta/rate-key")).GetProperty("via").GetString());
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(1107, await db.Foods.CountAsync(f => f.Source == "dom-excel"));
        // Sodium etc. from the Canadian Nutrient File for most of Dominic's foods (the rest stay unknown rather than guessed).
        Assert.True(await db.Foods.CountAsync(f => f.Source == "dom-excel" && f.SodiumMg != null && f.CnfFoodId != null) > 800);
        Assert.True(await db.Foods.CountAsync(f => f.Source == "dom-excel" && f.Micros != null) > 800);
        Assert.True(await db.Foods.CountAsync(f => f.GlycemicIndex != null) > 350);
        Assert.Equal(30, (await db.Foods.FirstAsync(f => f.Source == "dom-excel" && f.Name == "Carottes naine crues")).GlycemicIndex);
        // Generated photos (one per visual subject, shared by similar foods), served by the web app.
        Assert.Equal("/aliments/riz-brun.webp", (await db.Foods.FirstAsync(f => f.Source == "dom-excel" && f.Name == "Riz brun à grains longs, cuit")).ImageUrl);
        Assert.True(await db.Foods.CountAsync(f => f.ImageUrl != null && f.ImageUrl.StartsWith("/aliments/")) > 400);

        // A database seeded before those columns existed is completed at startup, by name, once.
        var apple = await db.Foods.AsNoTracking().OrderBy(f => f.Id).FirstAsync(f => f.Source == "dom-excel" && f.CnfFoodId != null && f.SodiumMg != null);
        var (na, cnf) = (apple.SodiumMg, apple.CnfFoodId);
        await db.Foods.Where(f => f.Id == apple.Id).ExecuteUpdateAsync(x => x.SetProperty(f => f.SodiumMg, (double?)null).SetProperty(f => f.CnfFoodId, (int?)null));
        db.ChangeTracker.Clear();
        Assert.True(await FoodSeeder.BackfillAsync(db, AppContext.BaseDirectory) >= 1);
        db.ChangeTracker.Clear();
        var again = await db.Foods.AsNoTracking().FirstAsync(f => f.Id == apple.Id);
        Assert.Equal((na, cnf), (again.SodiumMg, again.CnfFoodId));
        Assert.Equal(0, await FoodSeeder.BackfillAsync(db, AppContext.BaseDirectory));
    }

    [Fact]
    public async Task Pro_access_request_validates_dedupes_and_ignores_honeypot()
    {
        var c = factory.NewClient();
        var bad = await c.PostAsJsonAsync("/api/pro/access-requests", new { name = "A", email = "pas-un-courriel", practiceType = "x", consent = false });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        var errs = (await bad.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errors");
        foreach (var k in new[] { "name", "email", "practiceType", "consent" }) Assert.True(errs.TryGetProperty(k, out _), k);

        var body = new { name = "Julie Tremblay", email = "Julie@Clinique.test", practiceType = "kinesiologue", consent = true };
        Assert.Equal(HttpStatusCode.Accepted, (await c.PostAsJsonAsync("/api/pro/access-requests", body)).StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, (await c.PostAsJsonAsync("/api/pro/access-requests", body with { })).StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, (await c.PostAsJsonAsync("/api/pro/access-requests",
            new { name = "Bot", email = "bot@spam.test", practiceType = "autre", consent = true, website = "http://spam" })).StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var rows = await db.ProAccessRequests.Where(x => x.Email == "julie@clinique.test" || x.Email == "bot@spam.test").ToListAsync();
        Assert.Single(rows);
        Assert.Equal("julie@clinique.test", rows[0].Email);
        // One confirmation email, not resent for the duplicate, none for the bot.
        Assert.Single(factory.Emails.Sent, m => m.To == "julie@clinique.test" && m.Template == "pro-access");
        Assert.DoesNotContain(factory.Emails.Sent, m => m.To == "bot@spam.test");

        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/admin/pro-access-requests")).StatusCode);
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var list = await admin.GetFromJsonAsync<JsonElement>("/api/admin/pro-access-requests");
        Assert.Contains(list.EnumerateArray(), x => x.GetProperty("email").GetString() == "julie@clinique.test");
    }

    [Fact]
    public async Task Tracking_journal_weight_habits_dashboard_and_account_lifecycle()
    {
        var email = $"t{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        var today = RecapEndpoints.FirstDay(DateTimeOffset.UtcNow);
        var d = (DateOnly x) => x.ToString("yyyy-MM-dd");

        Assert.Equal(HttpStatusCode.Conflict, (await c.GetAsync("/api/dashboard")).StatusCode);
        (await c.PutAsJsonAsync("/api/profile", new
        {
            firstName = "Test", birthDate = "1990-01-01", sex = "F", heightCm = 168, weightKg = 62,
            activityLevel = "Active", goal = "Lose", exercises = Array.Empty<object>(), unitSystem = "Metric",
        })).EnsureSuccessStatusCode();
        Assert.Equal("Metric", (await c.GetFromJsonAsync<JsonElement>("/api/profile")).GetProperty("unitSystem").GetString());

        var dash = await c.GetFromJsonAsync<JsonElement>($"/api/dashboard?date={d(today)}");
        Assert.True(dash.GetProperty("targets").GetProperty("targetKcal").GetDouble() > 1200);
        Assert.Equal(0, dash.GetProperty("consumed").GetProperty("kcal").GetDouble());
        Assert.Equal(62, dash.GetProperty("latestWeightKg").GetDouble());
        Assert.Equal(5, dash.GetProperty("habits").GetProperty("total").GetInt32());
        Assert.Equal(0, dash.GetProperty("streak").GetInt32());

        // Journal
        var food = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=poulet&take=1"))[0];
        var fid = food.GetProperty("id").GetInt32();
        var portion = food.GetProperty("portion").GetDouble();
        var add = await c.PostAsJsonAsync("/api/journal", new { date = d(today), meal = "Lunch", foodId = fid, quantity = portion });
        Assert.Equal(HttpStatusCode.Created, add.StatusCode);
        var entry = await add.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(food.GetProperty("kcal").GetDouble(), entry.GetProperty("nutrients").GetProperty("kcal").GetDouble(), 3);
        (await c.PostAsJsonAsync("/api/journal", new { date = d(today.AddDays(-1)), meal = "Snack", foodId = fid, quantity = portion })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/journal", new { date = d(today), meal = "Lunch", foodId = fid, quantity = 0 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.GetAsync("/api/journal/2019-01-01")).StatusCode);

        var id = entry.GetProperty("id").GetString();
        var patched = await (await c.PatchAsJsonAsync($"/api/journal/entries/{id}", new { quantity = portion * 2, meal = "Dinner" })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(food.GetProperty("kcal").GetDouble() * 2, patched.GetProperty("nutrients").GetProperty("kcal").GetDouble(), 3);
        var day = await c.GetFromJsonAsync<JsonElement>($"/api/journal/{d(today)}");
        Assert.Equal(4, day.GetProperty("meals").GetArrayLength());
        Assert.Single(day.GetProperty("meals").EnumerateArray().Single(m => m.GetProperty("meal").GetString() == "Dinner").GetProperty("entries").EnumerateArray());
        Assert.Equal(1, (await c.GetFromJsonAsync<JsonElement>("/api/journal/recent-foods")).GetArrayLength());
        Assert.Equal(2, (await c.GetFromJsonAsync<JsonElement>($"/api/dashboard?date={d(today)}")).GetProperty("streak").GetInt32());

        var other = await SignedInAsync();
        (await other.PutAsJsonAsync("/api/profile", new { firstName = "O", birthDate = "1990-01-01", sex = "M", heightCm = 180, weightKg = 80, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await other.DeleteAsync($"/api/journal/entries/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await c.DeleteAsync($"/api/journal/entries/{id}")).StatusCode);

        // Weight: the latest weigh-in updates the profile, an older one does not.
        (await c.PutAsJsonAsync($"/api/weight/{d(today)}", new { weightKg = 61.5 })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync($"/api/weight/{d(today.AddDays(-10))}", new { weightKg = 63 })).EnsureSuccessStatusCode();
        Assert.Equal(61.5, (await c.GetFromJsonAsync<JsonElement>("/api/profile")).GetProperty("weightKg").GetDouble());
        var w = await c.GetFromJsonAsync<JsonElement>("/api/weight?days=30");
        Assert.Equal(2, w.GetProperty("entries").GetArrayLength());
        Assert.Equal(-1.5, w.GetProperty("changeKg").GetDouble(), 2);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync($"/api/weight/{d(today)}", new { weightKg = 10 })).StatusCode);

        // Habits
        var h = await (await c.PutAsJsonAsync($"/api/habits/{d(today)}", new { waterCups = 3, habits = new[] { "steps", "sleep", "inconnu" } })).Content.ReadFromJsonAsync<JsonElement>();
        var done = h.GetProperty("habits").EnumerateArray().ToDictionary(x => x.GetProperty("code").GetString()!, x => x.GetProperty("done").GetBoolean());
        Assert.True(done["steps"] && done["sleep"] && !done["protein"] && !done["water"]);
        Assert.Equal(2, h.GetProperty("done").GetInt32());
        Assert.Equal(3, (await c.GetFromJsonAsync<JsonElement>($"/api/habits/{d(today)}")).GetProperty("waterCups").GetInt32());

        // Fasting: opt-in. Ignored until added; removing it stops counting it.
        h = await (await c.PutAsJsonAsync($"/api/habits/{d(today)}", new { waterCups = 3, habits = new[] { "steps", "fasting" } })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.DoesNotContain(h.GetProperty("habits").EnumerateArray(), x => x.GetProperty("code").GetString() == "fasting");
        Assert.Equal(5, h.GetProperty("total").GetInt32());
        h = await (await c.PutAsJsonAsync($"/api/habits/settings/{d(today)}", new { fasting = true })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(h.GetProperty("fastingEnabled").GetBoolean());
        Assert.Equal(6, h.GetProperty("total").GetInt32());
        h = await (await c.PutAsJsonAsync($"/api/habits/{d(today)}", new { waterCups = 3, habits = new[] { "steps", "fasting" } })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(h.GetProperty("habits").EnumerateArray().Single(x => x.GetProperty("code").GetString() == "fasting").GetProperty("done").GetBoolean());
        Assert.Equal(2, h.GetProperty("done").GetInt32());
        Assert.Equal(6, (await c.GetFromJsonAsync<JsonElement>("/api/dashboard")).GetProperty("habits").GetProperty("total").GetInt32());
        h = await (await c.PutAsJsonAsync($"/api/habits/settings/{d(today)}", new { fasting = false })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(5, h.GetProperty("total").GetInt32());
        Assert.Equal(1, h.GetProperty("done").GetInt32());

        // Account: password, export, deletion
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/account/password", new { currentPassword = "mauvais", newPassword = "Nouveau123" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await c.PostAsJsonAsync("/api/account/password", new { currentPassword = "Password123", newPassword = "nouveau123" })).StatusCode);
        var export = await c.GetAsync("/api/account/export");
        Assert.Contains("attachment", export.Content.Headers.ContentDisposition?.ToString() ?? export.Headers.GetValues("Content-Disposition").First());
        var ex = await export.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(email, ex.GetProperty("account").GetProperty("email").GetString());
        Assert.Equal(2, ex.GetProperty("weights").GetArrayLength());

        var del = new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "nouveau123" }) };
        var badDel = new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "x" }) };
        Assert.Equal(HttpStatusCode.BadRequest, (await c.SendAsync(badDel)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await c.SendAsync(del)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/me")).StatusCode);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.Users.AnyAsync(u => u.Email == email));
        Assert.Equal(1, await db.Profiles.CountAsync(p => p.FirstName == "O"));
    }

    [Fact]
    public async Task Meal_plans_are_premium_typed_and_feed_grocery_and_journal()
    {
        var email = $"mp{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "P", birthDate = "1990-01-01", sex = "F", heightCm = 168, weightKg = 62, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/meal-plans")).StatusCode);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.Users.SingleAsync(u => u.Email == email);
            db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = "active", CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(30) });
            await db.SaveChangesAsync();
        }

        var created = await c.PostAsJsonAsync("/api/meal-plans", new { kind = "Weekly" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var plan = await created.Content.ReadFromJsonAsync<JsonElement>();
        var id = plan.GetProperty("id").GetString();
        Assert.Equal(7, plan.GetProperty("days").GetArrayLength());
        var meal0 = plan.GetProperty("days")[0].GetProperty("meals")[0];
        Assert.Equal(new[] { "Protein", "Protein", "Fat", "Carb", "Carb", "Carb" }, meal0.GetProperty("slots").EnumerateArray().Select(x => x.GetProperty("group").GetString()).ToArray());
        Assert.Equal(3, meal0.GetProperty("snacks").GetArrayLength());

        var protein = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=poulet&group=Protein&take=1"))[0];
        var carb = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=riz&group=Carb&take=1"))[0];
        // Wrong group refused, then fill slot 0 (A) and slot 3 (I) of Monday breakfast, plus a snack.
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync($"/api/meal-plans/{id}/slots", new { dayIndex = 0, meal = "Breakfast", isSnack = false, slot = 0, foodId = carb.GetProperty("id").GetInt32(), quantity = 100 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync($"/api/meal-plans/{id}/slots", new { dayIndex = 7, meal = "Breakfast", isSnack = false, slot = 0, foodId = protein.GetProperty("id").GetInt32(), quantity = 100 })).StatusCode);
        (await c.PutAsJsonAsync($"/api/meal-plans/{id}/slots", new { dayIndex = 0, meal = "Breakfast", isSnack = false, slot = 0, foodId = protein.GetProperty("id").GetInt32(), quantity = protein.GetProperty("portion").GetDouble() })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync($"/api/meal-plans/{id}/slots", new { dayIndex = 0, meal = "Breakfast", isSnack = false, slot = 3, foodId = carb.GetProperty("id").GetInt32(), quantity = carb.GetProperty("portion").GetDouble() })).EnsureSuccessStatusCode();
        var after = await (await c.PutAsJsonAsync($"/api/meal-plans/{id}/slots", new { dayIndex = 0, meal = "Lunch", isSnack = true, slot = 2, foodId = carb.GetProperty("id").GetInt32(), quantity = carb.GetProperty("portion").GetDouble() })).Content.ReadFromJsonAsync<JsonElement>();
        var expected = protein.GetProperty("kcal").GetDouble() + 2 * carb.GetProperty("kcal").GetDouble();
        Assert.Equal(expected, after.GetProperty("days")[0].GetProperty("totals").GetProperty("kcal").GetDouble(), 3);
        Assert.True(after.GetProperty("targets").GetProperty("targetKcal").GetDouble() > 1000);

        // Copy Monday to Tuesday and Wednesday → grocery counts 3 times the protein.
        (await c.PostAsJsonAsync($"/api/meal-plans/{id}/copy-day", new { fromDay = 0, toDays = new[] { 1, 2 } })).EnsureSuccessStatusCode();
        var grocery = await c.GetFromJsonAsync<JsonElement>($"/api/meal-plans/{id}/grocery");
        var proteinItem = grocery.EnumerateArray().Single(gr => gr.GetProperty("group").GetString() == "Protein").GetProperty("items")[0];
        Assert.Equal(3, proteinItem.GetProperty("times").GetInt32());
        Assert.Equal(protein.GetProperty("portion").GetDouble() * 3, proteinItem.GetProperty("totalQuantity").GetDouble(), 1);

        // Clear a slot.
        var cleared = await (await c.PutAsJsonAsync($"/api/meal-plans/{id}/slots", new { dayIndex = 2, meal = "Breakfast", isSnack = false, slot = 0, foodId = (int?)null })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, cleared.GetProperty("days")[2].GetProperty("meals")[0].GetProperty("slots")[0].GetProperty("food").ValueKind);

        // Monday → journal: 3 entries, the snack goes to "Snack".
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        var added = await (await c.PostAsJsonAsync($"/api/meal-plans/{id}/to-journal", new { dayIndex = 0, date = today })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(3, added.GetProperty("added").GetInt32());
        var day = await c.GetFromJsonAsync<JsonElement>($"/api/journal/{today}");
        Assert.Single(day.GetProperty("meals").EnumerateArray().Single(m => m.GetProperty("meal").GetString() == "Snack").GetProperty("entries").EnumerateArray());

        Assert.Single((await c.GetFromJsonAsync<JsonElement>("/api/meal-plans")).EnumerateArray());
        Assert.Equal(HttpStatusCode.NoContent, (await c.DeleteAsync($"/api/meal-plans/{id}")).StatusCode);
    }

    [Fact]
    public async Task Welcome_email_and_password_reset_flow()
    {
        var email = $"r{Guid.NewGuid():N}@test.local";
        await SignedInAsync(email);
        Assert.Equal("welcome", factory.Emails.LastTo(email)?.Template);

        var anon = factory.NewClient();
        // Unknown address: same answer, nothing sent.
        var before = factory.Emails.Sent.Count;
        Assert.Equal(HttpStatusCode.Accepted, (await anon.PostAsJsonAsync("/api/account/forgot-password", new { email = "inconnu@test.local" })).StatusCode);
        Assert.Equal(before, factory.Emails.Sent.Count);

        Assert.Equal(HttpStatusCode.Accepted, (await anon.PostAsJsonAsync("/api/account/forgot-password", new { email = email.ToUpperInvariant() })).StatusCode);
        var mail = factory.EmailsLast(email, "password-reset");
        var link = System.Text.RegularExpressions.Regex.Match(mail.Text, @"https?://\S+/reinitialiser\?\S+").Value;
        var query = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(new Uri(link).Query);
        Assert.Equal(email, query["courriel"].ToString());
        var code = query["code"].ToString();

        Assert.Equal(HttpStatusCode.BadRequest, (await anon.PostAsJsonAsync("/api/account/reset-password", new { email, code = "abc", newPassword = "nouveau123" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await anon.PostAsJsonAsync("/api/account/reset-password", new { email, code, newPassword = "court" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await anon.PostAsJsonAsync("/api/account/reset-password", new { email, code, newPassword = "nouveau123" })).StatusCode);
        // Single use.
        Assert.Equal(HttpStatusCode.BadRequest, (await anon.PostAsJsonAsync("/api/account/reset-password", new { email, code, newPassword = "encore123" })).StatusCode);
        (await anon.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "nouveau123" })).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Pro_portal_clients_questionnaires_plans_and_isolation()
    {
        var proEmail = $"pro{Guid.NewGuid():N}@test.local";
        var pro = await SignedInAsync(proEmail);
        Assert.Equal(HttpStatusCode.Forbidden, (await pro.GetAsync("/api/pro/clients")).StatusCode);

        // Access request → admin grants the role (an account must exist) → email sent.
        (await factory.NewClient().PostAsJsonAsync("/api/pro/access-requests", new { name = "Dre Kim", email = proEmail, practiceType = "nutritionniste", consent = true })).EnsureSuccessStatusCode();
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var req = (await admin.GetFromJsonAsync<JsonElement>("/api/admin/pro-access-requests")).EnumerateArray().Single(x => x.GetProperty("email").GetString() == proEmail);
        Assert.True(req.GetProperty("hasAccount").GetBoolean());
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync($"/api/admin/pro-access-requests/{req.GetProperty("id").GetString()}/grant", null)).StatusCode);
        Assert.Equal("pro-granted", factory.EmailsLast(proEmail, "pro-granted").Template);
        // New sign-in to get the role in the cookie.
        pro = factory.NewClient();
        (await pro.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = proEmail, password = "Password123" })).EnsureSuccessStatusCode();

        var created = await pro.PostAsJsonAsync("/api/pro/clients", new
        {
            firstName = "Sophie", lastName = "Martin", contactEmail = "Sophie@Exemple.test", birthDate = "1996-04-10", sex = "F",
            heightCm = 168, weightKg = 62, activityLevel = "Active", goal = "Lose", exercises = Array.Empty<object>(),
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var client = await created.Content.ReadFromJsonAsync<JsonElement>();
        var cid = client.GetProperty("id").GetString();
        Assert.Equal("sophie@exemple.test", client.GetProperty("contactEmail").GetString());
        Assert.True(client.GetProperty("targets").GetProperty("targetKcal").GetDouble() > 1200);
        Assert.Single((await pro.GetFromJsonAsync<JsonElement>("/api/pro/clients?q=mart")).EnumerateArray());
        Assert.Empty((await pro.GetFromJsonAsync<JsonElement>("/api/pro/clients?q=zzz")).EnumerateArray());

        // Weigh-ins, notes
        (await pro.PutAsJsonAsync($"/api/pro/clients/{cid}/weights/{DateTime.UtcNow:yyyy-MM-dd}", new { weightKg = 61 })).EnsureSuccessStatusCode();
        Assert.Equal(61, (await pro.GetFromJsonAsync<JsonElement>($"/api/pro/clients/{cid}")).GetProperty("weightKg").GetDouble());
        (await pro.PostAsJsonAsync($"/api/pro/clients/{cid}/notes", new { text = "Rencontre initiale." })).EnsureSuccessStatusCode();
        Assert.Single((await pro.GetFromJsonAsync<JsonElement>($"/api/pro/clients/{cid}/notes")).EnumerateArray());

        // Questionnaires: unknown ids dropped.
        var templates = await pro.GetFromJsonAsync<JsonElement>("/api/pro/questionnaires/templates");
        Assert.Equal(2, templates.GetArrayLength());
        var q = await (await pro.PostAsJsonAsync($"/api/pro/clients/{cid}/questionnaires", new { kind = "Evaluation", answers = new Dictionary<string, string> { ["meals"] = "3 repas, 1 collation", ["drink_water"] = "6", ["pirate"] = "x" } })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, q.GetProperty("answers").EnumerateObject().Count());
        (await pro.PostAsJsonAsync($"/api/pro/clients/{cid}/questionnaires", new { kind = "Review", answers = new Dictionary<string, string> { ["adherence"] = "80" } })).EnsureSuccessStatusCode();
        Assert.Equal(2, (await pro.GetFromJsonAsync<JsonElement>($"/api/pro/clients/{cid}/questionnaires")).GetArrayLength());
        Assert.NotEqual(JsonValueKind.Null, (await pro.GetFromJsonAsync<JsonElement>("/api/pro/clients"))[0].GetProperty("lastReview").ValueKind);

        // Client meal plan (same routes as members, no journal copy).
        var plan = await (await pro.PostAsJsonAsync($"/api/pro/clients/{cid}/meal-plans", new { kind = "SingleDay" })).Content.ReadFromJsonAsync<JsonElement>();
        var pid = plan.GetProperty("id").GetString();
        var food = (await pro.GetFromJsonAsync<JsonElement>("/api/foods?q=poulet&group=Protein&take=1"))[0];
        var filled = await (await pro.PutAsJsonAsync($"/api/pro/clients/{cid}/meal-plans/{pid}/slots", new { dayIndex = 0, meal = "Lunch", isSnack = false, slot = 0, foodId = food.GetProperty("id").GetInt32(), quantity = food.GetProperty("portion").GetDouble() })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(food.GetProperty("kcal").GetDouble(), filled.GetProperty("days")[0].GetProperty("totals").GetProperty("kcal").GetDouble(), 3);
        Assert.Equal(HttpStatusCode.NotFound, (await pro.PostAsJsonAsync($"/api/pro/clients/{cid}/meal-plans/{pid}/to-journal", new { dayIndex = 0, date = $"{DateTime.UtcNow:yyyy-MM-dd}" })).StatusCode);

        // Isolation: another pro sees nothing; a member cannot reach the pro routes.
        var otherEmail = $"pro2{Guid.NewGuid():N}@test.local";
        await SignedInAsync(otherEmail);
        (await admin.PostAsJsonAsync($"/api/admin/users/{otherEmail}/roles", new { role = "pro" })).EnsureSuccessStatusCode();
        var other = factory.NewClient();
        (await other.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = otherEmail, password = "Password123" })).EnsureSuccessStatusCode();
        Assert.Empty((await other.GetFromJsonAsync<JsonElement>("/api/pro/clients")).EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/pro/clients/{cid}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/pro/clients/{cid}/meal-plans/{pid}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await (await SignedInAsync()).GetAsync($"/api/pro/clients/{cid}")).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await pro.DeleteAsync($"/api/pro/clients/{cid}")).StatusCode);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.MealPlans.AnyAsync(m => m.Id == Guid.Parse(pid!)));
    }

    [Fact]
    public async Task Plan_templates_are_written_by_admin_scaled_for_members_and_started_as_a_program()
    {
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var created = await admin.PostAsJsonAsync("/api/admin/plan-templates", new { name = "Perte de poids test", kind = "Weekly", goal = "WeightLoss" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var tpl = await created.Content.ReadFromJsonAsync<JsonElement>();
        var id = tpl.GetProperty("id").GetString();
        Assert.Equal(35, tpl.GetProperty("proteinPct").GetInt32());
        Assert.Equal(-0.15, tpl.GetProperty("kcalAdjustmentPct").GetDouble(), 6);

        int protein, fat, carb;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            protein = await db.Foods.Where(f => f.Group == FoodGroup.Protein && f.Unit == FoodUnit.Gram && f.ProteinG > 15).OrderBy(f => f.Id).Select(f => f.Id).FirstAsync();
            fat = await db.Foods.Where(f => f.Group == FoodGroup.Fat && f.Unit != FoodUnit.Unit && f.FatG > 5).OrderBy(f => f.Id).Select(f => f.Id).FirstAsync();
            carb = await db.Foods.Where(f => f.Group == FoodGroup.Carb && f.Unit != FoodUnit.Unit && f.CarbG > 15).OrderBy(f => f.Id).Select(f => f.Id).FirstAsync();
        }
        foreach (var meal in new[] { "Breakfast", "Lunch", "Dinner" })
        {
            (await admin.PutAsJsonAsync($"/api/admin/plan-templates/{id}/slots", new { dayIndex = 0, meal, isSnack = false, slot = 0, foodId = protein, quantity = 100 })).EnsureSuccessStatusCode();
            (await admin.PutAsJsonAsync($"/api/admin/plan-templates/{id}/slots", new { dayIndex = 0, meal, isSnack = false, slot = 2, foodId = fat, quantity = 10 })).EnsureSuccessStatusCode();
            (await admin.PutAsJsonAsync($"/api/admin/plan-templates/{id}/slots", new { dayIndex = 0, meal, isSnack = false, slot = 3, foodId = carb, quantity = 100 })).EnsureSuccessStatusCode();
        }
        // Not publishable until every day is filled and a summary exists; bad splits refused.
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/admin/plan-templates/{id}/meta", new { summary = "Déficit modéré", isPublished = true })).StatusCode);
        (await admin.PostAsJsonAsync($"/api/admin/plan-templates/{id}/copy-day", new { fromDay = 0, toDays = new[] { 1, 2, 3, 4, 5, 6 } })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/admin/plan-templates/{id}/meta", new { proteinPct = 50, carbPct = 50, fatPct = 30 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/admin/plan-templates/{id}/meta", new { kcalAdjustmentPct = -0.5 })).StatusCode);
        var pub = await admin.PutAsJsonAsync($"/api/admin/plan-templates/{id}/meta", new { summary = "Déficit modéré", isPublished = true });
        Assert.Equal(HttpStatusCode.OK, pub.StatusCode);

        // Members: Premium only; portions scaled to their macros.
        var email = $"tp{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        // Every member can browse (the showcase); starting is Premium.
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/api/plan-templates")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsJsonAsync($"/api/plan-templates/{id}/start", new { duration = "Week" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsync($"/api/plan-templates/{id}/copy", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/admin/plan-templates")).StatusCode);
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "T", birthDate = "1988-05-05", sex = "M", heightCm = 180, weightKg = 85, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.Users.SingleAsync(u => u.Email == email);
            db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = "active", CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(30) });
            await db.SaveChangesAsync();
        }
        var list = await c.GetFromJsonAsync<JsonElement>("/api/plan-templates");
        var card = list.EnumerateArray().Single(x => x.GetProperty("id").GetString() == id);
        var personal = card.GetProperty("personal");
        Assert.Equal(personal.GetProperty("maintenanceKcal").GetDouble() * 0.85, personal.GetProperty("targetKcal").GetDouble(), 0);
        Assert.True(personal.GetProperty("weeklyMinKg").GetDouble() < personal.GetProperty("weeklyMaxKg").GetDouble());
        Assert.True(personal.GetProperty("weeklyMaxKg").GetDouble() < 0);

        var detail = await c.GetFromJsonAsync<JsonElement>($"/api/plan-templates/{id}");
        var slot0 = detail.GetProperty("plan").GetProperty("days")[3].GetProperty("meals")[1].GetProperty("slots")[0];
        var q = slot0.GetProperty("quantity").GetDouble();
        Assert.NotEqual(100, q);
        Assert.Equal(0, q % 5, 9);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"/api/plan-templates/{id}/grocery")).StatusCode);

        // "Partir d'un plan type": a copy to edit, no program.
        var mine = await c.PostAsync($"/api/plan-templates/{id}/copy", null);
        Assert.Equal(HttpStatusCode.Created, mine.StatusCode);
        var mineId = (await mine.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("planId").GetString();
        var mineCopy = await c.GetFromJsonAsync<JsonElement>($"/api/meal-plans/{mineId}");
        Assert.EndsWith("(ma version)", mineCopy.GetProperty("name").GetString());
        Assert.Equal(q, mineCopy.GetProperty("days")[3].GetProperty("meals")[1].GetProperty("slots")[0].GetProperty("quantity").GetDouble());

        // Start for a month: plan copied with scaled portions, program opened.
        Assert.Equal(HttpStatusCode.NoContent, (await c.GetAsync("/api/plan-programs/current")).StatusCode);
        var started = await c.PostAsJsonAsync($"/api/plan-templates/{id}/start", new { duration = "Month" });
        Assert.Equal(HttpStatusCode.Created, started.StatusCode);
        var planId = (await started.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("planId").GetString();
        var copy = await c.GetFromJsonAsync<JsonElement>($"/api/meal-plans/{planId}");
        Assert.Equal(q, copy.GetProperty("days")[3].GetProperty("meals")[1].GetProperty("slots")[0].GetProperty("quantity").GetDouble());
        // The copy keeps the template's targets, not the profile's.
        Assert.Equal(personal.GetProperty("targetKcal").GetDouble(), copy.GetProperty("targets").GetProperty("targetKcal").GetDouble());
        Assert.Equal(personal.GetProperty("proteinG").GetDouble(), copy.GetProperty("targets").GetProperty("proteinRefG").GetDouble());
        var prog = await c.GetFromJsonAsync<JsonElement>("/api/plan-programs/current");
        Assert.Equal(28, prog.GetProperty("totalDays").GetInt32());
        Assert.Equal("NoData", prog.GetProperty("status").GetString());
        Assert.True(prog.GetProperty("endMinKg").GetDouble() < 0);

        // A big drop the next day is "ahead" of the expected range.
        var tomorrow = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(1).ToString("yyyy-MM-dd");
        (await c.PutAsJsonAsync($"/api/weight/{tomorrow}", new { weightKg = 82 })).EnsureSuccessStatusCode();
        prog = await c.GetFromJsonAsync<JsonElement>("/api/plan-programs/current");
        Assert.Equal("Ahead", prog.GetProperty("status").GetString());
        Assert.Equal(-3, prog.GetProperty("changeKg").GetDouble(), 6);

        // Starting a day plan ends the month program; a single-day copy.
        var day = await (await c.PostAsJsonAsync($"/api/plan-templates/{id}/start", new { duration = "Day" })).Content.ReadFromJsonAsync<JsonElement>();
        var single = await c.GetFromJsonAsync<JsonElement>($"/api/meal-plans/{day.GetProperty("planId").GetString()}");
        Assert.Equal(1, single.GetProperty("days").GetArrayLength());
        Assert.Equal(1, (await c.GetFromJsonAsync<JsonElement>("/api/plan-programs/current")).GetProperty("totalDays").GetInt32());
        Assert.Equal(HttpStatusCode.NoContent, (await c.PostAsync("/api/plan-programs/current/end", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await c.GetAsync("/api/plan-programs/current")).StatusCode);

        // Unpublished templates are hidden; deleting keeps the member's copy.
        (await admin.PutAsJsonAsync($"/api/admin/plan-templates/{id}/meta", new { isPublished = false })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await c.GetAsync($"/api/plan-templates/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/plan-templates/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"/api/meal-plans/{planId}")).StatusCode);
    }

    [Fact]
    public async Task Barcode_lookup_uses_open_food_facts_once_then_the_database()
    {
        var c = await SignedInAsync();
        Assert.Equal(HttpStatusCode.BadRequest, (await c.GetAsync("/api/foods/barcode/12ab")).StatusCode);
        var before = factory.OpenFoodFacts.Calls;
        // UPC-A (12 digits) is found as EAN-13 with a leading 0.
        var food = await c.GetFromJsonAsync<JsonElement>("/api/foods/barcode/055000000017");
        Assert.Equal("Poitrine de poulet grillée (Test)", food.GetProperty("name").GetString());
        Assert.Equal("Protein", food.GetProperty("group").GetString());
        Assert.Equal(100, food.GetProperty("portion").GetDouble());
        Assert.Equal(JsonValueKind.Null, food.GetProperty("servingQuantity").ValueKind); // the package gives no serving
        var again = await c.GetFromJsonAsync<JsonElement>("/api/foods/barcode/0055000000017");
        Assert.Equal(food.GetProperty("id").GetInt32(), again.GetProperty("id").GetInt32());
        Assert.Equal(before + 2, factory.OpenFoodFacts.Calls); // 12-digit form tried, then 13-digit form; second scan is local
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await c.GetAsync("/api/foods/barcode/06038300000016")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await c.GetAsync("/api/foods/barcode/12345678")).StatusCode);
        // Usable in the journal like any food.
        Assert.Contains((await c.GetFromJsonAsync<JsonElement>("/api/foods?q=poitrine%20poulet%20grillee%20test")).EnumerateArray(), x => x.GetProperty("id").GetInt32() == food.GetProperty("id").GetInt32());
    }

    [Fact]
    public async Task Barcode_proposes_the_package_serving_and_fills_it_for_foods_scanned_before()
    {
        var c = await SignedInAsync();
        var gum = await c.GetFromJsonAsync<JsonElement>("/api/foods/barcode/08714300000017");
        Assert.Equal(1.5, gum.GetProperty("servingQuantity").GetDouble());
        Assert.Equal("1 gomme", gum.GetProperty("servingLabel").GetString());
        Assert.Equal(100, gum.GetProperty("portion").GetDouble());

        // A product saved before servings were kept (null) is completed on its next scan, then never looked up again.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Foods.Add(new Food { Name = "Ancien scan", NormalizedName = "ancien scan", Group = IamNutrition.Core.Nutrition.FoodGroup.Carb, Unit = IamNutrition.Core.Nutrition.FoodUnit.Gram,
                Portion = 100, Kcal = 375, CarbG = 95, Barcode = "08714300000024", Source = "off" });
            await db.SaveChangesAsync();
        }
        var before = factory.OpenFoodFacts.Calls;
        var old = await c.GetFromJsonAsync<JsonElement>("/api/foods/barcode/08714300000024");
        Assert.Equal(1.5, old.GetProperty("servingQuantity").GetDouble());
        await c.GetFromJsonAsync<JsonElement>("/api/foods/barcode/08714300000024");
        Assert.Equal(before + 1, factory.OpenFoodFacts.Calls);
    }

    [Fact]
    public async Task Meal_photo_needs_premium_and_consent_and_returns_matched_foods()
    {
        var email = $"ph{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/journal/photo/status")).StatusCode);
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "P", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.Users.SingleAsync(u => u.Email == email);
            db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = "active", CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(30) });
            await db.SaveChangesAsync();
        }
        var status = await c.GetFromJsonAsync<JsonElement>("/api/journal/photo/status");
        Assert.True(status.GetProperty("enabled").GetBoolean());
        Assert.False(status.GetProperty("consented").GetBoolean());

        static MultipartFormDataContent Photo(string type = "image/jpeg")
        {
            var f = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]);
            f.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue(type);
            return new MultipartFormDataContent { { f, "photo", "repas.jpg" } };
        }
        Assert.Equal(HttpStatusCode.Conflict, (await c.PostAsync("/api/journal/photo", Photo())).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await c.PutAsJsonAsync("/api/journal/photo/consent", new { consent = true })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsync("/api/journal/photo", Photo("image/gif"))).StatusCode);

        var res = await c.PostAsync("/api/journal/photo", Photo());
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        var chicken = body.GetProperty("items")[0];
        Assert.Equal("poitrine de poulet rôtie", chicken.GetProperty("label").GetString());
        Assert.Contains("poulet", chicken.GetProperty("candidates")[0].GetProperty("name").GetString()!, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(120, chicken.GetProperty("quantity").GetDouble());
        Assert.Equal(status.GetProperty("remainingToday").GetInt32() - 1, body.GetProperty("remainingToday").GetInt32());

        // Withdrawing consent blocks new photos.
        (await c.PutAsJsonAsync("/api/journal/photo/consent", new { consent = false })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await c.PostAsync("/api/journal/photo", Photo())).StatusCode);
    }

    private async Task<HttpClient> PremiumMemberAsync(string sex = "F", double weightKg = 60)
    {
        var email = $"pm{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "P", birthDate = "1990-01-01", sex, heightCm = 165, weightKg, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = await db.Users.SingleAsync(u => u.Email == email);
        db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = "active", CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(30) });
        await db.SaveChangesAsync();
        return c;
    }

    [Fact]
    public async Task Admin_dashboard_team_roles_and_audit()
    {
        var member = await SignedInAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync("/api/admin/dashboard")).StatusCode);

        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var dash = await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard");
        Assert.True(dash.GetProperty("users").GetProperty("total").GetInt32() >= 2);
        Assert.Equal(30, dash.GetProperty("signups").GetArrayLength());
        Assert.True(dash.GetProperty("premium").GetProperty("mrr").GetDecimal() >= 0);

        // Content editor: plan types yes, dashboard no; Premium included.
        var email = $"dom{Guid.NewGuid():N}@test.local";
        var dom = await SignedInAsync(email);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync("/api/admin/team/nobody@test.local", new { roles = new[] { "content" } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/admin/team/{email}", new { roles = new[] { "boss" } })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/api/admin/team/{email}", new { roles = new[] { "content" } })).StatusCode);
        dom = factory.NewClient(); // fresh cookie with the role
        (await dom.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK, (await dom.GetAsync("/api/admin/plan-templates")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await dom.GetAsync("/api/admin/dashboard")).StatusCode);
        Assert.True((await dom.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());

        var team = await admin.GetFromJsonAsync<JsonElement>("/api/admin/team");
        Assert.Contains(team.EnumerateArray(), m => m.GetProperty("email").GetString() == email && m.GetProperty("roles")[0].GetString() == "content");
        Assert.Contains(team.EnumerateArray(), m => m.GetProperty("isMe").GetBoolean() && m.GetProperty("roles").EnumerateArray().Any(r => r.GetString() == "admin"));

        // Guards: you cannot remove your own admin role.
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PutAsJsonAsync("/api/admin/team/admin@test.local", new { roles = Array.Empty<string>() })).StatusCode);

        // Everything is in the log.
        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/api/admin/team/{email}", new { roles = Array.Empty<string>() })).StatusCode);
        var audit = await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit");
        Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "role.add" && a.GetProperty("target").GetString() == email);
        Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "role.remove" && a.GetProperty("target").GetString() == email);
    }

    [Fact]
    public async Task Admin_members_search_offer_premium_and_delete()
    {
        var email = $"mbr{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "Mireille", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.False((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/admin/members")).StatusCode);

        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var found = await admin.GetFromJsonAsync<JsonElement>("/api/admin/members?q=mireille");
        var row = found.GetProperty("items").EnumerateArray().Single(m => m.GetProperty("email").GetString() == email);
        Assert.Equal("free", row.GetProperty("access").GetString());
        var id = row.GetProperty("id").GetString();

        // Premium offered until a date: the member gets Premium right away.
        var until = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(30).ToString("yyyy-MM-dd");
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/admin/members/{id}/offer", new { until = "2020-01-01" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync($"/api/admin/members/{id}/offer", new { until, note = "Testeuse" })).StatusCode);
        Assert.True((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());
        Assert.NotEqual(HttpStatusCode.Forbidden, (await c.GetAsync("/api/plan-programs/current")).StatusCode);
        var offered = await admin.GetFromJsonAsync<JsonElement>("/api/admin/members?access=offered");
        Assert.Contains(offered.GetProperty("items").EnumerateArray(), m => m.GetProperty("email").GetString() == email);

        // Detail: counts only, and the history of admin actions on this member.
        var detail = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/members/{id}");
        Assert.Equal("offered", detail.GetProperty("member").GetProperty("access").GetString());
        Assert.Equal("Testeuse", detail.GetProperty("offeredPremiumNote").GetString());
        Assert.True(detail.GetProperty("activity").GetProperty("hasProfile").GetBoolean());
        Assert.Contains(detail.GetProperty("history").EnumerateArray(), a => a.GetProperty("action").GetString() == "premium.offer");

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/members/{id}/offer")).StatusCode);
        Assert.False((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());
        Assert.Equal(HttpStatusCode.Accepted, (await admin.PostAsync($"/api/admin/members/{id}/password-reset", null)).StatusCode);

        // Deletion: not an admin, not yourself.
        var adminId = (await admin.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("id").GetString();
        Assert.Equal(HttpStatusCode.Conflict, (await admin.DeleteAsync($"/api/admin/members/{adminId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/members/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/admin/members/{id}")).StatusCode);
        var audit = await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit");
        Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "member.delete" && a.GetProperty("target").GetString() == email);
    }

    [Fact]
    public async Task Weekly_recap_of_a_first_week_counts_from_the_members_first_day()
    {
        // The day of an instant, as a member in Quebec lives it (winter and summer time).
        Assert.Equal(new DateOnly(2026, 12, 22), RecapEndpoints.FirstDay(new DateTimeOffset(2026, 12, 23, 0, 30, 0, TimeSpan.Zero)));
        Assert.Equal(new DateOnly(2026, 6, 30), RecapEndpoints.FirstDay(new DateTimeOffset(2026, 7, 1, 3, 30, 0, TimeSpan.Zero)));

        var email = $"w{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "W", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var joined = RecapEndpoints.FirstDay(DateTimeOffset.UtcNow); // today, or yesterday in the evening in Quebec
        var days = today.DayNumber - joined.DayNumber + 1;

        // A brand-new member: the week counts from the first day, not seven days that came before the account.
        var first = await c.GetFromJsonAsync<JsonElement>("/api/recap/week");
        Assert.Equal(joined.ToString("yyyy-MM-dd"), first.GetProperty("since").GetString());
        Assert.Equal(days, first.GetProperty("daysSelected").GetInt32());
        Assert.Equal(0, first.GetProperty("daysLogged").GetInt32());
        var perDay = first.GetProperty("habitsPossible").GetInt32() / days;
        Assert.InRange(perDay, 3, 6);

        // Something logged on an earlier day of the week still counts: the first day moves back to it.
        var food = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=pomme&take=1"))[0].GetProperty("id").GetInt32();
        var before = today.AddDays(-3);
        (await c.PostAsJsonAsync("/api/journal", new { date = before.ToString("yyyy-MM-dd"), meal = "Lunch", foodId = food, quantity = 1 })).EnsureSuccessStatusCode();
        var moved = await c.GetFromJsonAsync<JsonElement>("/api/recap/week");
        Assert.Equal(before.ToString("yyyy-MM-dd"), moved.GetProperty("since").GetString());
        Assert.Equal(4, moved.GetProperty("daysSelected").GetInt32());
        Assert.Equal(1, moved.GetProperty("daysLogged").GetInt32());
        Assert.Equal(perDay * 4, moved.GetProperty("habitsPossible").GetInt32());
        // Days picked by the member: one from before the first day is left out.
        var picked = await c.GetFromJsonAsync<JsonElement>($"/api/recap/week?days={today.AddDays(-6):yyyy-MM-dd},{before:yyyy-MM-dd},{today:yyyy-MM-dd}");
        Assert.Equal(2, picked.GetProperty("daysSelected").GetInt32());

        // A member who has been there for more than a week: the seven days, as before.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.CreatedAt, DateTimeOffset.UtcNow.AddDays(-30)));
        }
        var old = await c.GetFromJsonAsync<JsonElement>("/api/recap/week");
        Assert.Equal(JsonValueKind.Null, old.GetProperty("since").ValueKind);
        Assert.Equal(7, old.GetProperty("daysSelected").GetInt32());
        Assert.Equal(perDay * 7, old.GetProperty("habitsPossible").GetInt32());
    }

    [Fact]
    public async Task Food_search_puts_everyday_foods_first_and_proposes_starters()
    {
        var c = await SignedInAsync();
        async Task<string[]> Names(string q) =>
            (await c.GetFromJsonAsync<JsonElement>($"/api/foods?q={Uri.EscapeDataString(q)}")).EnumerateArray().Select(f => f.GetProperty("name").GetString()!).ToArray();

        // "poulet": the chicken people eat every day before the butter chicken; the breast in the first three, not tenth.
        var poulet = await Names("poulet");
        Assert.Contains("Poulet à griller, poitrine, viande, rôtie", poulet[..3]);
        Assert.DoesNotContain("Poulet au beurre", poulet[..3]);
        // "lait": no lettuce before the milks. "pomme": the apple before the fries.
        Assert.All((await Names("lait"))[..5], n => Assert.StartsWith("Lait ", n));
        Assert.StartsWith("Pomme avec pelure", (await Names("pomme"))[0]);
        Assert.Contains("Pain multigrain", (await Names("pain"))[..2]);
        // Several words and accents still work, and take is respected.
        Assert.StartsWith("Boeuf haché, ", (await Names("bœuf haché"))[0]);
        Assert.Equal("Poulet à griller, poitrine, viande, rôtie", (await Names("poitrine de poulet"))[0]);
        Assert.Single((await c.GetFromJsonAsync<JsonElement>("/api/foods?q=riz&take=1")).EnumerateArray());

        // A first entry: usual foods for the meal, each one a real food of the shared list.
        var breakfast = (await c.GetFromJsonAsync<JsonElement>("/api/foods/starters?meal=Breakfast")).EnumerateArray().Select(f => f.GetProperty("name").GetString()!).ToArray();
        Assert.Equal(8, breakfast.Length);
        Assert.Contains("Banane", breakfast);
        Assert.Contains("Oeufs brouillés", breakfast);
        var dinner = (await c.GetFromJsonAsync<JsonElement>("/api/foods/starters?meal=Dinner")).EnumerateArray().ToArray();
        Assert.Equal("Poulet à griller, poitrine, viande, rôtie", dinner[0].GetProperty("name").GetString());
        Assert.All(dinner, f => Assert.False(f.GetProperty("mine").GetBoolean()));
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync("/api/foods/starters")).StatusCode);
    }

    [Fact]
    public async Task Me_lists_the_features_whose_provider_is_switched_off()
    {
        // The rule itself: one code per provider that is off, the label reader under its own code.
        Assert.Empty(Features.Off(mealPhoto: true, label: true, sentence: true, recipeIdeas: true));
        Assert.Equal(["meal-photo", "label", "sentence", "recipe-ideas"], Features.Off(false, false, false, false));
        Assert.Equal(["sentence"], Features.Off(true, true, false, true));

        // This test server has its providers on (fakes): nothing is off.
        var c = await SignedInAsync();
        Assert.Empty((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("off").EnumerateArray());

        // A server without a key, like production before the key is set: the app is told, for a free member too,
        // so that it hides these features instead of locking them behind a payment.
        using var noKey = factory.WithWebHostBuilder(b => b.ConfigureTestServices(x =>
        {
            x.RemoveAll<IamNutrition.Api.MealPhoto.IMealPhotoAnalyzer>();
            x.AddSingleton<IamNutrition.Api.MealPhoto.IMealPhotoAnalyzer, IamNutrition.Api.MealPhoto.DisabledMealPhotoAnalyzer>();
            x.RemoveAll<IamNutrition.Api.MealPhoto.INutritionLabelReader>();
            x.AddSingleton<IamNutrition.Api.MealPhoto.INutritionLabelReader, IamNutrition.Api.MealPhoto.DisabledNutritionLabelReader>();
            x.RemoveAll<IamNutrition.Api.MealPhoto.IMealTextParser>();
            x.AddSingleton<IamNutrition.Api.MealPhoto.IMealTextParser, IamNutrition.Api.MealPhoto.DisabledMealTextParser>();
            x.RemoveAll<IamNutrition.Api.MealPhoto.IRecipeIdeas>();
            x.AddSingleton<IamNutrition.Api.MealPhoto.IRecipeIdeas, IamNutrition.Api.MealPhoto.DisabledRecipeIdeas>();
        }));
        var free = noKey.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
        var email = $"u{Guid.NewGuid():N}@test.local";
        (await free.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await free.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        var me = await free.GetFromJsonAsync<JsonElement>("/api/me");
        Assert.False(me.GetProperty("premium").GetBoolean());
        Assert.Equal(["meal-photo", "label", "sentence", "recipe-ideas"], me.GetProperty("off").EnumerateArray().Select(x => x.GetString()).ToArray());
    }

    [Fact]
    public async Task Admin_moves_a_feature_between_free_and_premium()
    {
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var list = await admin.GetFromJsonAsync<JsonElement>("/api/admin/features");
        var recipes = list.EnumerateArray().Single(f => f.GetProperty("code").GetString() == "recipe-ideas");
        Assert.True(recipes.GetProperty("premium").GetBoolean());
        Assert.Equal(10, recipes.GetProperty("dailyLimit").GetInt32());

        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "F", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/fridge/ideas/status")).StatusCode);
        Assert.False((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("features").GetProperty("recipe-ideas").GetBoolean());
        try
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/features/recipe-ideas", new { premium = false, dailyLimit = 0 })).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync("/api/admin/features/recipe-ideas", new { premium = false, dailyLimit = 3 })).StatusCode);
            var status = await c.GetFromJsonAsync<JsonElement>("/api/fridge/ideas/status");
            Assert.Equal(3, status.GetProperty("dailyLimit").GetInt32());
            Assert.True((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("features").GetProperty("recipe-ideas").GetBoolean());
            var audit = await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit");
            Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "feature.free");
        }
        finally
        {
            (await admin.PutAsJsonAsync("/api/admin/features/recipe-ideas", new { premium = true, dailyLimit = 10 })).EnsureSuccessStatusCode();
        }
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/fridge/ideas/status")).StatusCode);
    }

    [Fact]
    public async Task Content_team_edits_foods_sees_search_misses_and_writes_coach_tips()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "F", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/admin/content/foods")).StatusCode);
        var term = $"zorglub{Guid.NewGuid():N}"[..14];
        Assert.Empty((await c.GetFromJsonAsync<JsonElement>($"/api/foods?q={term}")).EnumerateArray());
        await c.GetAsync($"/api/foods?q={term}");

        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var misses = await admin.GetFromJsonAsync<JsonElement>("/api/admin/content/search-misses");
        Assert.Equal(2, misses.EnumerateArray().Single(m => m.GetProperty("term").GetString() == term).GetProperty("count").GetInt32());

        // Create the missing food: the miss disappears, members find it.
        var create = new { name = $"Galette {term}", group = "Carb", unit = "Gram", portion = 100, kcal = 380, proteinG = 8, carbG = 70, fatG = 7, fibreG = 4, sodiumMg = (double?)null, satFatG = (double?)null, sugarG = (double?)null, glycemicIndex = (int?)null, imageUrl = "/aliments/riz-brun.webp", isActive = true };
        var created = await (await admin.PostAsJsonAsync("/api/admin/content/foods", create)).Content.ReadFromJsonAsync<JsonElement>();
        var id = created.GetProperty("id").GetInt32();
        Assert.DoesNotContain((await admin.GetFromJsonAsync<JsonElement>("/api/admin/content/search-misses")).EnumerateArray(), m => m.GetProperty("term").GetString() == term);
        Assert.Single((await c.GetFromJsonAsync<JsonElement>($"/api/foods?q={term}")).EnumerateArray());

        // Edit then deactivate: logged, hidden from members.
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/admin/content/foods/{id}", create with { portion = 0 })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/api/admin/content/foods/{id}", create with { kcal = 360, isActive = false })).StatusCode);
        Assert.Empty((await c.GetFromJsonAsync<JsonElement>($"/api/foods?q={term}")).EnumerateArray());
        var audit = await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit");
        Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "food.edit" && a.GetProperty("details").GetString()!.Contains("calories"));

        // Coach tip rewritten for "few days logged": the member's recap uses it; empty text = back to default.
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync("/api/admin/content/coach/few-days", new { text = "Note au moins 5 jours, Dom compte sur toi!" })).StatusCode);
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        try
        {
            Assert.Equal("Note au moins 5 jours, Dom compte sur toi!", (await c.GetFromJsonAsync<JsonElement>($"/api/recap/week?end={today}")).GetProperty("tip").GetString());
        }
        finally { (await admin.PutAsJsonAsync("/api/admin/content/coach/few-days", new { text = "" })).EnsureSuccessStatusCode(); }
        Assert.False((await admin.GetFromJsonAsync<JsonElement>("/api/admin/content/coach")).EnumerateArray().Single(x => x.GetProperty("key").GetString() == "few-days").GetProperty("custom").GetBoolean());
    }

    [Fact]
    public async Task Team_publishes_recipes_members_browse_log_and_copy_them()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "R", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/admin/content/recipes")).StatusCode);
        var foods = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=riz")).EnumerateArray().Where(f => !f.GetProperty("recipe").GetBoolean()).Take(2).Select(f => f.GetProperty("id").GetInt32()).ToList();

        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var name = $"Bol {Guid.NewGuid():N}"[..14];
        var edit = new { name, servings = 2, ingredients = foods.Select(id => new { foodId = id, quantity = 150 }).ToArray(), description = "Rapide et nourrissant.", instructions = "Cuire le riz.\nServir.", prepMinutes = 20, imageUrl = "/recettes/bol.webp", isActive = false };
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/content/recipes", edit with { imageUrl = "javascript:x" })).StatusCode);
        var id = (await (await admin.PostAsJsonAsync("/api/admin/content/recipes", edit)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32();

        // Not published yet: members don't see it.
        Assert.Equal(HttpStatusCode.NotFound, (await c.GetAsync($"/api/recipes/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync($"/api/admin/content/recipes/{id}", edit with { isActive = true, servings = 3 })).StatusCode);

        var list = await c.GetFromJsonAsync<JsonElement>("/api/recipes");
        var card = list.EnumerateArray().Single(r => r.GetProperty("food").GetProperty("id").GetInt32() == id);
        Assert.Equal(3, card.GetProperty("servings").GetDouble());
        var page = await c.GetFromJsonAsync<JsonElement>($"/api/recipes/{id}");
        Assert.Equal("Cuire le riz.\nServir.", page.GetProperty("instructions").GetString());
        Assert.Equal(2, page.GetProperty("recipe").GetProperty("ingredients").GetArrayLength());
        // Shared: found in the search like any food, not "mine".
        var hit = (await c.GetFromJsonAsync<JsonElement>($"/api/foods?q={Uri.EscapeDataString(name)}")).EnumerateArray().Single();
        Assert.True(hit.GetProperty("recipe").GetBoolean());
        Assert.False(hit.GetProperty("mine").GetBoolean());

        // Copy into "Mes recettes".
        var copy = await (await c.PostAsJsonAsync($"/api/recipes/{id}/copy", new { })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(copy.GetProperty("food").GetProperty("mine").GetBoolean());
        Assert.Equal(3, copy.GetProperty("servings").GetDouble());

        var audit = await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit");
        Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "recipe.create");
    }

    [Fact]
    public async Task Admin_uploads_a_photo_served_publicly_and_usable_on_a_food()
    {
        static ByteArrayContent Body(byte[] b, string type) { var c = new ByteArrayContent(b); c.Headers.ContentType = new(type); return c; }
        var webp = "RIFF\0\0\0\0WEBPVP8 "u8.ToArray().Concat(new byte[64]).ToArray();
        var member = await SignedInAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await member.PostAsync("/api/admin/content/images", Body(webp, "image/webp"))).StatusCode);

        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await admin.PostAsync("/api/admin/content/images", Body(webp, "image/png"))).StatusCode);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await admin.PostAsync("/api/admin/content/images", Body(new byte[64], "image/webp"))).StatusCode);
        var res = await admin.PostAsync("/api/admin/content/images", Body(webp, "image/webp"));
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var url = (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("url").GetString()!;
        Assert.StartsWith("/api/images/", url);

        var get = await factory.CreateClient().GetAsync(url);
        Assert.Equal(HttpStatusCode.OK, get.StatusCode);
        Assert.Equal("image/webp", get.Content.Headers.ContentType!.MediaType);
        Assert.Equal(webp, await get.Content.ReadAsByteArrayAsync());

        var food = new { name = $"Photo {Guid.NewGuid():N}"[..14], group = "Carb", unit = "Gram", portion = 100, kcal = 100, proteinG = 2, carbG = 22, fatG = 0, fibreG = (double?)null, sodiumMg = (double?)null, satFatG = (double?)null, sugarG = (double?)null, glycemicIndex = (int?)null, imageUrl = url, isActive = false };
        Assert.Equal(HttpStatusCode.Created, (await admin.PostAsJsonAsync("/api/admin/content/foods", food)).StatusCode);
    }

    [Fact]
    public async Task One_sentence_log_needs_premium_and_returns_matched_foods_with_counts()
    {
        var free = await SignedInAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await free.PostAsJsonAsync("/api/journal/text", new { text = "2 oeufs" })).StatusCode);

        var c = await PremiumMemberAsync();
        var status = await c.GetFromJsonAsync<JsonElement>("/api/journal/text/status");
        Assert.True(status.GetProperty("enabled").GetBoolean());
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/journal/text", new { text = "  " })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/journal/text", new { text = new string('a', 301) })).StatusCode);

        // No photo consent needed: nothing but the sentence leaves the app.
        var res = await c.PostAsJsonAsync("/api/journal/text", new { text = "J'ai mangé 150 g riz brun, 2 oeufs brouillés et une banane" });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var items = (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("items");
        Assert.Equal(3, items.GetArrayLength());
        Assert.Contains("riz", items[0].GetProperty("candidates")[0].GetProperty("name").GetString()!, StringComparison.OrdinalIgnoreCase);
        Assert.Equal(150, items[0].GetProperty("quantity").GetDouble());
        var eggs = items[1];
        Assert.Contains("uf", eggs.GetProperty("candidates")[0].GetProperty("name").GetString()!.ToLowerInvariant());
        // Everyday foods first, not compound names or prepared dishes.
        var pick = (await (await c.PostAsJsonAsync("/api/journal/text", new { text = "une pomme et du poulet" })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("items");
        Assert.StartsWith("Pomme avec pelure", pick[0].GetProperty("candidates")[0].GetProperty("name").GetString());
        Assert.DoesNotContain(" au ", pick[1].GetProperty("candidates")[0].GetProperty("name").GetString());
        // Text usage is counted apart from photos.
        var photo = await c.GetFromJsonAsync<JsonElement>("/api/journal/photo/status");
        Assert.Equal(photo.GetProperty("dailyLimit").GetInt32(), photo.GetProperty("remainingToday").GetInt32());
    }

    [Fact]
    public async Task Remaining_protein_suggestions_fit_what_is_left()
    {
        var c = await PremiumMemberAsync();
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        var fill = await c.GetFromJsonAsync<JsonElement>($"/api/journal/fill?date={today}");
        var left = fill.GetProperty("proteinLeftG").GetDouble();
        Assert.Equal(fill.GetProperty("proteinTargetG").GetDouble(), left);
        var items = fill.GetProperty("items");
        Assert.Equal(3, items.GetArrayLength());
        foreach (var it in items.EnumerateArray())
        {
            var n = it.GetProperty("nutrients");
            Assert.True(n.GetProperty("proteinG").GetDouble() <= 40);
            Assert.True(n.GetProperty("proteinG").GetDouble() * 4 >= n.GetProperty("kcal").GetDouble() * 0.5);
            Assert.Equal("Protein", it.GetProperty("food").GetProperty("group").GetString());
        }
        // Same day, same suggestions.
        var again = await c.GetFromJsonAsync<JsonElement>($"/api/journal/fill?date={today}");
        Assert.Equal(items[0].GetProperty("food").GetProperty("id").GetInt32(), again.GetProperty("items")[0].GetProperty("food").GetProperty("id").GetInt32());
    }

    [Fact]
    public async Task Followed_plan_shows_in_the_journal_and_equivalents_keep_the_key_macro()
    {
        var c = await PremiumMemberAsync();
        int chicken, rice;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            chicken = (await db.Foods.FirstAsync(f => f.Source == "dom-excel" && f.Name == "Poulet à griller, poitrine, viande, rôtie")).Id;
            rice = (await db.Foods.FirstAsync(f => f.Source == "dom-excel" && f.Name == "Riz brun à grains longs, cuit")).Id;
        }
        var plan = await (await c.PostAsJsonAsync("/api/meal-plans", new { kind = "Weekly" })).Content.ReadFromJsonAsync<JsonElement>();
        var id = plan.GetProperty("id").GetString();
        var date = new DateOnly(2026, 11, 25); // a Wednesday: day 2
        (await c.PutAsJsonAsync($"/api/meal-plans/{id}/slots", new { dayIndex = 2, meal = "Lunch", isSnack = false, slot = 0, foodId = chicken, quantity = 100 })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync($"/api/meal-plans/{id}/slots", new { dayIndex = 2, meal = "Lunch", isSnack = false, slot = 3, foodId = rice, quantity = 175 })).EnsureSuccessStatusCode();

        Assert.Equal(0, (await c.GetFromJsonAsync<JsonElement>($"/api/journal/planned?date={date:yyyy-MM-dd}")).GetProperty("items").GetArrayLength());
        Assert.Equal(HttpStatusCode.NoContent, (await c.PutAsJsonAsync($"/api/meal-plans/{id}/follow", new { follow = true })).StatusCode);
        var planned = await c.GetFromJsonAsync<JsonElement>($"/api/journal/planned?date={date:yyyy-MM-dd}");
        Assert.Equal(2, planned.GetProperty("dayIndex").GetInt32());
        Assert.Equal(2, planned.GetProperty("items").GetArrayLength());
        Assert.False(planned.GetProperty("items")[0].GetProperty("logged").GetBoolean());

        // "Mangé": the journal entry marks the row as logged.
        (await c.PostAsJsonAsync("/api/journal", new { date = date.ToString("yyyy-MM-dd"), meal = "Lunch", foodId = chicken, quantity = 100 })).EnsureSuccessStatusCode();
        planned = await c.GetFromJsonAsync<JsonElement>($"/api/journal/planned?date={date:yyyy-MM-dd}");
        Assert.True(planned.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("food").GetProperty("id").GetInt32() == chicken).GetProperty("logged").GetBoolean());

        // Another carb at lunch (e.g. after "Remplacer") covers the planned rice.
        int quinoa;
        using (var scope = factory.Services.CreateScope())
            quinoa = (await scope.ServiceProvider.GetRequiredService<AppDbContext>().Foods.FirstAsync(f => f.Source == "dom-excel" && f.Name == "Quinoa, cuit")).Id;
        (await c.PostAsJsonAsync("/api/journal", new { date = date.ToString("yyyy-MM-dd"), meal = "Lunch", foodId = quinoa, quantity = 200 })).EnsureSuccessStatusCode();
        planned = await c.GetFromJsonAsync<JsonElement>($"/api/journal/planned?date={date:yyyy-MM-dd}");
        Assert.All(planned.GetProperty("items").EnumerateArray(), i => Assert.True(i.GetProperty("logged").GetBoolean()));

        // Equivalents of 100 g chicken: protein foods with about the same protein.
        var eq = await c.GetFromJsonAsync<JsonElement>($"/api/foods/{chicken}/equivalents?quantity=100");
        var key = eq.GetProperty("keyMacroG").GetDouble();
        Assert.True(eq.GetProperty("items").GetArrayLength() >= 3);
        foreach (var it in eq.GetProperty("items").EnumerateArray())
        {
            Assert.Equal("Protein", it.GetProperty("food").GetProperty("group").GetString());
            Assert.Equal(key, it.GetProperty("nutrients").GetProperty("proteinG").GetDouble(), key * 0.25 + 3);
        }
        var carbs = await c.GetFromJsonAsync<JsonElement>($"/api/foods/{rice}/equivalents?quantity=175");
        Assert.All(carbs.GetProperty("items").EnumerateArray(), it => Assert.Equal("Carb", it.GetProperty("food").GetProperty("group").GetString()));
        Assert.Equal(HttpStatusCode.BadRequest, (await c.GetAsync($"/api/foods/{rice}/equivalents?quantity=0")).StatusCode);

        // Stop following: nothing planned.
        (await c.PutAsJsonAsync($"/api/meal-plans/{id}/follow", new { follow = false })).EnsureSuccessStatusCode();
        Assert.Null((await c.GetFromJsonAsync<JsonElement>($"/api/journal/planned?date={date:yyyy-MM-dd}")).GetProperty("planId").GetString());
    }

    [Fact]
    public async Task Notifications_register_devices_and_send_due_reminders_once()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "N", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var endpoint = $"https://push.test/{Guid.NewGuid():N}";
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/notifications/devices", new { endpoint = "http://insecure", p256dh = "k", auth = "a" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await c.PostAsJsonAsync("/api/notifications/devices", new { endpoint, p256dh = "key", auth = "auth" })).StatusCode);
        var cfg = await c.GetFromJsonAsync<JsonElement>("/api/notifications");
        Assert.True(cfg.GetProperty("enabled").GetBoolean());
        Assert.Equal(1, cfg.GetProperty("devices").GetInt32());
        Assert.Equal("09:30", cfg.GetProperty("settings").GetProperty("breakfastAt").GetString());

        var settings = new { timeZone = "America/Toronto", mealsEnabled = true, breakfastAt = "09:30", lunchAt = "13:30", dinnerAt = "19:30", weighInEnabled = false, weighInDay = "Monday", weighInAt = "07:30", waterEnabled = false, programEnabled = true, proEnabled = true };
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/notifications/settings", settings with { lunchAt = "23:00" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/notifications/settings", settings with { timeZone = "Mars/Olympus" })).StatusCode);
        (await c.PutAsJsonAsync("/api/notifications/settings", settings)).EnsureSuccessStatusCode();

        // Today in Toronto: 9:45 breakfast missing → reminder; 13:45 lunch already logged → none.
        var tz = TimeZoneInfo.FindSystemTimeZoneById("America/Toronto");
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, tz).DateTime);
        var fid = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=pomme&take=1"))[0].GetProperty("id").GetInt32();
        (await c.PostAsJsonAsync("/api/journal", new { date = today.ToString("yyyy-MM-dd"), meal = "Lunch", foodId = fid, quantity = 1 })).EnsureSuccessStatusCode();
        async Task Run(int h, int m)
        {
            var local = today.ToDateTime(new TimeOnly(h, m));
            var at = new DateTimeOffset(local, tz.GetUtcOffset(local)).ToUniversalTime();
            using var scope = factory.Services.CreateScope();
            var sp = scope.ServiceProvider;
            var db = sp.GetRequiredService<AppDbContext>();
            var clock = new FixedClock(at);
            var runner = new IamNutrition.Api.Notifications.ReminderRunner(db, new IamNutrition.Api.Notifications.Notifier(db, factory.Push, clock), sp.GetRequiredService<NutritionEngine>(), clock);
            await runner.RunOnceAsync();
        }
        await Run(9, 45);
        var got = factory.Push.For(endpoint);
        Assert.Equal(new[] { "As-tu noté ton déjeuner ?" }, got);
        await Run(9, 50); // same day: not twice
        await Run(13, 45);
        Assert.DoesNotContain("As-tu noté ton dîner ?", factory.Push.For(endpoint));
        Assert.Equal(got.Count, factory.Push.For(endpoint).Count);

        Assert.Equal(1, (await (await c.PostAsync("/api/notifications/test", null)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("sent").GetInt32());

        // An expired subscription is removed on the next send.
        var gone = $"https://push.test/gone-{Guid.NewGuid():N}";
        (await c.PostAsJsonAsync("/api/notifications/devices", new { endpoint = gone, p256dh = "key", auth = "auth" })).EnsureSuccessStatusCode();
        await c.PostAsync("/api/notifications/test", null);
        Assert.Equal(1, (await c.GetFromJsonAsync<JsonElement>("/api/notifications")).GetProperty("devices").GetInt32());
        (await c.SendAsync(new HttpRequestMessage(HttpMethod.Delete, "/api/notifications/devices") { Content = JsonContent.Create(new { endpoint }) })).EnsureSuccessStatusCode();
        Assert.Equal(0, (await c.GetFromJsonAsync<JsonElement>("/api/notifications")).GetProperty("devices").GetInt32());
    }

    [Fact]
    public async Task Fridge_tracks_expiry_use_restock_and_reminds()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "F", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var tz = TimeZoneInfo.FindSystemTimeZoneById("America/Toronto");
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, tz).DateTime);
        string D(DateOnly x) => x.ToString("yyyy-MM-dd");
        var apple = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=pomme&take=1"))[0].GetProperty("id").GetInt32();

        async Task<JsonElement> Add(object body) { var r = await c.PostAsJsonAsync($"/api/fridge?today={D(today)}", body); r.EnsureSuccessStatusCode(); return await r.Content.ReadFromJsonAsync<JsonElement>(); }
        var milk = await Add(new { name = "Lait 2 %", quantity = 2, unit = "l", location = "Fridge", expiresOn = D(today.AddDays(1)) });
        Assert.Equal("soon", milk.GetProperty("status").GetString());
        var apples = await Add(new { foodId = apple, quantity = 6, unit = "unité(s)", location = "Fridge" });
        Assert.False(string.IsNullOrEmpty(apples.GetProperty("name").GetString()));
        await Add(new { name = "Yogourt", location = "Fridge", expiresOn = D(today.AddDays(-1)) });
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync($"/api/fridge?today={D(today)}", new { name = "", location = "Fridge" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync($"/api/fridge?today={D(today)}", new { name = "X", location = "Fridge", expiresOn = D(today.AddYears(5)) })).StatusCode);

        var f = await c.GetFromJsonAsync<JsonElement>($"/api/fridge?today={D(today)}");
        Assert.Equal(3, f.GetProperty("items").GetArrayLength());
        Assert.Equal("expired", f.GetProperty("items")[0].GetProperty("status").GetString()); // sorted by days left
        Assert.Equal(2, f.GetProperty("expiringSoon").GetInt32());

        // Not used for 14 days (as seen from the future), then logging the food in the journal counts as a use.
        var later = await c.GetFromJsonAsync<JsonElement>($"/api/fridge?today={D(today.AddDays(1))}");
        Assert.Equal(D(today), later.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("foodId").ValueKind == JsonValueKind.Number).GetProperty("addedOn").GetString());
        (await c.PostAsJsonAsync("/api/journal", new { date = D(today), meal = "Snack", foodId = apple, quantity = 150 })).EnsureSuccessStatusCode();
        f = await c.GetFromJsonAsync<JsonElement>($"/api/fridge?today={D(today)}");
        Assert.Equal(D(today), f.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("foodId").ValueKind == JsonValueKind.Number).GetProperty("lastUsedOn").GetString());

        // Finished → "À racheter" → bought again (also through the grocery bulk add).
        var id = milk.GetProperty("id").GetString();
        (await c.PostAsJsonAsync($"/api/fridge/{id}/out", new { today = D(today) })).EnsureSuccessStatusCode();
        f = await c.GetFromJsonAsync<JsonElement>($"/api/fridge?today={D(today)}");
        Assert.Equal("Lait 2 %", f.GetProperty("toBuy")[0].GetProperty("name").GetString());
        Assert.Equal(2, f.GetProperty("items").GetArrayLength());
        (await c.PostAsJsonAsync("/api/fridge/bulk", new { today = D(today), items = new[] { new { name = "Lait 2 %", location = "Fridge", expiresOn = D(today.AddDays(10)) }, new { name = "Épinards", location = "Fridge", expiresOn = D(today.AddDays(2)) } } })).EnsureSuccessStatusCode();
        f = await c.GetFromJsonAsync<JsonElement>($"/api/fridge?today={D(today)}");
        Assert.Equal(0, f.GetProperty("toBuy").GetArrayLength());
        Assert.Equal(4, f.GetProperty("items").GetArrayLength());

        // Someone else cannot touch it.
        var other = await SignedInAsync();
        (await other.PutAsJsonAsync("/api/profile", new { firstName = "O", birthDate = "1990-01-01", sex = "M", heightCm = 180, weightKg = 80, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync($"/api/fridge/{id}/out", new { today = D(today) })).StatusCode);
        Assert.Equal(0, (await other.GetFromJsonAsync<JsonElement>("/api/fridge")).GetProperty("items").GetArrayLength());

        // 17 h reminder: what expires within 2 days (yogourt already expired, épinards in 2 days).
        var endpoint = $"https://push.test/{Guid.NewGuid():N}";
        (await c.PostAsJsonAsync("/api/notifications/devices", new { endpoint, p256dh = "key", auth = "auth" })).EnsureSuccessStatusCode();
        var local = today.ToDateTime(new TimeOnly(17, 5));
        var at = new DateTimeOffset(local, tz.GetUtcOffset(local)).ToUniversalTime();
        using (var scope = factory.Services.CreateScope())
        {
            var sp = scope.ServiceProvider;
            var db = sp.GetRequiredService<AppDbContext>();
            var clock = new FixedClock(at);
            await new IamNutrition.Api.Notifications.ReminderRunner(db, new IamNutrition.Api.Notifications.Notifier(db, factory.Push, clock), sp.GetRequiredService<NutritionEngine>(), clock).RunOnceAsync();
        }
        // "Mon frigo" was removed from the app: no more fridge reminders.
        Assert.DoesNotContain(factory.Push.For(endpoint), m => m.StartsWith("À utiliser bientôt"));
        Assert.Equal(4, (await (await c.GetAsync("/api/account/export")).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("fridge").GetArrayLength());
    }

    [Fact]
    public async Task Badges_show_progress_and_unlock_from_what_the_member_did()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "B", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var badges = await c.GetFromJsonAsync<JsonElement>("/api/badges");
        Assert.All(badges.EnumerateArray(), b => Assert.False(b.GetProperty("earned").GetBoolean()));

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var food = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=pomme&take=1"))[0].GetProperty("id").GetInt32();
        for (var k = 0; k < 3; k++)
            (await c.PostAsJsonAsync("/api/journal", new { date = today.AddDays(-k).ToString("yyyy-MM-dd"), meal = "Snack", foodId = food, quantity = 1 })).EnsureSuccessStatusCode();
        badges = await c.GetFromJsonAsync<JsonElement>("/api/badges");
        JsonElement Get(string code) => badges.EnumerateArray().Single(b => b.GetProperty("code").GetString() == code);
        Assert.True(Get("first").GetProperty("earned").GetBoolean());
        Assert.Equal(3, Get("streak7").GetProperty("progress").GetInt32());
        Assert.False(Get("streak7").GetProperty("earned").GetBoolean());
        DateOnly[] run = [new(2026, 1, 1), new(2026, 1, 3), new(2026, 1, 4), new(2026, 1, 5), new(2026, 1, 6), new(2026, 1, 6)];
        Assert.Equal(4, Streaks.Longest(run, freeze: false));
        Assert.Equal(5, Streaks.Longest(run)); // Jan 2 forgiven
    }

    [Fact]
    public async Task Dashboard_shows_the_streak_protected_after_one_missed_day()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "Gel", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var food = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=riz")).EnumerateArray().First().GetProperty("id").GetInt32();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        foreach (var back in new[] { 2, 3 })
            (await c.PostAsJsonAsync("/api/journal", new { date = today.AddDays(-back).ToString("yyyy-MM-dd"), meal = "Lunch", foodId = food, quantity = 100 })).EnsureSuccessStatusCode();
        var d = await c.GetFromJsonAsync<JsonElement>($"/api/dashboard?date={today:yyyy-MM-dd}");
        Assert.Equal(2, d.GetProperty("streak").GetInt32());
        Assert.True(d.GetProperty("streakFrozenYesterday").GetBoolean());
        (await c.PostAsJsonAsync("/api/journal", new { date = today.ToString("yyyy-MM-dd"), meal = "Lunch", foodId = food, quantity = 100 })).EnsureSuccessStatusCode();
        d = await c.GetFromJsonAsync<JsonElement>($"/api/dashboard?date={today:yyyy-MM-dd}");
        Assert.Equal(3, d.GetProperty("streak").GetInt32());
        Assert.False(d.GetProperty("streakFrozenYesterday").GetBoolean());
    }

    [Fact]
    public async Task Journal_add_sent_twice_with_the_same_client_id_creates_one_entry()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "Off", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var food = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=riz")).EnumerateArray().First().GetProperty("id").GetInt32();
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        var add = new { date = today, meal = "Lunch", foodId = food, quantity = 100, clientId = Guid.NewGuid() };
        var first = await c.PostAsJsonAsync("/api/journal", add);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        var again = await c.PostAsJsonAsync("/api/journal", add);
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        Assert.Equal((await first.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid(), (await again.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid());
        var day = await c.GetFromJsonAsync<JsonElement>($"/api/journal/{today}");
        Assert.Equal(1, day.GetProperty("meals").EnumerateArray().Sum(m => m.GetProperty("entries").GetArrayLength()));
    }

    [Fact]
    public async Task Starter_recipes_are_created_once_then_published_once_with_values_from_the_food_list()
    {
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<IamNutrition.Api.Data.AppDbContext>();
            var log = Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance;
            await IamNutrition.Api.Data.RecipeSeeder.SeedAsync(db, log);
            Assert.Equal(0, await IamNutrition.Api.Data.RecipeSeeder.SeedAsync(db, log)); // once only
        }
        var admin0 = await SignedInAsync("admin@test.local", "AdminPass123");
        JsonElement Pate(JsonElement list) => list.EnumerateArray().First(r => r.GetProperty("card").GetProperty("food").GetProperty("name").GetString() == "Pâté chinois allégé");
        var member0 = await SignedInAsync();
        bool Visible(JsonElement list) => list.EnumerateArray().Any(r => r.GetProperty("food").GetProperty("name").GetString() == "Pâté chinois allégé");
        if (!Pate(await admin0.GetFromJsonAsync<JsonElement>("/api/admin/content/recipes")).GetProperty("isActive").GetBoolean())
            Assert.False(Visible(await member0.GetFromJsonAsync<JsonElement>("/api/recipes"))); // a draft is not shown to members
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<IamNutrition.Api.Data.AppDbContext>();
            await IamNutrition.Api.Data.RecipeSeeder.PublishAsync(db);
            Assert.Equal(0, await IamNutrition.Api.Data.RecipeSeeder.PublishAsync(db)); // once only
        }
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var rows = (await admin.GetFromJsonAsync<JsonElement>("/api/admin/content/recipes")).EnumerateArray().ToList();
        string[] names = ["Gruau aux bleuets et yogourt grec", "Omelette épinards et cheddar", "Bol poulet, riz brun et brocoli", "Salade de thon et pois chiches", "Chili de dinde aux lentilles",
            "Saumon, patate douce et asperges", "Pâté chinois allégé", "Sauté de tofu et légumes sur quinoa", "Spaghetti de blé entier, sauce à la dinde", "Smoothie banane et beurre d'arachide"];
        foreach (var n in names) Assert.Contains(rows, r => r.GetProperty("card").GetProperty("food").GetProperty("name").GetString() == n);
        var pate = rows.First(r => r.GetProperty("card").GetProperty("food").GetProperty("name").GetString() == "Pâté chinois allégé");
        Assert.True(pate.GetProperty("isActive").GetBoolean());
        Assert.Equal(4, pate.GetProperty("card").GetProperty("servings").GetDouble());
        Assert.InRange(pate.GetProperty("card").GetProperty("food").GetProperty("kcal").GetDouble(), 480, 560);
        Assert.InRange(pate.GetProperty("card").GetProperty("food").GetProperty("proteinG").GetDouble(), 36, 44);
        Assert.Equal("/recettes/chili-dinde-lentilles.webp", rows.First(r => r.GetProperty("card").GetProperty("food").GetProperty("name").GetString() == "Chili de dinde aux lentilles").GetProperty("card").GetProperty("food").GetProperty("imageUrl").GetString());

        // Published: every member sees them in Recettes.
        Assert.True(Visible(await member0.GetFromJsonAsync<JsonElement>("/api/recipes")));
    }

    [Fact]
    public async Task Admin_deletes_an_unused_food_or_recipe_but_not_one_in_use()
    {
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var name = $"Jetable {Guid.NewGuid():N}"[..16];
        var edit = new { name, group = "Carb", unit = "Gram", portion = 100, kcal = 100, proteinG = 2, carbG = 22, fatG = 0, fibreG = (double?)null, sodiumMg = (double?)null, satFatG = (double?)null, sugarG = (double?)null, glycemicIndex = (int?)null, imageUrl = (string?)null, isActive = true };
        var foodId = (await (await admin.PostAsJsonAsync("/api/admin/content/foods", edit)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32();

        // A recipe uses it: the food cannot be deleted, the message says why.
        var recipe = new { name = $"Recette {name}", servings = 1, ingredients = new[] { new { foodId, quantity = 100 } }, description = (string?)null, instructions = (string?)null, prepMinutes = (int?)null, imageUrl = (string?)null, isActive = true };
        var recipeId = (await (await admin.PostAsJsonAsync("/api/admin/content/recipes", recipe)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32();
        var blocked = await admin.DeleteAsync($"/api/admin/content/foods/{foodId}");
        Assert.Equal(HttpStatusCode.Conflict, blocked.StatusCode);
        Assert.Contains("1 recette", await blocked.Content.ReadAsStringAsync());

        // A member logged the recipe: it cannot be deleted either.
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "S", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await c.DeleteAsync($"/api/admin/content/recipes/{recipeId}")).StatusCode);
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        var entry = await (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Lunch", foodId = recipeId, quantity = 1 })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(HttpStatusCode.Conflict, (await admin.DeleteAsync($"/api/admin/content/recipes/{recipeId}")).StatusCode);

        // The entry removed: the recipe goes, then the food.
        (await c.DeleteAsync($"/api/journal/entries/{entry.GetProperty("id").GetGuid()}")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/content/recipes/{recipeId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/content/foods/{foodId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/admin/content/foods/{foodId}")).StatusCode);
        var audit = await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit");
        Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "food.delete" && a.GetProperty("target").GetString() == name);
    }

    [Fact]
    public async Task Admin_sends_a_notification_to_members_who_kept_news_on_at_most_three_a_day()
    {
        async Task<(HttpClient Client, string Endpoint)> WithDeviceAsync(HttpClient c, bool profile = true)
        {
            if (profile) (await c.PutAsJsonAsync("/api/profile", new { firstName = "B", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
            var endpoint = $"https://push.test/{Guid.NewGuid():N}";
            (await c.PostAsJsonAsync("/api/notifications/devices", new { endpoint, p256dh = "key", auth = "auth" })).EnsureSuccessStatusCode();
            return (c, endpoint);
        }
        var (a, ea) = await WithDeviceAsync(await SignedInAsync());
        var (b, eb) = await WithDeviceAsync(await SignedInAsync());
        var settings = new { timeZone = "America/Toronto", mealsEnabled = true, breakfastAt = "09:30", lunchAt = "13:30", dinnerAt = "19:30", weighInEnabled = false, weighInDay = "Monday", weighInAt = "07:30", waterEnabled = false, programEnabled = true, proEnabled = true, newsEnabled = false };
        (await b.PutAsJsonAsync("/api/notifications/settings", settings)).EnsureSuccessStatusCode();
        var (admin, eAdmin) = await WithDeviceAsync(await SignedInAsync("admin@test.local", "AdminPass123"), profile: false);

        var draft = new { title = "Nouvelles recettes", body = "10 recettes viennent d'arriver dans l'app.", url = "/app/recettes", audience = "free" };
        Assert.Equal(HttpStatusCode.Forbidden, (await a.PostAsJsonAsync("/api/admin/broadcasts", draft)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/broadcasts", draft with { url = "https://ailleurs.example" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/broadcasts", draft with { title = "A" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/broadcasts", draft with { audience = "tout le monde" })).StatusCode);

        // Test: the admin's own device only.
        (await admin.PostAsJsonAsync("/api/admin/broadcasts/test", draft)).EnsureSuccessStatusCode();
        Assert.Contains(draft.body, factory.Push.For(eAdmin));
        Assert.Empty(factory.Push.For(ea));

        // Free members: A gets it; B turned "Nouvelles" off; the admin (staff = Premium) is not in this audience.
        var res = await (await admin.PostAsJsonAsync("/api/admin/broadcasts", draft)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(res.GetProperty("members").GetInt32() >= 1);
        Assert.Single(factory.Push.For(ea));
        Assert.Empty(factory.Push.For(eb));
        Assert.Single(factory.Push.For(eAdmin));

        // Premium: the admin; then everyone; the 4th send of the day is refused.
        (await admin.PostAsJsonAsync("/api/admin/broadcasts", draft with { audience = "premium", body = "Pour les membres Premium." })).EnsureSuccessStatusCode();
        Assert.Contains("Pour les membres Premium.", factory.Push.For(eAdmin));
        Assert.Single(factory.Push.For(ea));
        (await admin.PostAsJsonAsync("/api/admin/broadcasts", draft with { audience = "all", body = "Pour tout le monde." })).EnsureSuccessStatusCode();
        Assert.Contains("Pour tout le monde.", factory.Push.For(ea));
        Assert.Empty(factory.Push.For(eb));
        Assert.Equal((HttpStatusCode)429, (await admin.PostAsJsonAsync("/api/admin/broadcasts", draft)).StatusCode);

        var state = await admin.GetFromJsonAsync<JsonElement>("/api/admin/broadcasts");
        Assert.Equal(3, state.GetProperty("sentLast24h").GetInt32());
        Assert.Equal("Nouvelles recettes", state.GetProperty("history")[0].GetProperty("title").GetString());
        Assert.True(state.GetProperty("reach").GetProperty("all").GetInt32() >= 2);
    }

    [Fact]
    public void Streak_freeze_forgives_one_missed_day_per_week()
    {
        // Monday 2026-06-01. Logged Mon, Tue, (Wed missed), Thu, Fri.
        static DateOnly D(int day) => new(2026, 6, day);
        var logged = new HashSet<DateOnly> { D(1), D(2), D(4), D(5) };
        Assert.Equal(new Streaks.Info(4, false, true, DaysSinceActive: 0), Streaks.Current(logged, D(5)));
        // Saturday, nothing yet: still 4 (counts from Friday). Sunday with Saturday missed too: the week's freeze is spent, the streak ends.
        Assert.Equal(4, Streaks.Current(logged, D(6)).Count);
        Assert.Equal(0, Streaks.Current(logged, D(7)).Count);
        // Thursday morning, nothing yet today: Wednesday is frozen, the streak of 2 holds until tonight.
        Assert.Equal(new Streaks.Info(2, true, true, DaysSinceActive: 2), Streaks.Current(new HashSet<DateOnly> { D(1), D(2) }, D(4)));
        // Two days missed in a row: not forgiven.
        Assert.Equal(0, Streaks.Current(new HashSet<DateOnly> { D(1), D(2) }, D(5)).Count);
        // A missed day in each of two different weeks: both forgiven. Sun May 31 missed (week of May 25), Wed Jun 3 missed.
        var two = new HashSet<DateOnly> { new(2026, 5, 29), new(2026, 5, 30), D(1), D(2), D(4) };
        Assert.Equal(5, Streaks.Current(two, D(4)).Count);
        // Two missed days in the same week (Tue and Thu): the first one takes the freeze, the second starts the streak again.
        Assert.Equal(1, Streaks.Current(new HashSet<DateOnly> { D(1), D(3), D(5) }, D(5)).Count);
        Assert.Equal(2, Streaks.Current(new HashSet<DateOnly> { D(1), D(3), D(5) }, D(3)).Count);
        Assert.Equal(new Streaks.Info(0, false, false), Streaks.Current(new HashSet<DateOnly>(), D(5)));
        // Days since the last active day, for the word of welcome after an absence: null when nothing was ever logged.
        Assert.Null(Streaks.Current(new HashSet<DateOnly>(), D(5)).DaysSinceActive);
        Assert.Equal(1, Streaks.Current(logged, D(6)).DaysSinceActive);
        // The Wednesday after: five days away, streak gone, and a new week whose forgiven day is unused.
        Assert.Equal(new Streaks.Info(0, false, false, DaysSinceActive: 5), Streaks.Current(logged, D(10)));
    }

    [Fact]
    public async Task Week_story_counts_days_protein_and_the_food_of_the_week()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "Julie", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        string D(DateOnly x) => x.ToString("yyyy-MM-dd");
        var yogurt = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=yogourt%20grec&take=1"))[0];
        var chicken = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=poitrine%20poulet&take=1"))[0];
        async Task Log(DateOnly d, string meal, JsonElement f, double q) =>
            (await c.PostAsJsonAsync("/api/journal", new { date = D(d), meal, foodId = f.GetProperty("id").GetInt32(), quantity = q })).EnsureSuccessStatusCode();
        await Log(today, "Breakfast", yogurt, 175);
        await Log(today.AddDays(-1), "Breakfast", yogurt, 175);
        await Log(today.AddDays(-1), "Dinner", chicken, 300);

        var s = await c.GetFromJsonAsync<JsonElement>($"/api/recap/story?end={D(today)}");
        Assert.Equal("Julie", s.GetProperty("firstName").GetString());
        Assert.Equal(2, s.GetProperty("daysLogged").GetInt32());
        Assert.Equal(3, s.GetProperty("mealsLogged").GetInt32());
        Assert.Equal(2, s.GetProperty("topFood").GetProperty("times").GetInt32()); // yogurt: 2 days
        Assert.StartsWith("Yogourt", s.GetProperty("topFood").GetProperty("name").GetString());
        Assert.Equal(D(today.AddDays(-1)), s.GetProperty("proteinRecordDate").GetString());
        Assert.True(s.GetProperty("proteinTotalG").GetDouble() > s.GetProperty("proteinRecordG").GetDouble());
        Assert.Equal(D(today.AddDays(-6)), s.GetProperty("from").GetString());
        Assert.Equal("Yogourt grec", IamNutrition.Api.Endpoints.RecapEndpoints.ShortName("Yogourt grec, nature, 2 % M.G."));
    }

    [Fact]
    public async Task Grocery_scan_fills_the_fridge_and_the_journal_takes_from_it()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "S", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        async Task<JsonElement> Scan(string code) { var r = await c.PostAsJsonAsync("/api/fridge/scan", new { today, code }); r.EnsureSuccessStatusCode(); return await r.Content.ReadFromJsonAsync<JsonElement>(); }

        var milk = await Scan("0068700000014");
        Assert.Equal("added", milk.GetProperty("status").GetString());
        Assert.Equal(4, milk.GetProperty("item").GetProperty("quantity").GetDouble());
        Assert.Equal("l", milk.GetProperty("item").GetProperty("unit").GetString());
        Assert.Equal("Fridge", milk.GetProperty("item").GetProperty("location").GetString());
        milk = await Scan("0068700000014");
        Assert.Equal("more", milk.GetProperty("status").GetString());
        Assert.Equal(8, milk.GetProperty("item").GetProperty("quantity").GetDouble());

        var gum = await Scan("08714300000017"); // no package size: counted in units, pantry
        Assert.Equal("Pantry", gum.GetProperty("item").GetProperty("location").GetString());
        Assert.Equal("unité(s)", gum.GetProperty("item").GetProperty("unit").GetString());
        Assert.Equal(2, (await Scan("08714300000017")).GetProperty("item").GetProperty("quantity").GetDouble());
        Assert.Equal(HttpStatusCode.NotFound, (await c.PostAsJsonAsync("/api/fridge/scan", new { today, code = "0000000000000" })).StatusCode);

        // 250 ml in the journal: 8 l → 7.75 l; the undo puts it back; a photo not confirmed only marks it used.
        var foodId = milk.GetProperty("item").GetProperty("foodId").GetInt32();
        var id = milk.GetProperty("item").GetProperty("id").GetString();
        var entry = await (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Breakfast", foodId, quantity = 250 })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(8, entry.GetProperty("fridge").GetProperty("before").GetDouble());
        Assert.Equal(7.75, entry.GetProperty("fridge").GetProperty("after").GetDouble());
        (await c.PostAsJsonAsync($"/api/fridge/{id}/quantity", new { today, quantity = 8 })).EnsureSuccessStatusCode();
        entry = await (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Breakfast", foodId, quantity = 250, useFridge = false })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, entry.GetProperty("fridge").GetProperty("after").ValueKind);
        var f = await c.GetFromJsonAsync<JsonElement>($"/api/fridge?today={today}");
        var item = f.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("id").GetString() == id);
        Assert.Equal(8, item.GetProperty("quantity").GetDouble());
        Assert.Equal(today, item.GetProperty("lastUsedOn").GetString());

        // Never below 0.
        (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Snack", foodId, quantity = 5000 })).EnsureSuccessStatusCode();
        entry = await (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Snack", foodId, quantity = 5000 })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(0, entry.GetProperty("fridge").GetProperty("after").GetDouble());
        // A food not in the fridge: nothing.
        var apple = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=pomme&take=1"))[0].GetProperty("id").GetInt32();
        entry = await (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Snack", foodId = apple, quantity = 100 })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, entry.GetProperty("fridge").ValueKind);
    }

    [Fact]
    public async Task A_fridge_item_typed_by_hand_can_be_linked_to_a_food_so_eating_it_takes_from_it()
    {
        var c = await SignedInAsync();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "S", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        var chicken = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=poulet&take=20")).EnumerateArray().First(f => f.GetProperty("unit").GetString() == "Gram").GetProperty("id").GetInt32();
        var added = await (await c.PostAsJsonAsync($"/api/fridge?today={today}", new { name = "Poulet du boucher", quantity = 500, unit = "g", location = "Fridge" })).Content.ReadFromJsonAsync<JsonElement>();
        var id = added.GetProperty("id").GetString();

        // Not linked: the journal does not know it is the same food.
        var entry = await (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Snack", foodId = chicken, quantity = 100 })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, entry.GetProperty("fridge").ValueKind);

        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync($"/api/fridge/{id}/link", new { today, foodId = 999_999_999 })).StatusCode);
        var linked = await (await c.PostAsJsonAsync($"/api/fridge/{id}/link", new { today, foodId = chicken })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(chicken, linked.GetProperty("foodId").GetInt32());
        Assert.Equal("Poulet du boucher", linked.GetProperty("name").GetString()); // the member's own name stays
        Assert.Equal(500, linked.GetProperty("quantity").GetDouble());

        entry = await (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Snack", foodId = chicken, quantity = 100, useFridge = true })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(500, entry.GetProperty("fridge").GetProperty("before").GetDouble());
        Assert.Equal(400, entry.GetProperty("fridge").GetProperty("after").GetDouble());

        // Someone else's item cannot be linked.
        var other = await SignedInAsync();
        (await other.PutAsJsonAsync("/api/profile", new { firstName = "Voisine", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync($"/api/fridge/{id}/link", new { today, foodId = chicken })).StatusCode);
    }

    [Fact]
    public async Task Recipe_ideas_need_premium_use_the_fridge_and_compute_nutrition_from_our_foods()
    {
        var email = $"ri{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "R", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsync("/api/fridge/ideas", null)).StatusCode);
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.Users.SingleAsync(u => u.Email == email);
            db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = "active", CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(30) });
            await db.SaveChangesAsync();
        }
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsync($"/api/fridge/ideas?today={today}", null)).StatusCode); // empty fridge
        var chicken = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=poitrine%20poulet&take=1"))[0];
        (await c.PostAsJsonAsync($"/api/fridge?today={today}", new { foodId = chicken.GetProperty("id").GetInt32(), name = "Poitrine de poulet", location = "Fridge", expiresOn = today })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync($"/api/fridge?today={today}", new { name = "Brocoli", location = "Fridge" })).EnsureSuccessStatusCode();

        var status = await c.GetFromJsonAsync<JsonElement>("/api/fridge/ideas/status");
        Assert.True(status.GetProperty("enabled").GetBoolean());
        Assert.Equal(2, status.GetProperty("fridgeItems").GetInt32());

        var res = await c.PostAsync($"/api/fridge/ideas?today={today}", null);
        res.EnsureSuccessStatusCode();
        var ideas = await res.Content.ReadFromJsonAsync<JsonElement>();
        var first = ideas.GetProperty("ideas")[0];
        Assert.StartsWith("Sauté de poitrine de poulet", first.GetProperty("name").GetString()); // the expiring item comes first
        var fromFridge = first.GetProperty("ingredients").EnumerateArray().First(i => i.GetProperty("fromFridge").GetBoolean());
        Assert.Equal(chicken.GetProperty("id").GetInt32(), fromFridge.GetProperty("foodId").GetInt32()); // the fridge's own food
        var oil = first.GetProperty("ingredients").EnumerateArray().Single(i => i.GetProperty("name").GetString() == "huile d'olive");
        Assert.True(oil.GetProperty("basic").GetBoolean());
        Assert.True(first.GetProperty("perServing").GetProperty("kcal").GetDouble() > 100);
        Assert.Equal(9, ideas.GetProperty("remainingToday").GetInt32());

        // A missing ingredient can go straight to "À racheter".
        (await c.PostAsJsonAsync($"/api/fridge?today={today}", new { name = "Riz brun", location = "Pantry", @out = true })).EnsureSuccessStatusCode();
        Assert.Equal("Riz brun", (await c.GetFromJsonAsync<JsonElement>($"/api/fridge?today={today}")).GetProperty("toBuy")[0].GetProperty("name").GetString());

        Assert.True(IamNutrition.Api.Endpoints.RecipeIdeaEndpoints.IsBasic("Sel"));
        Assert.True(IamNutrition.Api.Endpoints.RecipeIdeaEndpoints.IsBasic("épices à steak"));
        Assert.False(IamNutrition.Api.Endpoints.RecipeIdeaEndpoints.IsBasic("Saumon"));
    }

    [Fact]
    public async Task Security_confirmation_roles_pro_name_push_hosts_and_input_limits()
    {
        // Sign-up sends the confirmation link to the site; confirming flips EmailConfirmed.
        var email = $"sec{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email, confirmed: false);
        Assert.False((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("emailConfirmed").GetBoolean());
        var mail = factory.EmailsLast(email, "welcome");
        var link = System.Text.RegularExpressions.Regex.Match(mail.Text, @"https?://\S+/confirmer-courriel\?userId=([^&\s]+)&code=(\S+)");
        Assert.True(link.Success, mail.Text);
        var confirm = await factory.NewClient().GetAsync($"/api/auth/confirmEmail?userId={link.Groups[1].Value}&code={link.Groups[2].Value}");
        Assert.True(confirm.IsSuccessStatusCode);
        Assert.True((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("emailConfirmed").GetBoolean());

        // Roles only go to confirmed emails.
        var squatter = $"sq{Guid.NewGuid():N}@test.local";
        await SignedInAsync(squatter, confirmed: false);
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsJsonAsync($"/api/admin/users/{squatter}/roles", new { role = "pro" })).StatusCode);

        // The public access form never rewrites an existing request (name shown to clients).
        var pub = factory.NewClient();
        (await pub.PostAsJsonAsync("/api/pro/access-requests", new { name = "Marie Vrai", email, practiceType = "kinesiologue", consent = true })).EnsureSuccessStatusCode();
        (await pub.PostAsJsonAsync("/api/pro/access-requests", new { name = "Appelle le 1-800", email, practiceType = "autre", consent = true })).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.Equal("Marie Vrai", await db.ProAccessRequests.Where(x => x.Email == email).Select(x => x.Name).SingleAsync());
        }

        // Unused Identity routes are closed.
        foreach (var path in new[] { "/api/auth/manage/info", "/api/auth/refresh", "/api/auth/forgotPassword", "/api/auth/resendConfirmationEmail" })
            Assert.Equal(HttpStatusCode.NotFound, (await c.PostAsJsonAsync(path, new { email })).StatusCode);

        // Push endpoints: known push services only.
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/notifications/devices", new { endpoint = "https://internal.example/hook", p256dh = "k", auth = "a" })).StatusCode);

        // Profile input: enums by name only, long names refused, exercises null accepted.
        var profile = new Dictionary<string, object?> { ["firstName"] = "S", ["birthDate"] = "1990-01-01", ["sex"] = "F", ["heightCm"] = 165, ["weightKg"] = 60, ["activityLevel"] = 99, ["goal"] = "Maintain", ["exercises"] = null };
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/profile", profile)).StatusCode);
        profile["activityLevel"] = "Active"; profile["firstName"] = new string('x', 150);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/profile", profile)).StatusCode);
        profile["firstName"] = "S";
        Assert.True((await c.PutAsJsonAsync("/api/profile", profile)).IsSuccessStatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/calc", new { age = 30, sex = "F", weightKg = 60, heightCm = 165, activityLevel = 99, goal = "Maintain" })).StatusCode);
    }

    [Fact]
    public async Task My_foods_and_recipes_are_private_versioned_and_usable_in_the_journal()
    {
        async Task<HttpClient> Member()
        {
            var c = await SignedInAsync();
            (await c.PutAsJsonAsync("/api/profile", new { firstName = "M", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
            return c;
        }
        var a = await Member();
        var b = await Member();
        var tag = Guid.NewGuid().ToString("N")[..8];

        // Label values that don't add up are refused.
        Assert.Equal(HttpStatusCode.BadRequest, (await a.PostAsJsonAsync("/api/my-foods/foods", new { name = "Erreur", unit = "Gram", portion = 100, kcal = 50, proteinG = 30, carbG = 30, fatG = 30 })).StatusCode);
        var granola = await (await a.PostAsJsonAsync("/api/my-foods/foods", new { name = $"Granola maison {tag}", unit = "Gram", portion = 50, kcal = 230, proteinG = 6, carbG = 30, fatG = 10, fibreG = 4 })).Content.ReadFromJsonAsync<JsonElement>();
        var gid = granola.GetProperty("id").GetInt32();
        Assert.True(granola.GetProperty("mine").GetBoolean());
        Assert.Equal("Carb", granola.GetProperty("group").GetString());

        // Private: A finds it first, B never sees nor uses it.
        var found = await a.GetFromJsonAsync<JsonElement>($"/api/foods?q=granola%20maison%20{tag}");
        Assert.Equal(gid, found[0].GetProperty("id").GetInt32());
        Assert.Equal(0, (await b.GetFromJsonAsync<JsonElement>($"/api/foods?q=granola%20maison%20{tag}")).GetArrayLength());
        Assert.Equal(HttpStatusCode.NotFound, (await b.GetAsync($"/api/foods/{gid}")).StatusCode);
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        Assert.Equal(HttpStatusCode.BadRequest, (await b.PostAsJsonAsync("/api/journal", new { date = today, meal = "Breakfast", foodId = gid, quantity = 50 })).StatusCode);

        // Recipe: 4 portions from granola (100 g) + a shared food.
        var milk = (await a.GetFromJsonAsync<JsonElement>("/api/foods?q=lait&take=1"))[0];
        var mid = milk.GetProperty("id").GetInt32();
        var recipe = await (await a.PostAsJsonAsync("/api/my-foods/recipes", new { name = $"Bols du matin {tag}", servings = 4, ingredients = new object[] { new { foodId = gid, quantity = 100 }, new { foodId = mid, quantity = milk.GetProperty("portion").GetDouble() } } })).Content.ReadFromJsonAsync<JsonElement>();
        var rfood = recipe.GetProperty("food");
        var rid = rfood.GetProperty("id").GetInt32();
        Assert.True(rfood.GetProperty("recipe").GetBoolean());
        Assert.Equal("Unit", rfood.GetProperty("unit").GetString());
        var expected = (460 + milk.GetProperty("kcal").GetDouble()) / 4;
        Assert.Equal(expected, rfood.GetProperty("kcal").GetDouble(), 0);
        Assert.Equal(HttpStatusCode.BadRequest, (await b.PostAsJsonAsync("/api/my-foods/recipes", new { name = "Vol", servings = 1, ingredients = new object[] { new { foodId = gid, quantity = 10 } } })).StatusCode);

        // Logged, then edited: the old journal entry keeps the old values; the new version replaces it in lists.
        (await a.PostAsJsonAsync("/api/journal", new { date = today, meal = "Breakfast", foodId = rid, quantity = 1 })).EnsureSuccessStatusCode();
        var edited = await (await a.PutAsJsonAsync($"/api/my-foods/recipes/{rid}", new { name = $"Bols du matin {tag}", servings = 2, ingredients = new object[] { new { foodId = gid, quantity = 100 } } })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.NotEqual(rid, edited.GetProperty("food").GetProperty("id").GetInt32());
        Assert.Equal(230, edited.GetProperty("food").GetProperty("kcal").GetDouble(), 0);
        var day = await a.GetFromJsonAsync<JsonElement>($"/api/journal/{today}");
        Assert.Equal(expected, day.GetProperty("totals").GetProperty("kcal").GetDouble(), 0);
        var mine = await a.GetFromJsonAsync<JsonElement>("/api/my-foods");
        Assert.Equal(2, mine.GetArrayLength());

        // Favorites: private, idempotent, removable; B cannot star A's food.
        Assert.Equal(HttpStatusCode.NoContent, (await a.PutAsync($"/api/foods/{gid}/favorite", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await a.PutAsync($"/api/foods/{mid}/favorite", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await a.PutAsync($"/api/foods/{mid}/favorite", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await b.PutAsync($"/api/foods/{gid}/favorite", null)).StatusCode);
        var favs = await a.GetFromJsonAsync<JsonElement>("/api/foods/favorites");
        Assert.Equal(2, favs.GetArrayLength());
        Assert.Equal(0, (await b.GetFromJsonAsync<JsonElement>("/api/foods/favorites")).GetArrayLength());
        Assert.Equal(HttpStatusCode.NoContent, (await a.DeleteAsync($"/api/foods/{mid}/favorite")).StatusCode);
        Assert.Equal(gid, (await a.GetFromJsonAsync<JsonElement>("/api/foods/favorites"))[0].GetProperty("id").GetInt32());

        Assert.Equal(HttpStatusCode.NoContent, (await a.DeleteAsync($"/api/my-foods/{gid}")).StatusCode);
        Assert.Equal(0, (await a.GetFromJsonAsync<JsonElement>("/api/foods/favorites")).GetArrayLength());
        Assert.Equal(0, (await a.GetFromJsonAsync<JsonElement>($"/api/foods?q=granola%20maison%20{tag}")).GetArrayLength());
    }

    [Fact]
    public async Task Copy_a_meal_or_a_day_and_weekly_recap()
    {
        var email = $"r{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        // A member of more than a week: the recap covers the seven days (a first week has its own test).
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.CreatedAt, DateTimeOffset.UtcNow.AddDays(-30)));
        }
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "R", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        string d(DateOnly x) => x.ToString("yyyy-MM-dd");
        var food = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=pomme&take=1"))[0];
        var fid = food.GetProperty("id").GetInt32();
        (await c.PostAsJsonAsync("/api/journal", new { date = d(today.AddDays(-1)), meal = "Breakfast", foodId = fid, quantity = 1 })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/journal", new { date = d(today.AddDays(-1)), meal = "Breakfast", foodId = fid, quantity = 2 })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/journal", new { date = d(today.AddDays(-1)), meal = "Lunch", foodId = fid, quantity = 1 })).EnsureSuccessStatusCode();

        // Yesterday's breakfast → today's breakfast; then the whole day → tomorrow; then breakfast → today's snack.
        Assert.Equal(2, (await (await c.PostAsJsonAsync("/api/journal/copy", new { fromDate = d(today.AddDays(-1)), fromMeal = "Breakfast", toDate = d(today) })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("added").GetInt32());
        Assert.Equal(3, (await (await c.PostAsJsonAsync("/api/journal/copy", new { fromDate = d(today.AddDays(-1)), toDate = d(today.AddDays(1)) })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("added").GetInt32());
        (await c.PostAsJsonAsync("/api/journal/copy", new { fromDate = d(today.AddDays(-1)), fromMeal = "Lunch", toDate = d(today), toMeal = "Snack" })).EnsureSuccessStatusCode();
        var day = await c.GetFromJsonAsync<JsonElement>($"/api/journal/{d(today)}");
        var meals = day.GetProperty("meals").EnumerateArray().ToDictionary(m => m.GetProperty("meal").GetString()!, m => m.GetProperty("entries").GetArrayLength());
        Assert.Equal(2, meals["Breakfast"]);
        Assert.Equal(1, meals["Snack"]);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/journal/copy", new { fromDate = d(today.AddDays(-5)), toDate = d(today) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/journal/copy", new { fromDate = d(today), toDate = d(today.AddDays(3)) })).StatusCode);

        var recap = await c.GetFromJsonAsync<JsonElement>("/api/recap/week");
        Assert.Equal(2, recap.GetProperty("daysLogged").GetInt32()); // yesterday and today (tomorrow is outside)
        Assert.Contains("5 jours", recap.GetProperty("tip").GetString());
        Assert.True(recap.GetProperty("targetKcal").GetDouble() > 1000);

        // Only the days the member picked: averages, habits and water are over those days; the tip stays the week's.
        (await c.PostAsJsonAsync("/api/journal", new { date = d(today), meal = "Dinner", foodId = fid, quantity = 4 })).EnsureSuccessStatusCode();
        recap = await c.GetFromJsonAsync<JsonElement>("/api/recap/week");
        Assert.Equal(7, recap.GetProperty("daysSelected").GetInt32());
        var picked = await c.GetFromJsonAsync<JsonElement>($"/api/recap/week?days={d(today.AddDays(-1))},{d(today.AddDays(-3))},{d(today.AddDays(-30))},n-importe-quoi");
        Assert.Equal(2, picked.GetProperty("daysSelected").GetInt32()); // the day outside the week and the garbage are ignored
        Assert.Equal(1, picked.GetProperty("daysLogged").GetInt32());
        Assert.True(picked.GetProperty("avgKcal").GetDouble() < recap.GetProperty("avgKcal").GetDouble()); // today (the bigger day) is left out
        Assert.Equal(recap.GetProperty("habitsPossible").GetInt32() / 7 * 2, picked.GetProperty("habitsPossible").GetInt32());
        Assert.Equal(recap.GetProperty("tip").GetString(), picked.GetProperty("tip").GetString());
        Assert.Equal(7, (await c.GetFromJsonAsync<JsonElement>($"/api/recap/week?days={d(today.AddDays(-30))}")).GetProperty("daysSelected").GetInt32());

        // Logged days (week strip): yesterday, today, tomorrow.
        var days = await c.GetFromJsonAsync<string[]>($"/api/journal/days?from={d(today.AddDays(-6))}&to={d(today.AddDays(1))}");
        Assert.Equal(new[] { d(today.AddDays(-1)), d(today), d(today.AddDays(1)) }, days);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.GetAsync($"/api/journal/days?from={d(today)}&to={d(today.AddDays(-1))}")).StatusCode);
        Assert.Equal("R", (await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("firstName").GetString());
    }

    [Fact]
    public async Task Week_recap_sums_sodium_and_saturated_fat_against_health_canada_daily_values()
    {
        int salty, plain;
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var a = new Food { Name = $"Frites test {Guid.NewGuid():N}", NormalizedName = "frites test", Group = IamNutrition.Core.Nutrition.FoodGroup.Carb,
                Unit = IamNutrition.Core.Nutrition.FoodUnit.Gram, Portion = 100, Kcal = 300, CarbG = 40, FatG = 15, SodiumMg = 500, SatFatG = 3, Source = "usda",
                Micros = new() { ["k"] = 100, ["vitC"] = 10 }, GlycemicIndex = 95 };
            var b = new Food { Name = $"Riz test {Guid.NewGuid():N}", NormalizedName = "riz test", Group = IamNutrition.Core.Nutrition.FoodGroup.Carb,
                Unit = IamNutrition.Core.Nutrition.FoodUnit.Gram, Portion = 100, Kcal = 150, CarbG = 30, Source = "test" };
            db.Foods.AddRange(a, b);
            await db.SaveChangesAsync();
            (salty, plain) = (a.Id, b.Id);
        }
        var email = $"sod{Guid.NewGuid():N}@test.local";
        var c = await SignedInAsync(email);
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "S", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Lunch", foodId = salty, quantity = 200 })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/journal", new { date = today, meal = "Lunch", foodId = plain, quantity = 200 })).EnsureSuccessStatusCode();

        var s = (await c.GetFromJsonAsync<JsonElement>("/api/recap/week")).GetProperty("sodium");
        Assert.Equal(1000, s.GetProperty("avgSodiumMg").GetDouble());
        Assert.Equal(6, s.GetProperty("avgSatFatG").GetDouble());
        Assert.Equal(2300, s.GetProperty("sodiumDailyValueMg").GetDouble());
        Assert.Equal(20, s.GetProperty("satFatDailyValueG").GetDouble());
        Assert.Equal(0.67, s.GetProperty("coverage").GetDouble()); // 600 of 900 kcal have a known sodium value
        var top = s.GetProperty("topSodium").EnumerateArray().Single();
        Assert.StartsWith("Frites test", top.GetProperty("name").GetString());
        Assert.Equal(1000, top.GetProperty("sodiumMg").GetDouble());

        // Vitamins and minerals vs Health Canada intakes for a woman of 30+ (born 1990): potassium AI 2,600 mg.
        // Premium at least (Dom, December 2026): a free member gets the lock, not the numbers. The rest of the recap stays.
        var free = await c.GetFromJsonAsync<JsonElement>("/api/recap/week");
        Assert.Equal(JsonValueKind.Null, free.GetProperty("micros").ValueKind);
        Assert.True(free.GetProperty("microsLocked").GetBoolean());
        Assert.NotEqual(JsonValueKind.Null, free.GetProperty("sodium").ValueKind);
        Assert.False((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("features").GetProperty("micronutrients").GetBoolean());
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            (await db.Users.SingleAsync(u => u.Email == email)).OfferedPremiumUntil = DateTimeOffset.UtcNow.AddDays(30);
            await db.SaveChangesAsync();
        }
        Assert.False((await c.GetFromJsonAsync<JsonElement>("/api/recap/week")).GetProperty("microsLocked").GetBoolean());
        var m = (await c.GetFromJsonAsync<JsonElement>("/api/recap/week")).GetProperty("micros");
        Assert.Equal(13, m.GetProperty("items").GetArrayLength());
        var k = m.GetProperty("items").EnumerateArray().Single(i => i.GetProperty("code").GetString() == "k");
        Assert.Equal(200, k.GetProperty("avgPerDay").GetDouble());
        Assert.Equal(2600, k.GetProperty("target").GetDouble());
        Assert.Equal(0.67, m.GetProperty("coverage").GetDouble());
        var low = m.GetProperty("low").EnumerateArray().ToList();
        Assert.Equal(2, low.Count);
        Assert.All(low, l => Assert.Equal(3, l.GetProperty("foods").GetArrayLength()));

        // Glycemic index: 80 g of carbs at GI 95 out of 140 g logged.
        var gi = (await c.GetFromJsonAsync<JsonElement>("/api/recap/week")).GetProperty("glycemic");
        Assert.Equal(1, gi.GetProperty("highShare").GetDouble());
        Assert.Equal(0.57, gi.GetProperty("coverage").GetDouble());
        Assert.Equal(80, gi.GetProperty("topHigh")[0].GetProperty("carbG").GetDouble());

        // The food itself exposes the values (per portion).
        var food = await c.GetFromJsonAsync<JsonElement>($"/api/foods/{salty}");
        Assert.Equal(500, food.GetProperty("sodiumMg").GetDouble());
        Assert.Equal(JsonValueKind.Null, (await c.GetFromJsonAsync<JsonElement>($"/api/foods/{plain}")).GetProperty("sodiumMg").ValueKind);
    }

    private async Task OfferPremiumAsync(string email)
    {
        using var scope = factory.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.Where(u => u.Email == email)
            .ExecuteUpdateAsync(x => x.SetProperty(u => u.OfferedPremiumUntil, DateTimeOffset.UtcNow.AddDays(30)));
    }

    private async Task<HttpClient> ProAsync()
    {
        var email = $"prol{Guid.NewGuid():N}@test.local";
        await SignedInAsync(email);
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        (await admin.PostAsJsonAsync($"/api/admin/users/{email}/roles", new { role = "pro" })).EnsureSuccessStatusCode();
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        return c;
    }

    [Fact]
    public async Task Pro_client_link_requires_consent_shares_data_and_can_be_revoked()
    {
        var pro = await ProAsync();
        var clientEmail = $"cl{Guid.NewGuid():N}@test.local";
        var file = await (await pro.PostAsJsonAsync("/api/pro/clients", new { firstName = "Léa", lastName = "Roy", contactEmail = clientEmail, birthDate = "1992-02-02", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain" })).Content.ReadFromJsonAsync<JsonElement>();
        var fid = file.GetProperty("id").GetString();
        Assert.Equal("none", (await pro.GetFromJsonAsync<JsonElement>($"/api/pro/clients/{fid}/link")).GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.NotFound, (await pro.GetAsync($"/api/pro/clients/{fid}/app")).StatusCode);

        // Pro builds a plan and recommends a supplement in the file.
        var plan = await (await pro.PostAsJsonAsync($"/api/pro/clients/{fid}/meal-plans", new { kind = "SingleDay" })).Content.ReadFromJsonAsync<JsonElement>();
        var pid = plan.GetProperty("id").GetString();
        var food = (await pro.GetFromJsonAsync<JsonElement>("/api/foods?q=poulet&group=Protein&take=1"))[0];
        (await pro.PutAsJsonAsync($"/api/pro/clients/{fid}/meal-plans/{pid}/slots", new { dayIndex = 0, meal = "Dinner", isSnack = false, slot = 0, foodId = food.GetProperty("id").GetInt32(), quantity = food.GetProperty("portion").GetDouble() })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await pro.PostAsJsonAsync($"/api/pro/clients/{fid}/supplements", new { productId = "inconnu" })).StatusCode);
        (await pro.PostAsJsonAsync($"/api/pro/clients/{fid}/supplements", new { productId = "proteine", note = "Après l'entraînement" })).EnsureSuccessStatusCode();

        // Invitation (emailed to the contact address).
        var inv = await (await pro.PostAsync($"/api/pro/clients/{fid}/invitation", null)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(inv.GetProperty("emailed").GetBoolean());
        Assert.Equal("pro-invitation", factory.EmailsLast(clientEmail, "pro-invitation").Template);
        var code = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(new Uri(inv.GetProperty("link").GetString()!).Query)["code"].ToString();
        Assert.Equal("pending", (await pro.GetFromJsonAsync<JsonElement>($"/api/pro/clients/{fid}/link")).GetProperty("status").GetString());

        // The client signs up, fills in their profile and logs a meal.
        var client = await SignedInAsync(clientEmail);
        (await client.PutAsJsonAsync("/api/profile", new { firstName = "Léa", birthDate = "1992-02-02", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
        (await client.PostAsJsonAsync("/api/journal", new { date = today, meal = "Lunch", foodId = food.GetProperty("id").GetInt32(), quantity = food.GetProperty("portion").GetDouble() })).EnsureSuccessStatusCode();

        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync($"/api/invitations/{code}")).StatusCode);
        var info = await client.GetFromJsonAsync<JsonElement>($"/api/invitations/{code}");
        Assert.Equal("Léa R.", info.GetProperty("fileName").GetString());
        Assert.Empty((await client.GetFromJsonAsync<JsonElement>("/api/shared/plans")).EnumerateArray());
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync($"/api/invitations/{code}/accept", new { consent = false })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsJsonAsync($"/api/invitations/{code}/accept", new { consent = true })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsJsonAsync($"/api/invitations/{code}/accept", new { consent = true })).StatusCode);

        // Shared both ways.
        Assert.Equal("linked", (await pro.GetFromJsonAsync<JsonElement>($"/api/pro/clients/{fid}/link")).GetProperty("status").GetString());
        var data = await pro.GetFromJsonAsync<JsonElement>($"/api/pro/clients/{fid}/app?date={today}");
        Assert.Equal(food.GetProperty("kcal").GetDouble(), data.GetProperty("consumed").GetProperty("kcal").GetDouble(), 3);
        var shared = await client.GetFromJsonAsync<JsonElement>("/api/shared/plans");
        Assert.Equal(pid, shared[0].GetProperty("id").GetString());
        // Free: it is ready, by whom and its size. Opening it is Premium (Yan, 29 December 2026).
        Assert.True(shared[0].GetProperty("locked").GetBoolean());
        Assert.Equal(1, shared[0].GetProperty("filledDays").GetInt32());
        foreach (var r in new[] { $"/api/shared/plans/{pid}", $"/api/shared/plans/{pid}/grocery" }) Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(r)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync($"/api/shared/plans/{pid}/to-journal", new { dayIndex = 0, date = today })).StatusCode);
        await OfferPremiumAsync(clientEmail);
        var sharedPlan = await client.GetFromJsonAsync<JsonElement>($"/api/shared/plans/{pid}");
        Assert.True(sharedPlan.GetProperty("targets").GetProperty("targetKcal").GetDouble() > 1000);
        Assert.Equal(1, (await (await client.PostAsJsonAsync($"/api/shared/plans/{pid}/to-journal", new { dayIndex = 0, date = today })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("added").GetInt32());
        Assert.Equal("Protéine", (await client.GetFromJsonAsync<JsonElement>("/api/shared/supplements"))[0].GetProperty("productName").GetString());
        var pros = await client.GetFromJsonAsync<JsonElement>("/api/account/pros");
        Assert.Single(pros.EnumerateArray());
        // The client list shows the link and the last day logged in the app.
        var row = (await pro.GetFromJsonAsync<JsonElement>("/api/pro/clients")).EnumerateArray().Single(c => c.GetProperty("id").GetString() == fid);
        Assert.True(row.GetProperty("linked").GetBoolean());
        Assert.Equal(today, row.GetProperty("lastLoggedOn").GetString());

        // A stranger cannot read the shared plan.
        var strangerEmail = $"st{Guid.NewGuid():N}@test.local";
        var stranger = await SignedInAsync(strangerEmail);
        await OfferPremiumAsync(strangerEmail);
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.GetAsync($"/api/shared/plans/{pid}")).StatusCode);

        // Withdrawal of consent by the client: access cut on both sides.
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/account/pros/{pros[0].GetProperty("linkId").GetString()}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await pro.GetAsync($"/api/pro/clients/{fid}/app")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"/api/shared/plans/{pid}")).StatusCode);
        Assert.Equal("none", (await pro.GetFromJsonAsync<JsonElement>($"/api/pro/clients/{fid}/link")).GetProperty("status").GetString());
        Assert.False((await pro.GetFromJsonAsync<JsonElement>("/api/pro/clients")).EnumerateArray().Single(c => c.GetProperty("id").GetString() == fid).GetProperty("linked").GetBoolean());
    }

    [Fact]
    public async Task Anonymous_is_rejected_on_private_routes()
    {
        var c = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/foods?q=pomme")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/profile")).StatusCode);
    }

    [Fact]
    public async Task Public_calculator_accepts_imperial()
    {
        var r = await factory.NewClient().PostAsJsonAsync("/api/calc", new
        {
            age = 35, sex = "M", activityLevel = "Sedentary", goal = "Maintain", weightLb = 180, heightFeet = 5, heightInches = 10,
        });
        r.EnsureSuccessStatusCode();
        var t = await r.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2109, t.GetProperty("targetKcal").GetDouble(), 0);
    }

    [Fact]
    public async Task Exercise_catalog_returns_engine_kcal_per_hour()
    {
        var c = factory.NewClient();
        var list = await c.GetFromJsonAsync<JsonElement>("/api/meta/exercises?weightLb=180");
        var weights = list.EnumerateArray().Single(x => x.GetProperty("code").GetString() == "weights");
        // 3.5 MET × 0.0035 × 81.65 kg × 60 min × 5 = 300.05 kcal (same formula as the Excel)
        Assert.Equal(300.05, weights.GetProperty("kcalPerHour").GetDouble(), 2);
        var noWeight = await c.GetFromJsonAsync<JsonElement>("/api/meta/exercises");
        Assert.Equal(JsonValueKind.Null, noWeight[0].GetProperty("kcalPerHour").ValueKind);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.GetAsync("/api/meta/exercises?weightLb=10")).StatusCode);
    }

    [Fact]
    public async Task Profile_roundtrip_and_targets()
    {
        var c = await SignedInAsync();
        var me = await c.GetFromJsonAsync<JsonElement>("/api/me");
        Assert.False(me.GetProperty("hasProfile").GetBoolean());
        Assert.False(me.GetProperty("premium").GetBoolean());

        var put = await c.PutAsJsonAsync("/api/profile", new
        {
            firstName = "Marie", birthDate = "1995-06-01", sex = "F", heightCm = 165, weightKg = 62,
            activityLevel = "Active", goal = "Maintain",
            exercises = new[] { new { activityCode = "walk_5kmh", minutesPerDay = 30 } },
        });
        put.EnsureSuccessStatusCode();

        var t = await c.GetFromJsonAsync<JsonElement>("/api/profile/targets");
        Assert.Equal(1.55, t.GetProperty("activityFactor").GetDouble());
        Assert.True(t.GetProperty("exerciseKcal").GetDouble() > 0);
        Assert.Equal(25, t.GetProperty("fibreG").GetDouble());

        var bad = await c.PutAsJsonAsync("/api/profile", new
        {
            firstName = "Marie", birthDate = "1995-06-01", sex = "F", heightCm = 165, weightKg = 62,
            activityLevel = "Active", goal = "Maintain", exercises = new[] { new { activityCode = "yoga", minutesPerDay = 30 } },
        });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }

    [Fact]
    public async Task Food_search_is_accent_insensitive_and_compute_works()
    {
        var c = await SignedInAsync();
        var foods = await c.GetFromJsonAsync<JsonElement>("/api/foods?q=BOEUF%20hache&take=5");
        Assert.True(foods.GetArrayLength() > 0);
        Assert.All(foods.EnumerateArray(), f => Assert.Contains("haché", f.GetProperty("name").GetString()!, StringComparison.OrdinalIgnoreCase));

        var first = foods[0];
        var portion = first.GetProperty("portion").GetDouble();
        var totals = await (await c.PostAsJsonAsync("/api/foods/compute", new[] { new { foodId = first.GetProperty("id").GetInt32(), quantity = portion * 2 } }))
            .Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(first.GetProperty("kcal").GetDouble() * 2, totals.GetProperty("kcal").GetDouble(), 6);

        var proteinOnly = await c.GetFromJsonAsync<JsonElement>("/api/foods?q=lait&group=Protein");
        Assert.All(proteinOnly.EnumerateArray(), f => Assert.Equal("Protein", f.GetProperty("group").GetString()));
    }

    [Fact]
    public async Task Admin_can_grant_pro_role_and_users_cannot()
    {
        var email = $"pro{Guid.NewGuid():N}@test.local";
        var user = await SignedInAsync(email);
        Assert.Equal(HttpStatusCode.Forbidden, (await user.PostAsJsonAsync($"/api/admin/users/{email}/roles", new { role = "pro" })).StatusCode);

        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsJsonAsync($"/api/admin/users/{email}/roles", new { role = "pro" })).StatusCode);

        // Roles are in the cookie: log in again.
        var relog = factory.NewClient();
        (await relog.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        var me = await relog.GetFromJsonAsync<JsonElement>("/api/me");
        Assert.Contains("pro", me.GetProperty("roles").EnumerateArray().Select(r => r.GetString()));
        Assert.True(me.GetProperty("premium").GetBoolean());
    }

    [Fact]
    public async Task Admin_manages_shop_products_prices_and_shipping()
    {
        var anon = factory.NewClient();
        JsonElement P(JsonElement cat, string id) => cat.GetProperty("products").EnumerateArray().First(p => p.GetProperty("id").GetString() == id);
        var before = await anon.GetFromJsonAsync<JsonElement>("/api/shop/catalog");
        Assert.Equal(9, before.GetProperty("products").GetArrayLength());
        // Seeded from the configuration, in the site's original order, the brand out of the name.
        Assert.Equal("proteine", before.GetProperty("products")[0].GetProperty("id").GetString());
        Assert.Equal("Créatine", P(before, "creatine").GetProperty("name").GetString());
        Assert.Equal("XPN", P(before, "creatine").GetProperty("brand").GetString());
        Assert.Equal(JsonValueKind.Null, P(before, "proteine").GetProperty("priceCents").ValueKind);

        var edit = new { name = "Protéine", brand = "I AM NUTRITION", format = (string?)"1 kg, 30 portions", priceCents = (long?)5999, imageUrl = (string?)null, isActive = true };
        Assert.Equal(HttpStatusCode.Forbidden, (await (await SignedInAsync()).PutAsJsonAsync("/api/admin/shop/products/proteine", edit)).StatusCode);
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/shop/products/proteine", edit with { priceCents = 0 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/shop/products/proteine", edit with { imageUrl = "https://ailleurs.example/pot.png" })).StatusCode);
        try
        {
            (await admin.PutAsJsonAsync("/api/admin/shop/products/proteine", edit)).EnsureSuccessStatusCode();
            (await admin.PutAsJsonAsync("/api/admin/shop/settings", new { shippingCents = 1200, freeShippingFromCents = 10000 })).EnsureSuccessStatusCode();
            var cat = await anon.GetFromJsonAsync<JsonElement>("/api/shop/catalog");
            Assert.Equal(5999, P(cat, "proteine").GetProperty("priceCents").GetInt64());
            Assert.Equal("1 kg, 30 portions", P(cat, "proteine").GetProperty("format").GetString());
            Assert.Equal(1200, cat.GetProperty("shippingCents").GetInt64());
            // Checkout now prices with the admin's values: an old price shown by the site is refused.
            Assert.Equal(HttpStatusCode.Conflict, (await anon.PostAsJsonAsync("/api/shop/checkout", new { items = new[] { new { id = "proteine", qty = 1, unitPriceCents = 4999 } } })).StatusCode);

            // New product, identifier from the name; hidden products leave the catalog; order.
            var created = await admin.PostAsJsonAsync("/api/admin/shop/products", edit with { name = "Collagène marin", priceCents = 3499, format = null });
            Assert.Equal(HttpStatusCode.Created, created.StatusCode);
            Assert.Equal("collagene-marin", (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString());
            Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsJsonAsync("/api/admin/shop/products", edit with { name = "Collagène Marin" })).StatusCode);
            (await admin.PutAsJsonAsync("/api/admin/shop/products/greens", edit with { name = "GREENS", priceCents = null, format = null, isActive = false })).EnsureSuccessStatusCode();
            (await admin.PutAsJsonAsync("/api/admin/shop/order", new { ids = new[] { "collagene-marin", "proteine" } })).EnsureSuccessStatusCode();
            cat = await anon.GetFromJsonAsync<JsonElement>("/api/shop/catalog");
            Assert.Equal(["collagene-marin", "proteine"], cat.GetProperty("products").EnumerateArray().Take(2).Select(p => p.GetProperty("id").GetString()).ToArray());
            Assert.DoesNotContain(cat.GetProperty("products").EnumerateArray(), p => p.GetProperty("id").GetString() == "greens");
            Assert.Equal(HttpStatusCode.BadRequest, (await anon.PostAsJsonAsync("/api/shop/checkout", new { items = new[] { new { id = "greens", qty = 1, unitPriceCents = 0 } } })).StatusCode);

            var audit = await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit");
            Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "shop.product.edit" && (a.GetProperty("details").GetString() ?? "").Contains("prix à venir → 59,99 $"));
        }
        finally
        {
            // Back to a closed shop for the other tests.
            await admin.PutAsJsonAsync("/api/admin/shop/products/proteine", edit with { priceCents = null, format = null });
            await admin.PutAsJsonAsync("/api/admin/shop/products/greens", edit with { name = "GREENS", priceCents = null, format = null });
            await admin.PutAsJsonAsync("/api/admin/shop/products/collagene-marin", edit with { name = "Collagène marin", priceCents = null, format = null, isActive = false });
            await admin.PutAsJsonAsync("/api/admin/shop/settings", new { shippingCents = (long?)null, freeShippingFromCents = (long?)null });
        }
    }

    [Fact]
    public async Task Admin_sees_a_members_payments_refunds_and_cancels_with_a_reason()
    {
        async Task<(HttpClient Client, Guid Id, string Customer, string Sub)> PayingMemberAsync()
        {
            var c = await SignedInAsync();
            var id = (await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("id").GetGuid();
            var (customer, sub) = ($"cus_{Guid.NewGuid():N}", $"sub_{Guid.NewGuid():N}");
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<IamNutrition.Api.Data.AppDbContext>();
            await IamNutrition.Api.Billing.BillingEndpoints.SyncAsync(db, Meta(factory.Billing.AddSubscription(customer, sub), id));
            return (c, id, customer, sub);
        }
        static Stripe.Subscription Meta(Stripe.Subscription s, Guid userId) { s.Metadata["userId"] = userId.ToString(); return s; }

        var (member, id, customer, _) = await PayingMemberAsync();
        factory.Billing.AddPayment(customer, "ch_mine", 7999);
        factory.Billing.AddPayment("cus_someone_else", "ch_other", 7999);
        Assert.True((await member.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());
        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync($"/api/admin/members/{id}/billing")).StatusCode);

        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var view = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/members/{id}/billing");
        Assert.Equal("ch_mine", view.GetProperty("payments")[0].GetProperty("id").GetString());
        Assert.Equal("IAM-0001", view.GetProperty("invoices")[0].GetProperty("number").GetString());

        var refund = new { paymentId = "ch_mine", amountCents = (long?)2000, reason = "Double paiement signalé par le membre", cancelNow = false, requestId = Guid.NewGuid() };
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync($"/api/admin/members/{id}/billing/refund", refund with { reason = "non" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsJsonAsync($"/api/admin/members/{id}/billing/refund", refund with { paymentId = "ch_other" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsJsonAsync($"/api/admin/members/{id}/billing/refund", refund with { amountCents = 9999, requestId = Guid.NewGuid() })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await member.PostAsJsonAsync($"/api/admin/members/{id}/billing/refund", refund)).StatusCode);

        // Partial refund; the same request sent twice refunds once; Premium stays.
        var after = await (await admin.PostAsJsonAsync($"/api/admin/members/{id}/billing/refund", refund)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2000, after.GetProperty("refundedCents").GetInt64());
        after = await (await admin.PostAsJsonAsync($"/api/admin/members/{id}/billing/refund", refund)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2000, after.GetProperty("refundedCents").GetInt64());
        Assert.True((await member.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());

        // The rest, and the subscription ended at once: Premium is gone.
        after = await (await admin.PostAsJsonAsync($"/api/admin/members/{id}/billing/refund", refund with { amountCents = null, cancelNow = true, requestId = Guid.NewGuid() })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(7999, after.GetProperty("refundedCents").GetInt64());
        Assert.False((await member.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsJsonAsync($"/api/admin/members/{id}/billing/cancel", new { now = true, reason = "Déjà terminé" })).StatusCode);

        // Another member: cancel at the end of the period, then undo it.
        var (other, otherId, _, _) = await PayingMemberAsync();
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync($"/api/admin/members/{otherId}/billing/cancel", new { now = false, reason = "" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsJsonAsync($"/api/admin/members/{otherId}/billing/cancel", new { now = false, reason = "Demande du membre par courriel" })).StatusCode);
        var detail = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/members/{otherId}");
        Assert.True(detail.GetProperty("subscription").GetProperty("cancelAtPeriodEnd").GetBoolean());
        Assert.True((await other.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsJsonAsync($"/api/admin/members/{otherId}/billing/resume", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PostAsJsonAsync($"/api/admin/members/{otherId}/billing/resume", new { })).StatusCode);

        var audit = await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit");
        Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "billing.refund" && (a.GetProperty("details").GetString() ?? "").StartsWith("20,00 $ sur 79,99 $"));
        Assert.Contains(audit.EnumerateArray(), a => a.GetProperty("action").GetString() == "billing.resume");
    }

    [Fact]
    public async Task Shop_checkout_is_public_and_closed_until_prices_are_set()
    {
        var res = await factory.NewClient().PostAsJsonAsync("/api/shop/checkout", new { items = new[] { new { id = "proteine", qty = 1, unitPriceCents = 0 } } });
        Assert.Equal(HttpStatusCode.ServiceUnavailable, res.StatusCode);
    }

    [Fact]
    public void Checkout_session_ui_mode_follows_the_page_that_asks()
    {
        // Our own payment page (Stripe's Elements) wins; then Stripe's page inside ours; else the page hosted by Stripe.
        Assert.Equal("elements", IamNutrition.Api.Billing.BillingEndpoints.UiMode(elements: true, embedded: false));
        Assert.Equal("elements", IamNutrition.Api.Billing.BillingEndpoints.UiMode(elements: true, embedded: true));
        Assert.Equal("embedded_page", IamNutrition.Api.Billing.BillingEndpoints.UiMode(elements: false, embedded: true));
        Assert.Null(IamNutrition.Api.Billing.BillingEndpoints.UiMode(elements: false, embedded: false));
    }

    [Fact]
    public async Task Stripe_webhook_rejects_bad_signature()
    {
        var c = factory.NewClient();
        using var req = new HttpRequestMessage(HttpMethod.Post, "/api/billing/webhook") { Content = new StringContent("{}", Encoding.UTF8, "application/json") };
        req.Headers.Add("Stripe-Signature", "t=1,v1=deadbeef");
        Assert.Equal(HttpStatusCode.BadRequest, (await c.SendAsync(req)).StatusCode);
    }

    [Fact]
    public async Task Stripe_webhook_activates_premium()
    {
        var c = await SignedInAsync();
        var me = await c.GetFromJsonAsync<JsonElement>("/api/me");
        var userId = me.GetProperty("id").GetGuid();
        var periodEnd = DateTimeOffset.UtcNow.AddDays(30).ToUnixTimeSeconds();

        var payload = JsonSerializer.Serialize(new
        {
            id = "evt_test_1", @object = "event", api_version = "2025-09-30.clover", created = DateTimeOffset.UtcNow.ToUnixTimeSeconds(),
            type = "customer.subscription.created", livemode = false, pending_webhooks = 1,
            data = new
            {
                @object = new
                {
                    id = "sub_test_1", @object = "subscription", customer = "cus_test_1", status = "active", cancel_at_period_end = false,
                    metadata = new Dictionary<string, string> { ["userId"] = userId.ToString() },
                    items = new
                    {
                        @object = "list",
                        data = new[]
                        {
                            new
                            {
                                id = "si_1", @object = "subscription_item", current_period_end = periodEnd, current_period_start = periodEnd - 2592000,
                                price = new { id = "price_monthly_test", @object = "price" },
                            },
                        },
                    },
                },
            },
        });

        // The notice only names the subscription: its state is read in Stripe.
        var live = factory.Billing.AddSubscription("cus_test_1", "sub_test_1");
        live.Items.Data[0].Price.Id = "price_monthly_test";
        live.Metadata = new() { ["userId"] = userId.ToString() };
        var res = await c.SendAsync(SignedWebhook(payload));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);

        var status = await c.GetFromJsonAsync<JsonElement>("/api/billing/status");
        Assert.True(status.GetProperty("premium").GetBoolean());
        Assert.Equal("monthly", status.GetProperty("plan").GetString());
        Assert.True((await c.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("premium").GetBoolean());

        // Idempotent: the same event again does not create a duplicate.
        Assert.Equal(HttpStatusCode.OK, (await c.SendAsync(SignedWebhook(payload))).StatusCode);
        using var scope = factory.Services.CreateScope();
        Assert.Equal(1, await scope.ServiceProvider.GetRequiredService<AppDbContext>().Subscriptions.CountAsync(s => s.UserId == userId));
    }

    private static HttpRequestMessage SignedWebhook(string payload)
    {
        var ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var sig = Convert.ToHexString(HMACSHA256.HashData(Encoding.UTF8.GetBytes(ApiFactory.WebhookSecret), Encoding.UTF8.GetBytes($"{ts}.{payload}"))).ToLowerInvariant();
        var req = new HttpRequestMessage(HttpMethod.Post, "/api/billing/webhook") { Content = new StringContent(payload, Encoding.UTF8, "application/json") };
        req.Headers.Add("Stripe-Signature", $"t={ts},v1={sig}");
        return req;
    }
}
