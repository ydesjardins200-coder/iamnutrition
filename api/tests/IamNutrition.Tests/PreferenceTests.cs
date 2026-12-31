using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>What a member likes: theirs alone, closed lists only, gone when they say so.</summary>
public sealed class PreferenceTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<(HttpClient Client, string Email)> MemberAsync(bool profile = true)
    {
        var email = $"pref{Guid.NewGuid():N}@test.local";
        var c = factory.CreateClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        if (profile) (await c.PutAsJsonAsync("/api/profile", new { firstName = "J", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        return (c, email);
    }

    private static Dictionary<string, object?> Sport(params (string Key, object? Value)[] changes)
    {
        var s = new Dictionary<string, object?>
        {
            ["places"] = new[] { "Gym", "Home" }, ["gear"] = new Dictionary<string, string[]> { ["Home"] = ["Dumbbells", "Dumbbells"] },
            ["level"] = "Beginner", ["goal"] = "Strength", ["minutes"] = 20, ["days"] = new[] { 5, 0, 5 }, ["interests"] = new[] { "yoga", "cardio", "yoga" },
        };
        foreach (var (k, v) in changes) s[k] = v;
        return s;
    }

    private static Task<JsonElement> GetAsync(HttpClient c) => c.GetFromJsonAsync<JsonElement>("/api/preferences");

    private async Task<int> RowsAsync(string email)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.MemberPreferences.CountAsync(x => db.Profiles.Any(p => p.Id == x.ProfileId && db.Users.Any(u => u.Id == p.UserId && u.Email == email)));
    }

    [Fact]
    public async Task Sport_and_food_are_saved_apart_put_in_order_and_seen_by_their_member_only()
    {
        var (c, email) = await MemberAsync();
        var (other, _) = await MemberAsync();
        Assert.Equal("""{"sport":null,"foodTopics":[]}""", (await GetAsync(c)).GetRawText());

        (await c.PutAsJsonAsync("/api/preferences/sport", Sport())).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync("/api/preferences/food", new { topics = new[] { "repas-rapides", "vegan", "vegan" } })).EnsureSuccessStatusCode();
        const string saved = """{"sport":{"places":["Home","Gym"],"gear":{"Gym":[],"Home":["Dumbbells"]},"level":"Beginner","goal":"Strength","minutes":20,"days":[0,5],"interests":["cardio","yoga"]},"foodTopics":["vegan","repas-rapides"]}""";
        Assert.Equal(saved, (await GetAsync(c)).GetRawText());
        Assert.Equal("""{"sport":null,"foodTopics":[]}""", (await GetAsync(other)).GetRawText());
        Assert.Contains("\"preferences\":" + saved, JsonSerializer.Serialize(JsonDocument.Parse(await c.GetStringAsync("/api/account/export")).RootElement));

        // One half goes without the other; with nothing left, no row stays.
        (await c.DeleteAsync("/api/preferences/sport")).EnsureSuccessStatusCode();
        Assert.Equal("""{"sport":null,"foodTopics":["vegan","repas-rapides"]}""", (await GetAsync(c)).GetRawText());
        Assert.Equal(1, await RowsAsync(email));
        (await c.PutAsJsonAsync("/api/preferences/food", new { topics = Array.Empty<string>() })).EnsureSuccessStatusCode();
        Assert.Equal(0, await RowsAsync(email));
        (await c.DeleteAsync("/api/preferences/sport")).EnsureSuccessStatusCode();
        Assert.Equal(0, await RowsAsync(email));
    }

    [Fact]
    public async Task Only_our_own_values_are_accepted_and_a_refusal_changes_nothing()
    {
        var (c, _) = await MemberAsync();
        (await c.PutAsJsonAsync("/api/preferences/sport", Sport())).EnsureSuccessStatusCode();
        var before = (await GetAsync(c)).GetRawText();
        foreach (var bad in new[]
        {
            Sport(("places", Array.Empty<string>())), Sport(("places", null)), Sport(("places", new[] { "Moon" })), Sport(("places", new[] { "Gym" })),
            Sport(("gear", new Dictionary<string, string[]> { ["Home"] = ["None"] })), Sport(("gear", new Dictionary<string, string[]?> { ["Home"] = null })),
            Sport(("minutes", 25)), Sport(("days", new[] { 7 })), Sport(("interests", new[] { "mon texte" })), Sport(("level", "Expert")), Sport(("goal", 1)),
        })
            Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/preferences/sport", bad)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/preferences/food", new { topics = new[] { "vegan", "diabète" } })).StatusCode);
        Assert.Equal(before, (await GetAsync(c)).GetRawText());
    }

    [Fact]
    public async Task A_visitor_and_an_account_without_profile_have_none_and_they_leave_with_the_account()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync("/api/preferences")).StatusCode);
        var (fresh, _) = await MemberAsync(profile: false);
        Assert.Equal(HttpStatusCode.Conflict, (await fresh.GetAsync("/api/preferences")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await fresh.PutAsJsonAsync("/api/preferences/food", new { topics = new[] { "vegan" } })).StatusCode);
        (await fresh.GetAsync("/api/account/export")).EnsureSuccessStatusCode();

        var (c, email) = await MemberAsync();
        (await c.PutAsJsonAsync("/api/preferences/sport", Sport())).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var profile = await db.Profiles.Where(p => db.Users.Any(u => u.Id == p.UserId && u.Email == email)).Select(p => p.Id).SingleAsync();
        Assert.True(await db.MemberPreferences.AnyAsync(x => x.ProfileId == profile));
        (await c.SendAsync(new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "Password123" }) })).EnsureSuccessStatusCode();
        Assert.False(await db.MemberPreferences.AnyAsync(x => x.ProfileId == profile));
    }

    [Fact]
    public async Task Two_devices_saving_at_the_same_moment_both_succeed()
    {
        var (c, email) = await MemberAsync();
        var all = await Task.WhenAll(Enumerable.Range(0, 6).Select(i => i % 2 == 0
            ? c.PutAsJsonAsync("/api/preferences/sport", Sport()) : c.PutAsJsonAsync("/api/preferences/food", new { topics = new[] { "vegan" } })));
        Assert.All(all, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        var now = await GetAsync(c);
        Assert.Equal(JsonValueKind.Object, now.GetProperty("sport").ValueKind);
        Assert.Equal("vegan", now.GetProperty("foodTopics")[0].GetString());
        Assert.Equal(1, await RowsAsync(email));
    }
}
