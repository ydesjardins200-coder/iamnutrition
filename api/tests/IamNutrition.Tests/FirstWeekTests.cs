using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>The first seven days (B-27): one suggestion, from what the member really did.</summary>
public sealed class FirstWeekTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly DateOnly Today = RecapEndpoints.FirstDay(DateTimeOffset.UtcNow);

    /// <summary>A member who did everything, on day 5, today included.</summary>
    private static readonly FirstWeekFacts All = new(5, 4, 2, 5, true, true, true, true, true);

    [Theory]
    // Nothing noted: the first step stays the first, even on the day of the recap.
    [InlineData(1, "start")]
    [InlineData(5, "start")]
    [InlineData(7, "start")]
    [InlineData(10, null)]
    public void Without_anything_noted_there_is_no_progress_to_show(int day, string? step) =>
        Assert.Equal(step, FirstWeek.Next(new(day, 0, 0, 0, false, false, false, false, false)));

    [Fact]
    public void A_step_waits_for_its_day_and_never_comes_back_once_done()
    {
        var f = new FirstWeekFacts(1, 1, 0, 1, true, false, false, true, false);
        Assert.Equal(FirstWeek.DoneToday, FirstWeek.Next(f));
        Assert.Equal(FirstWeek.Again, FirstWeek.Next(f with { Day = 2 }));
        Assert.Equal(FirstWeek.Keep, FirstWeek.Next(f with { Day = 2, Repeats = true, ActiveToday = false }));
        Assert.Equal(FirstWeek.Plan, FirstWeek.Next(f with { Day = 3, Repeats = true }));
        // A free member is not sent to a lock.
        Assert.Equal(FirstWeek.DoneToday, FirstWeek.Next(f with { Day = 3, Repeats = true, CanPlan = false }));
        Assert.Equal(FirstWeek.Move, FirstWeek.Next(f with { Day = 4, Repeats = true, HasPlan = true }));
        Assert.Equal(FirstWeek.Habits, FirstWeek.Next(f with { Day = 5, Repeats = true, HasPlan = true, MoveDays = 1 }));
        Assert.Equal(FirstWeek.DoneToday, FirstWeek.Next(All));
        Assert.Equal(FirstWeek.Eve, FirstWeek.Next(All with { Day = 6 }));
        Assert.Equal(FirstWeek.Recap, FirstWeek.Next(All with { Day = 7 }));
        Assert.Equal(FirstWeek.Recap, FirstWeek.Next(f with { Day = 9 }));
        Assert.Null(FirstWeek.Next(All with { Day = 10 }));
    }

    [Fact]
    public void Someone_who_only_moved_is_offered_a_meal_and_not_an_empty_recap()
    {
        var moved = new FirstWeekFacts(2, 0, 1, 1, false, false, false, false, false);
        Assert.Equal(FirstWeek.Meal, FirstWeek.Next(moved));
        Assert.Equal(FirstWeek.Meal, FirstWeek.Next(moved with { Day = 7 }));
    }

    private async Task<(HttpClient Client, string Email)> SignedInAsync(int joinedDaysAgo)
    {
        var email = $"w{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.Where(u => u.Email == email)
                .ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true).SetProperty(u => u.CreatedAt, DateTimeOffset.UtcNow.AddDays(-joinedDaysAgo)));
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        return (c, email);
    }

    private static async Task ProfileAsync(HttpClient c) => (await c.PutAsJsonAsync("/api/profile", new { firstName = "T", birthDate = "1990-01-01", sex = "M", heightCm = 180, weightKg = 80, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
    private static Task<HttpResponseMessage> GetAsync(HttpClient c) => c.GetAsync($"/api/first-week?today={Today:yyyy-MM-dd}");
    private static async Task<(int Day, string Step, int Active)> CardAsync(HttpClient c)
    {
        var j = await (await GetAsync(c)).Content.ReadFromJsonAsync<JsonElement>();
        return (j.GetProperty("day").GetInt32(), j.GetProperty("step").GetString()!, j.GetProperty("active").GetArrayLength());
    }

    [Fact]
    public async Task The_card_follows_the_journal_and_can_be_hidden()
    {
        var (c, _) = await SignedInAsync(3);
        Assert.Equal(HttpStatusCode.NoContent, (await GetAsync(c)).StatusCode);
        await ProfileAsync(c);
        Assert.Equal((4, "start", 0), await CardAsync(c));

        int food;
        using (var scope = factory.Services.CreateScope()) food = await scope.ServiceProvider.GetRequiredService<AppDbContext>().Foods.Where(f => f.IsActive).Select(f => f.Id).FirstAsync();
        async Task Eat(int daysAgo) => (await c.PostAsJsonAsync("/api/journal", new { date = $"{Today.AddDays(-daysAgo):yyyy-MM-dd}", meal = "Lunch", foodId = food, quantity = 1 })).EnsureSuccessStatusCode();
        await Eat(1);
        Assert.Equal((4, "again", 1), await CardAsync(c));
        await Eat(0);
        // Free: no plan to propose, so the next one is to move.
        Assert.Equal((4, "move", 2), await CardAsync(c));
        // A day before the account existed is not part of the week.
        await Eat(5);
        Assert.Equal((4, "move", 2), await CardAsync(c));

        (await c.PostAsync("/api/first-week/hide", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await GetAsync(c)).StatusCode);
    }

    [Fact]
    public async Task Members_of_longer_standing_never_see_it()
    {
        var (c, _) = await SignedInAsync(12);
        await ProfileAsync(c);
        Assert.Equal(HttpStatusCode.NoContent, (await GetAsync(c)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await GetAsync(factory.NewClient())).StatusCode);
    }
}
