using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Admin › dashboard: who comes back after signing up. Its own database, so the counts are exact.</summary>
public sealed class RetentionTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly DateOnly Today = RecapEndpoints.FirstDay(DateTimeOffset.UtcNow);

    private async Task<HttpClient> SignInAsync(string email, string password = "Password123")
    {
        var c = factory.NewClient();
        if (email != "admin@test.local") (await c.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password })).EnsureSuccessStatusCode();
        return c;
    }

    /// <summary>An account that signed up this many days ago, with a food noted on these days after (null: no profile at all).</summary>
    private async Task<Guid> AccountAsync(int daysAgo, int[]? foodOn, bool tester = false, int? exerciseOn = null)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        // Noon in Quebec, give or take an hour: always the intended day.
        var at = new DateTimeOffset(Today.AddDays(-daysAgo).ToDateTime(new TimeOnly(17, 0)), TimeSpan.Zero);
        var email = $"r{Guid.NewGuid():N}@test.local";
        var user = new AppUser { Email = email, UserName = email, CreatedAt = at, IsTester = tester };
        db.Users.Add(user);
        if (foodOn is not null)
        {
            var profile = new Profile { UserId = user.Id, FirstName = "R", BirthDate = new(1990, 1, 1), HeightCm = 170, WeightKg = 70 };
            db.Profiles.Add(profile);
            var food = await db.Foods.Select(f => f.Id).FirstAsync();
            foreach (var d in foodOn) db.FoodLog.Add(new FoodLogEntry { ProfileId = profile.Id, Date = Today.AddDays(d - daysAgo), FoodId = food, Quantity = 1 });
            if (exerciseOn is { } x) db.WorkoutLog.Add(new WorkoutLogEntry { ProfileId = profile.Id, Date = Today.AddDays(x - daysAgo), ExerciseId = await db.Exercises.Select(e => e.Id).FirstAsync(), Minutes = 10 });
        }
        await db.SaveChangesAsync();
        return user.Id;
    }

    private static string Read(JsonElement x) => string.Join(" ", x.GetProperty("marks").EnumerateArray().Select(m => $"{m.GetProperty("back").GetInt32()}/{m.GetProperty("eligible").GetInt32()}"));

    [Fact]
    public async Task Each_mark_counts_only_accounts_old_enough_and_leaves_out_testers_and_the_team()
    {
        var admin = await SignInAsync("admin@test.local", "AdminPass123");
        Task<JsonElement> Get(string q = "") => admin.GetFromJsonAsync<JsonElement>("/api/admin/retention" + q);
        var empty = await Get();
        Assert.Equal(0, empty.GetProperty("size").GetInt32());
        Assert.Equal("0/0 0/0 0/0 0/0 0/0 0/0", Read(empty));

        await AccountAsync(0, [0]); // today: too young for everything
        await AccountAsync(1, [0, 1]); // its day 1 is today, not over yet
        await AccountAsync(2, [0, 1]); // back the next day
        await AccountAsync(21, [0, 13], exerciseOn: 14); // second week by its last day, third week by an exercise
        await AccountAsync(20, null); // never made a profile: still an account that did not come back
        await AccountAsync(100, [0, 1, 6, 29, 37, 96]); // only the next day and the last day of the 90 window; 6, 29 and 37 are outside every window
        await AccountAsync(100, [1, 7, 14, 30, 60, 90], tester: true);

        var all = await Get();
        Assert.Equal(6, all.GetProperty("size").GetInt32());
        Assert.Equal("month", all.GetProperty("by").GetString());
        // Day 14 needs 21 days: the account of 20 days is not looked at yet.
        Assert.Equal("2/4 1/3 1/2 0/1 0/1 1/1", Read(all));

        // A period: only accounts created in it, by week when it is short.
        string D(int ago) => Today.AddDays(-ago).ToString("yyyy-MM-dd");
        var some = await Get($"?from={D(21)}&to={D(2)}");
        Assert.Equal(("week", 3), (some.GetProperty("by").GetString(), some.GetProperty("size").GetInt32()));
        Assert.Equal("1/3 1/2 1/1 0/0 0/0 0/0", Read(some));
        Assert.Equal(3, some.GetProperty("cohorts").EnumerateArray().Sum(c => c.GetProperty("size").GetInt32()));
        Assert.All(some.GetProperty("cohorts").EnumerateArray(), c => Assert.Equal(DayOfWeek.Monday, DateOnly.Parse(c.GetProperty("start").GetString()!).DayOfWeek));

        Assert.Equal(HttpStatusCode.BadRequest, (await admin.GetAsync($"/api/admin/retention?from={D(1)}&to={D(5)}")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.GetAsync($"/api/admin/retention?from={D(900)}")).StatusCode);

        // Counts only, and for the admin only.
        Assert.DoesNotContain("test.local", all.GetRawText());
        Assert.Equal(HttpStatusCode.Forbidden, (await (await SignInAsync($"x{Guid.NewGuid():N}@test.local")).GetAsync("/api/admin/retention")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().GetAsync("/api/admin/retention")).StatusCode);
    }

    [Fact]
    public void An_account_enters_a_mark_once_its_whole_window_is_over()
    {
        var first = new DateOnly(2026, 11, 2);
        int Eligible(int day, int age) => RetentionEndpoints.Build([new(first, [])], first, first, first.AddDays(age)).Marks.Single(m => m.Day == day).Eligible;
        Assert.Equal((0, 1), (Eligible(1, 1), Eligible(1, 2)));
        Assert.Equal((0, 1), (Eligible(7, 13), Eligible(7, 14)));
        Assert.Equal((0, 1), (Eligible(90, 96), Eligible(90, 97)));
    }

    [Fact]
    public void Sunday_and_monday_are_two_weeks_and_the_newest_group_comes_first()
    {
        var sunday = new DateOnly(2026, 11, 8);
        var r = RetentionEndpoints.Build([new(sunday, []), new(sunday.AddDays(1), []), new(sunday.AddDays(7), [])], sunday, sunday.AddDays(30), sunday.AddDays(30));
        Assert.Equal([(new DateOnly(2026, 11, 9), 2), (new DateOnly(2026, 11, 2), 1)], r.Cohorts.Select(c => (c.Start, c.Size)));
    }
}
