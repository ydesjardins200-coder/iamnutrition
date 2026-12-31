using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>What the member's own list says of each plan: followed, finished or stopped.</summary>
public sealed class MealPlanListTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task A_plan_is_finished_the_day_after_its_last_one_in_Quebec_and_a_followed_plan_is_never_called_stopped()
    {
        // 9 p.m. in Quebec: already the next day in UTC.
        var evening = new DateTimeOffset(DateTime.UtcNow.Date.AddHours(2), TimeSpan.Zero);
        var today = DateOnly.FromDateTime(evening.UtcDateTime).AddDays(-1);
        using var late = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s => s.AddSingleton<TimeProvider>(new FixedClock(evening))));
        var email = $"mpl{Guid.NewGuid():N}@test.local";
        var c = late.CreateClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "J", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = await db.Users.SingleAsync(u => u.Email == email);
        db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = "active", CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(30) });
        await db.SaveChangesAsync();
        var profile = await db.Profiles.Where(p => p.UserId == user.Id).Select(p => p.Id).SingleAsync();

        async Task<Guid> PlanAsync(string name) =>
            (await (await c.PostAsJsonAsync("/api/meal-plans", new { kind = "SingleDay", name })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetGuid();
        Guid lastDay = await PlanAsync("Dernier jour"), stopped = await PlanAsync("Arrêté"), again = await PlanAsync("Repris"), free = await PlanAsync("Libre");
        void Program(Guid plan, DateOnly end, DateTimeOffset? endedAt = null) => db.PlanPrograms.Add(new PlanProgram
        {
            ProfileId = profile, MealPlanId = plan, TemplateName = "T", Goal = TemplateGoal.Maintain, Duration = ProgramDuration.Week,
            StartDate = end.AddDays(-6), EndDate = end, StartWeightKg = 60, MaintenanceKcal = 2000, TargetKcal = 2000, EndedAt = endedAt,
        });
        Program(lastDay, today);
        Program(stopped, today.AddDays(3), evening.AddDays(-1));
        Program(again, today.AddDays(3), evening.AddDays(-1));
        await db.SaveChangesAsync();
        (await c.PutAsJsonAsync($"/api/meal-plans/{again}/follow", new { follow = true })).EnsureSuccessStatusCode();

        async Task<Dictionary<Guid, JsonElement>> ListAsync() => (await c.GetFromJsonAsync<JsonElement>("/api/meal-plans")).EnumerateArray().ToDictionary(x => x.GetProperty("id").GetGuid());
        var list = await ListAsync();
        (bool Followed, bool Finished, bool Stopped, bool HasEnd) State(Guid id) => (list[id].GetProperty("followed").GetBoolean(), list[id].GetProperty("finished").GetBoolean(),
            list[id].GetProperty("stopped").GetBoolean(), list[id].GetProperty("programEnd").ValueKind != JsonValueKind.Null);
        Assert.Equal((false, false, false, true), State(lastDay));
        Assert.Equal((false, false, true, true), State(stopped));
        Assert.Equal((true, false, false, false), State(again));
        Assert.Equal((false, false, false, false), State(free));

        await db.PlanPrograms.Where(x => x.MealPlanId == lastDay).ExecuteUpdateAsync(s => s.SetProperty(x => x.EndDate, today.AddDays(-1)));
        list = await ListAsync();
        Assert.Equal((false, true, false, true), State(lastDay));
    }
}
