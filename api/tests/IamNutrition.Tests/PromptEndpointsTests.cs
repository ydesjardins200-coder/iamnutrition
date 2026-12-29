using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Invitations to Premium, from the member's journal to the admin's figures.</summary>
public sealed class PromptEndpointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly DateOnly Today = RecapEndpoints.FirstDay(DateTimeOffset.UtcNow);
    private static string D(DateOnly d) => d.ToString("yyyy-MM-dd");

    private async Task<T> DbAsync<T>(Func<AppDbContext, Task<T>> work)
    {
        using var scope = factory.Services.CreateScope();
        return await work(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private async Task<HttpClient> AdminAsync(bool enabled = true)
    {
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync("/api/admin/prompts", new { enabled, gapDays = 3, pauseDays = 30 })).EnsureSuccessStatusCode();
        return c;
    }

    private async Task<(HttpClient, Guid)> MemberAsync(params int[] mealsDaysAgo)
    {
        var email = $"pr{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "P", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        var id = await DbAsync(db => db.Users.Where(u => u.Email == email).Select(u => u.Id).SingleAsync());
        await MealsAsync(id, mealsDaysAgo);
        return (c, id);
    }

    private Task MealsAsync(Guid id, params int[] daysAgo) => DbAsync(async db =>
    {
        var profile = await db.Profiles.Where(p => p.UserId == id).Select(p => p.Id).SingleAsync();
        var food = await db.Foods.Select(f => f.Id).FirstAsync();
        foreach (var d in daysAgo) db.FoodLog.Add(new FoodLogEntry { ProfileId = profile, Date = Today.AddDays(-d), FoodId = food, Quantity = 1 });
        return await db.SaveChangesAsync();
    });

    private static async Task<string?> NextAsync(HttpClient c, DateOnly? today = null)
    {
        var r = await c.GetAsync($"/api/prompts/next?today={D(today ?? Today)}");
        if (r.StatusCode == HttpStatusCode.NoContent) return null;
        r.EnsureSuccessStatusCode();
        return (await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("key").GetString();
    }
    private static async Task NoteAsync(HttpClient c, string key, string what, DateOnly? today = null) =>
        Assert.Equal(HttpStatusCode.NoContent, (await c.PostAsync($"/api/prompts/{key}/{what}?today={D(today ?? Today)}", null)).StatusCode);
    private static async Task<JsonElement> ResultAsync(HttpClient admin, string key) =>
        (await admin.GetFromJsonAsync<JsonElement>("/api/admin/prompts")).GetProperty("results").EnumerateArray().Single(x => x.GetProperty("key").GetString() == key);
    private static string Read(JsonElement r) => string.Join(" ", new[] { "shown", "clicked", "dismissed", "premium" }.Select(k => r.GetProperty(k).GetInt32()));

    [Fact]
    public async Task From_the_first_meal_to_a_no_that_is_respected()
    {
        await AdminAsync(enabled: false);
        var (c, id) = await MemberAsync(0);
        Assert.Null(await NextAsync(c)); // off until Yan turns it on
        await AdminAsync();
        Assert.Equal("first-meal", await NextAsync(c));

        // Seen twice today, in two tabs at once: one day. It stays while the day lasts.
        await Task.WhenAll(NoteAsync(c, "first-meal", "view"), NoteAsync(c, "first-meal", "view"));
        Assert.Equal((1, "first-meal"), (await DbAsync(db => db.PremiumPrompts.Where(p => p.UserId == id).Select(p => p.DaysShown).SingleAsync()), await NextAsync(c)));

        // Closed: nothing takes its place, even with another moment reached.
        await NoteAsync(c, "first-meal", "dismiss");
        await MealsAsync(id, 1, 2, 3);
        Assert.Null(await NextAsync(c));
        // Four days later, the next moment may come.
        await DbAsync(db => db.PremiumPrompts.Where(p => p.UserId == id).ExecuteUpdateAsync(x => x.SetProperty(p => p.LastShownOn, Today.AddDays(-4)).SetProperty(p => p.DismissedOn, Today.AddDays(-4))));
        Assert.Equal("three-days", await NextAsync(c));

        // "Ne plus me proposer": nothing more, until they change their mind.
        var pref = await (await c.PutAsJsonAsync("/api/prompts/preference", new { on = false })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(pref.GetProperty("on").GetBoolean());
        Assert.Null(await NextAsync(c));
        await c.PutAsJsonAsync("/api/prompts/preference", new { on = true });
        Assert.Equal("three-days", await NextAsync(c));
    }

    [Fact]
    public async Task Nothing_for_a_subscriber_nor_for_a_member_whose_payment_is_waiting()
    {
        await AdminAsync();
        foreach (var status in new[] { "active", "past_due" })
        {
            var (c, id) = await MemberAsync(0, 1, 2);
            Assert.Equal("three-days", await NextAsync(c));
            await DbAsync(async db => { db.Subscriptions.Add(new Subscription { UserId = id, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = status, CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(20) }); return await db.SaveChangesAsync(); });
            Assert.Null(await NextAsync(c));
        }
    }

    [Fact]
    public async Task The_admin_counts_people_who_followed_then_paid()
    {
        var admin = await AdminAsync();
        await DbAsync(db => db.PremiumPrompts.ExecuteDeleteAsync());
        var (paid, paidId) = await MemberAsync();
        var (before, beforeId) = await MemberAsync();
        var (closed, closedId) = await MemberAsync();
        var (tester, testerId) = await MemberAsync();
        await DbAsync(db => db.Users.Where(u => u.Id == testerId).ExecuteUpdateAsync(x => x.SetProperty(u => u.IsTester, true)));
        foreach (var c in new[] { paid, before, tester }) await NoteAsync(c, "three-days", "click");
        await NoteAsync(closed, "three-days", "dismiss");
        await NoteAsync(paid, "micronutrients", "view");
        await DbAsync(async db =>
        {
            foreach (var (who, at) in new[] { (paidId, DateTimeOffset.UtcNow), (beforeId, DateTimeOffset.UtcNow.AddDays(-5)), (closedId, DateTimeOffset.UtcNow) })
                db.CommerceEvents.Add(new CommerceEvent { Key = $"{Guid.NewGuid()}", Name = CommerceEvent.PremiumPurchase, UserId = who, Source = "in_x", At = at });
            return await db.SaveChangesAsync();
        });
        Assert.Equal("3 2 1 1", Read(await ResultAsync(admin, "three-days"))); // paid before following, or without following: not counted
        Assert.Equal("1 0 0 0", Read(await ResultAsync(admin, "micronutrients")));
    }

    [Fact]
    public async Task Only_known_moments_real_days_sound_settings_and_the_admin()
    {
        var admin = await AdminAsync();
        var (c, id) = await MemberAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await c.PostAsync("/api/prompts/inconnu/view", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await c.PostAsync("/api/prompts/first-meal/delete", null)).StatusCode);
        await NoteAsync(c, "first-meal", "view", Today.AddDays(400)); // a wrong clock is not believed
        Assert.Equal(Today, await DbAsync(db => db.PremiumPrompts.Where(p => p.UserId == id).Select(p => p.LastShownOn).SingleAsync()));
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/admin/prompts", new { enabled = true, gapDays = 0, pauseDays = 30 })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync("/api/admin/prompts")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync("/api/prompts/next")).StatusCode);
        // Gone with the account.
        Assert.Equal(HttpStatusCode.NoContent, (await c.SendAsync(new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "Password123" }) })).StatusCode);
        Assert.False(await DbAsync(db => db.PremiumPrompts.AnyAsync(p => p.UserId == id)));
    }
}
