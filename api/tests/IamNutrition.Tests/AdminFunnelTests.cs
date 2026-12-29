using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Billing;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Admin › dashboard: how far the new accounts went. Its own database, so the counts are exact.</summary>
public sealed class AdminFunnelTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<HttpClient> SignInAsync(string email, string password = "Password123")
    {
        var c = factory.NewClient();
        if (email != "admin@test.local") (await c.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password })).EnsureSuccessStatusCode();
        return c;
    }

    private static Task<HttpResponseMessage> ProfileAsync(HttpClient c) => c.PutAsJsonAsync("/api/profile",
        new { firstName = "F", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() });

    private async Task UpdateUserAsync(string email, Action<AppUser> change)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = await db.Users.SingleAsync(u => u.Email == email);
        change(user);
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task Funnel_counts_each_step_and_leaves_out_testers_and_the_team()
    {
        var admin = await SignInAsync("admin@test.local", "AdminPass123");
        async Task<JsonElement> Funnel(int days = 30) => await admin.GetFromJsonAsync<JsonElement>($"/api/admin/funnel?days={days}");
        static int[] Read(JsonElement f) => new[] { "signedUp", "profile", "firstFood", "secondDay", "checkout", "premium", "mature", "matureBack" }.Select(k => f.GetProperty(k).GetInt32()).ToArray();

        // Nobody yet: the admin account has a role, it is not a new member.
        Assert.Equal([0, 0, 0, 0, 0, 0, 0, 0], Read(await Funnel()));

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        string D(DateOnly d) => d.ToString("yyyy-MM-dd");

        // A: an account, nothing else.
        await SignInAsync($"a{Guid.NewGuid():N}@test.local");

        // B: profile, a food today and one yesterday (two active days), a payment opened, then Premium.
        var bEmail = $"b{Guid.NewGuid():N}@test.local";
        var b = await SignInAsync(bEmail);
        (await ProfileAsync(b)).EnsureSuccessStatusCode();
        var food = (await b.GetFromJsonAsync<JsonElement>("/api/foods?q=pomme&take=1"))[0].GetProperty("id").GetInt32();
        (await b.PostAsJsonAsync("/api/journal", new { date = D(today), meal = "Lunch", foodId = food, quantity = 1 })).EnsureSuccessStatusCode();
        (await b.PostAsJsonAsync("/api/journal", new { date = D(today.AddDays(-1)), meal = "Lunch", foodId = food, quantity = 1 })).EnsureSuccessStatusCode();

        // C: profile and one food, one day only.
        var c = await SignInAsync($"c{Guid.NewGuid():N}@test.local");
        (await ProfileAsync(c)).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/journal", new { date = D(today), meal = "Lunch", foodId = food, quantity = 1 })).EnsureSuccessStatusCode();

        // T: a tester who did everything: never counted.
        var tEmail = $"t{Guid.NewGuid():N}@test.local";
        var t = await SignInAsync(tEmail);
        (await ProfileAsync(t)).EnsureSuccessStatusCode();
        (await t.PostAsJsonAsync("/api/journal", new { date = D(today), meal = "Lunch", foodId = food, quantity = 1 })).EnsureSuccessStatusCode();
        await UpdateUserAsync(tEmail, u => u.IsTester = true);

        Assert.Equal([3, 2, 2, 1, 0, 0, 0, 0], Read(await Funnel()));

        // B goes to the shop's checkout: a Stripe customer exists, and that is not a step toward Premium.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.Users.SingleAsync(u => u.Email == bEmail);
            db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = $"cus_{Guid.NewGuid():N}" });
            await db.SaveChangesAsync();
            await Commerce.StartedAsync(db, "cs_funnel_shop", false, user.Id, shop: true, null, DateTimeOffset.UtcNow, Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance);
        }
        var shopOnly = await Funnel();
        Assert.Equal([3, 2, 2, 1, 0, 0, 0, 0], Read(shopOnly));
        Assert.Equal(1, shopOnly.GetProperty("shopCheckout").GetInt32());
        // Then opens a Premium payment, twice (two durations): one member.
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var user = await db.Users.SingleAsync(u => u.Email == bEmail);
            await Commerce.StartedAsync(db, "cs_funnel_1", false, user.Id, shop: false, "yearly", DateTimeOffset.UtcNow, Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance);
            await Commerce.StartedAsync(db, "cs_funnel_2", false, user.Id, shop: false, "monthly", DateTimeOffset.UtcNow, Microsoft.Extensions.Logging.Abstractions.NullLogger.Instance);
        }
        Assert.Equal([3, 2, 2, 1, 1, 0, 0, 0], Read(await Funnel()));
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Subscriptions.ExecuteUpdateAsync(x => x.SetProperty(s => s.Status, "active").SetProperty(s => s.CurrentPeriodEnd, DateTimeOffset.UtcNow.AddDays(30)));
        }
        Assert.Equal([3, 2, 2, 1, 1, 1, 0, 0], Read(await Funnel()));

        // Second week: only accounts of 14 days or more are looked at. M came back on its 9th day, N did not.
        var created = DateTimeOffset.UtcNow.AddDays(-20);
        var first = RecapEndpoints.FirstDay(created);
        foreach (var (prefix, back) in new[] { ("m", true), ("n", false) })
        {
            var email = $"{prefix}{Guid.NewGuid():N}@test.local";
            var m = await SignInAsync(email);
            (await ProfileAsync(m)).EnsureSuccessStatusCode();
            (await m.PostAsJsonAsync("/api/journal", new { date = D(first), meal = "Lunch", foodId = food, quantity = 1 })).EnsureSuccessStatusCode();
            if (back) (await m.PostAsJsonAsync("/api/journal", new { date = D(first.AddDays(8)), meal = "Lunch", foodId = food, quantity = 1 })).EnsureSuccessStatusCode();
            await UpdateUserAsync(email, u => u.CreatedAt = created);
        }
        Assert.Equal([5, 4, 4, 2, 1, 1, 2, 1], Read(await Funnel()));

        // The period: the last 7 days leave out the two accounts of 20 days; an unknown period means 30 days.
        Assert.Equal([3, 2, 2, 1, 1, 1, 0, 0], Read(await Funnel(7)));
        Assert.Equal(30, (await Funnel(12)).GetProperty("days").GetInt32());
        Assert.Equal(90, (await Funnel(90)).GetProperty("days").GetInt32());

        // Admin only.
        Assert.Equal(HttpStatusCode.Forbidden, (await b.GetAsync("/api/admin/funnel")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync("/api/admin/funnel")).StatusCode);
    }
}
