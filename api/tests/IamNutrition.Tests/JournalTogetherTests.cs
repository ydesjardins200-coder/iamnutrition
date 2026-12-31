using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>The journal written from two devices, or by the same request sent twice, at the same moment.</summary>
public sealed class JournalTogetherTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly string Today = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");
    private static readonly string Yesterday = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(-1).ToString("yyyy-MM-dd");

    private async Task<(HttpClient Client, int[] Foods)> MemberAsync()
    {
        var email = $"jt{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "J", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        return (c, await scope.ServiceProvider.GetRequiredService<AppDbContext>().Foods.Where(f => f.IsActive).OrderBy(f => f.Id).Select(f => f.Id).Take(2).ToArrayAsync());
    }

    private static Task<HttpResponseMessage[]> Together(int n, Func<int, Task<HttpResponseMessage>> send) => Task.WhenAll(Enumerable.Range(0, n).Select(send));
    private static async Task<List<JsonElement>> EntriesAsync(HttpClient c, string date) =>
        (await c.GetFromJsonAsync<JsonElement>($"/api/journal/{date}")).GetProperty("meals").EnumerateArray().SelectMany(m => m.GetProperty("entries").EnumerateArray()).ToList();

    [Fact]
    public async Task The_same_add_sent_twice_at_once_is_one_entry_and_both_answers_show_it()
    {
        var (c, foods) = await MemberAsync();
        for (var round = 0; round < 5; round++) // the two must meet between the check and the save
        {
            var clientId = Guid.NewGuid();
            var all = await Together(6, _ => c.PostAsJsonAsync("/api/journal", new { date = Today, meal = "Lunch", foodId = foods[0], quantity = 100, clientId }));
            Assert.All(all, r => Assert.True(r.IsSuccessStatusCode, $"{(int)r.StatusCode}"));
            Assert.Single((await Task.WhenAll(all.Select(r => r.Content.ReadFromJsonAsync<JsonElement>()))).Select(e => e.GetProperty("id").GetGuid()).Distinct());
        }
        Assert.Equal(5, (await EntriesAsync(c, Today)).Count);
    }

    [Fact]
    public async Task A_meal_copied_from_two_devices_at_once_lands_once_when_it_must_be_empty()
    {
        var (c, foods) = await MemberAsync();
        foreach (var f in foods) (await c.PostAsJsonAsync("/api/journal", new { date = Yesterday, meal = "Dinner", foodId = f, quantity = 100 })).EnsureSuccessStatusCode();
        var copy = new { fromDate = Yesterday, fromMeal = "Dinner", toDate = Today, toMeal = "Dinner", onlyIfEmpty = true };
        var all = await Together(6, _ => c.PostAsJsonAsync("/api/journal/copy", copy));
        Assert.Equal(1, all.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal(5, all.Count(r => r.StatusCode == HttpStatusCode.Conflict));
        Assert.Equal(2, (await EntriesAsync(c, Today)).Count);

        // Without it, as before: copying again adds again (a second helping is a choice).
        (await c.PostAsJsonAsync("/api/journal/copy", new { copy.fromDate, copy.fromMeal, copy.toDate, copy.toMeal })).EnsureSuccessStatusCode();
        Assert.Equal(4, (await EntriesAsync(c, Today)).Count);

        // Another meal of the day does not count as this one; a whole day looks at the whole day.
        (await c.PostAsJsonAsync("/api/journal/copy", new { fromDate = Yesterday, fromMeal = "Dinner", toDate = Today, toMeal = "Lunch", onlyIfEmpty = true })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await c.PostAsJsonAsync("/api/journal/copy", new { fromDate = Yesterday, toDate = Today, onlyIfEmpty = true })).StatusCode);
    }

    [Fact]
    public async Task The_first_glass_and_the_first_weighing_of_the_day_sent_together_never_fail()
    {
        var (c, _) = await MemberAsync();
        var water = await Together(6, i => c.PutAsJsonAsync($"/api/habits/{Today}", new { waterCups = i + 1, habits = Array.Empty<string>() }));
        Assert.All(water, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        var weight = await Together(6, i => c.PutAsJsonAsync($"/api/weight/{Today}", new { weightKg = 60 + i }));
        Assert.All(weight, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        Assert.Single((await c.GetFromJsonAsync<JsonElement>("/api/weight")).GetProperty("entries").EnumerateArray(), e => e.GetProperty("date").GetString() == Today);
    }

    [Fact]
    public async Task Independent_habit_edits_merge_and_conflicting_water_does_not_overwrite()
    {
        var (c, _) = await MemberAsync();
        var url = $"/api/habits/{Today}";
        var before = new { waterCups = 2, habits = new[] { "sleep" } };
        (await c.PutAsJsonAsync(url, before)).EnsureSuccessStatusCode();
        var changes = new[]
        {
            new { waterCups = 3, habits = new[] { "sleep" }, before },
            new { waterCups = 2, habits = new[] { "sleep", "steps" }, before },
            new { waterCups = 2, habits = Array.Empty<string>(), before }
        };
        var responses = await Together(3, i => c.PutAsJsonAsync(url, changes[i]));
        Assert.All(responses, r => r.EnsureSuccessStatusCode());
        // Replaying an already applied edit must not increment a second time.
        (await c.PutAsJsonAsync(url, changes[0])).EnsureSuccessStatusCode();
        var stale = await c.PutAsJsonAsync(url, new { waterCups = 1, habits = new[] { "protein" }, before });
        Assert.Equal(HttpStatusCode.Conflict, stale.StatusCode);
        var day = await c.GetFromJsonAsync<JsonElement>(url);
        Assert.Equal(3, day.GetProperty("waterCups").GetInt32());
        var checks = day.GetProperty("habits").EnumerateArray().ToDictionary(h => h.GetProperty("code").GetString()!, h => h.GetProperty("done").GetBoolean());
        Assert.True(checks["steps"]);
        Assert.False(checks["sleep"]);
        Assert.False(checks["protein"]);
    }
}
