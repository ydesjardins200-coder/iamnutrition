using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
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
    private readonly string _db = $"iam_test_{Guid.NewGuid():N}";
    private static string Server => Environment.GetEnvironmentVariable("TEST_PG") ?? "Host=localhost;Username=postgres;Password=dev";
    public string ConnectionString => $"{Server};Database={_db}";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Default", ConnectionString);
        builder.UseSetting("Stripe:WebhookSecret", WebhookSecret);
        builder.UseSetting("Stripe:Prices:Monthly", "price_monthly_test");
        builder.UseSetting("Stripe:Prices:Yearly", "price_yearly_test");
        builder.UseSetting("Admin:Email", "admin@test.local");
        builder.UseSetting("Admin:Password", "AdminPass123");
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

    public HttpClient NewClient() => CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
}

public sealed class ApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private async Task<HttpClient> SignedInAsync(string? email = null, string password = "Password123")
    {
        email ??= $"u{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        if (email != "admin@test.local")
            (await c.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password })).EnsureSuccessStatusCode();
        return c;
    }

    [Fact]
    public async Task Health_and_migrations_and_seed()
    {
        var c = factory.NewClient();
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/health")).StatusCode);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(1107, await db.Foods.CountAsync());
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
        var rows = await db.ProAccessRequests.ToListAsync();
        Assert.Single(rows);
        Assert.Equal("julie@clinique.test", rows[0].Email);

        Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync("/api/admin/pro-access-requests")).StatusCode);
        var admin = await SignedInAsync("admin@test.local", "AdminPass123");
        var list = await admin.GetFromJsonAsync<JsonElement>("/api/admin/pro-access-requests");
        Assert.Equal(1, list.GetArrayLength());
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
    public async Task Shop_checkout_is_public_and_closed_until_prices_are_set()
    {
        var res = await factory.NewClient().PostAsJsonAsync("/api/shop/checkout", new { items = new[] { new { id = "proteine", qty = 1, unitPriceCents = 0 } } });
        Assert.Equal(HttpStatusCode.ServiceUnavailable, res.StatusCode);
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
