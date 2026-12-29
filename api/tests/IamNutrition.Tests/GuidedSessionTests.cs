using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using static IamNutrition.Api.Endpoints.GuidedSessionEndpoints;

namespace IamNutrition.Tests;

/// <summary>Guided session (B-28): Premium only, last time, set by set, records.</summary>
public sealed class GuidedSessionTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly DateOnly Today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(-5));

    private async Task<HttpClient> SignedInAsync(bool premium = true)
    {
        var email = $"g{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true).SetProperty(u => u.OfferedPremiumUntil, premium ? DateTimeOffset.UtcNow.AddDays(30) : null));
        }
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "T", birthDate = "1990-01-01", sex = "M", heightCm = 180, weightKg = 80, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        return c;
    }

    /// <summary>A followed plan with one exercise on today's weekday, and on the same weekday of every week.</summary>
    private async Task<(Guid Item, int Exercise)> PlanAsync(HttpClient c, string exercise, int sets = 3)
    {
        int id;
        using (var scope = factory.Services.CreateScope())
            id = (await scope.ServiceProvider.GetRequiredService<AppDbContext>().Exercises.FirstAsync(e => e.Name == exercise)).Id;
        var plan = await Json(await c.PostAsJsonAsync("/api/training/plans", new { name = "Mon plan" }));
        var planId = plan.GetProperty("id").GetGuid();
        (await c.PostAsJsonAsync($"/api/training/plans/{planId}/items", new { dayIndex = TrainingEndpoints.DayIndexOf(Today), exerciseId = id, sets, amount = 10 })).EnsureSuccessStatusCode();
        (await c.PostAsync($"/api/training/plans/{planId}/follow", null)).EnsureSuccessStatusCode();
        var day = await c.GetFromJsonAsync<JsonElement>($"/api/training/day/{Iso(Today)}");
        return (day.GetProperty("planned")[0].GetProperty("item").GetProperty("id").GetGuid(), id);
    }

    private static string Iso(DateOnly d) => d.ToString("yyyy-MM-dd");
    private static async Task<JsonElement> Json(HttpResponseMessage r) { r.EnsureSuccessStatusCode(); return await r.Content.ReadFromJsonAsync<JsonElement>(); }
    private static Task<HttpResponseMessage> DoneAsync(HttpClient c, DateOnly date, Guid item, params (int Amount, double? Kg)[] sets) =>
        c.PostAsJsonAsync("/api/training/session/entries", new { date = Iso(date), planItemId = item, sets = sets.Select(s => new { amount = s.Amount, weightKg = s.Kg }) });

    [Fact]
    public async Task Free_members_keep_their_training_but_not_the_guided_session()
    {
        var c = await SignedInAsync(premium: false);
        var (item, _) = await PlanAsync(c, "Squat au poids du corps");
        Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync($"/api/training/session/{Iso(Today)}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await DoneAsync(c, Today, item, (10, null))).StatusCode);
        // Noting the session by hand is as free as before.
        (await c.PostAsync($"/api/training/day/{Iso(Today)}/done", null)).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task Sets_are_saved_one_by_one_and_come_back_as_last_time()
    {
        var c = await SignedInAsync();
        var (item, _) = await PlanAsync(c, "Squat au poids du corps");
        var before = await c.GetFromJsonAsync<JsonElement>($"/api/training/session/{Iso(Today)}");
        Assert.Equal(JsonValueKind.Null, before.GetProperty("items")[0].GetProperty("last").ValueKind);

        var week = Today.AddDays(-7);
        var first = await Json(await DoneAsync(c, week, item, (12, 20), (10, 20), (9, 22.5)));
        Assert.Equal(JsonValueKind.Null, first.GetProperty("record").ValueKind);
        var entry = first.GetProperty("entry");
        Assert.Equal((3, 10, 22.5), (entry.GetProperty("sets").GetInt32(), entry.GetProperty("amount").GetInt32(), entry.GetProperty("weightKg").GetDouble()));

        var now = (await c.GetFromJsonAsync<JsonElement>($"/api/training/session/{Iso(Today)}")).GetProperty("items")[0];
        Assert.Equal(Iso(week), now.GetProperty("last").GetProperty("date").GetString());
        Assert.Equal([12, 10, 9], now.GetProperty("last").GetProperty("sets").EnumerateArray().Select(s => s.GetProperty("amount").GetInt32()));
        Assert.Equal((9, 22.5), (now.GetProperty("best").GetProperty("amount").GetInt32(), now.GetProperty("best").GetProperty("weightKg").GetDouble()));
        Assert.Equal(JsonValueKind.Null, now.GetProperty("entryId").ValueKind);

        var second = await Json(await DoneAsync(c, Today, item, (10, 25)));
        Assert.Equal("Weight", second.GetProperty("record").GetProperty("kind").GetString());
        Assert.Equal(22.5, second.GetProperty("record").GetProperty("previousWeightKg").GetDouble());
        // Sent again after a lost answer: refused, not noted twice.
        Assert.Equal(HttpStatusCode.Conflict, (await DoneAsync(c, Today, item, (10, 25))).StatusCode);
        Assert.Equal(1, (await c.GetFromJsonAsync<JsonElement>($"/api/training/day/{Iso(Today)}")).GetProperty("entries").GetArrayLength());

        // The member's export holds the detail.
        Assert.Contains("22.5", await c.GetStringAsync("/api/account/export"));
    }

    [Fact]
    public async Task History_noted_by_hand_counts_and_a_correction_replaces_the_detail()
    {
        var c = await SignedInAsync();
        var (item, exercise) = await PlanAsync(c, "Squat au poids du corps");
        (await c.PostAsJsonAsync("/api/training/entries", new { date = Iso(Today.AddDays(-3)), exerciseId = exercise, sets = 3, amount = 10, weightKg = 18 })).EnsureSuccessStatusCode();
        var now = (await c.GetFromJsonAsync<JsonElement>($"/api/training/session/{Iso(Today)}")).GetProperty("items")[0];
        Assert.Equal(3, now.GetProperty("last").GetProperty("sets").GetArrayLength());

        var done = await Json(await DoneAsync(c, Today, item, (12, 18), (8, 18)));
        Assert.Equal("Reps", done.GetProperty("record").GetProperty("kind").GetString());
        var id = done.GetProperty("entry").GetProperty("id").GetGuid();
        (await c.PutAsJsonAsync($"/api/training/entries/{id}", new { sets = 2, amount = 11, weightKg = 18 })).EnsureSuccessStatusCode();
        using var scope = factory.Services.CreateScope();
        Assert.Null((await scope.ServiceProvider.GetRequiredService<AppDbContext>().WorkoutLog.AsNoTracking().FirstAsync(e => e.Id == id)).SetLog);
    }

    [Fact]
    public async Task Refuses_nonsense_and_other_peoples_plans()
    {
        var c = await SignedInAsync();
        var (item, _) = await PlanAsync(c, "Squat au poids du corps");
        Assert.Equal(HttpStatusCode.BadRequest, (await DoneAsync(c, Today, item)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await DoneAsync(c, Today, item, (0, null))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await DoneAsync(c, Today, item, (10, 900))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await DoneAsync(c, Today.AddYears(3), item, (10, null))).StatusCode);
        var other = await SignedInAsync();
        Assert.Equal(HttpStatusCode.BadRequest, (await DoneAsync(other, Today, item, (10, null))).StatusCode);
    }

    [Fact]
    public async Task Progress_is_premium_one_line_per_day_and_only_the_members_own()
    {
        var free = await SignedInAsync(premium: false);
        var c = await SignedInAsync();
        var (item, exercise) = await PlanAsync(c, "Squat au poids du corps");
        var url = $"/api/training/exercises/{exercise}/progress";
        Assert.Equal(HttpStatusCode.Forbidden, (await free.GetAsync(url)).StatusCode);
        Assert.Equal(0, (await c.GetFromJsonAsync<JsonElement>(url)).GetArrayLength());

        (await DoneAsync(c, Today, item, (10, 20), (8, 22.5))).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/training/entries", new { date = Iso(Today), exerciseId = exercise, sets = 1, amount = 5, weightKg = 25 })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/training/entries", new { date = Iso(Today.AddDays(-9)), exerciseId = exercise, sets = 3, amount = 10, weightKg = 18 })).EnsureSuccessStatusCode();
        var days = (await c.GetFromJsonAsync<JsonElement>(url)).EnumerateArray().ToList();
        Assert.Equal([Iso(Today.AddDays(-9)), Iso(Today)], days.Select(d => d.GetProperty("date").GetString()));
        Assert.Equal((3, 25.0), (days[1].GetProperty("sets").GetArrayLength(), days[1].GetProperty("best").GetProperty("weightKg").GetDouble()));
        // Someone else's history is not there.
        Assert.Equal(0, (await (await SignedInAsync()).GetFromJsonAsync<JsonElement>(url)).GetArrayLength());
    }

    [Fact]
    public void Records_need_something_to_beat()
    {
        static LoggedSet S(int amount, double? kg = null) => new(amount, kg);
        Assert.Null(Broken([], [S(10, 20)]));
        Assert.Null(Broken([S(10, 20)], [S(10, 20)]));
        // Lighter with more reps is not a record; the first load after sets without any is a start, not a record.
        Assert.Null(Broken([S(10, 20)], [S(15, 18)]));
        Assert.Null(Broken([S(10)], [S(10, 20)]));
        // 45 lb stored as 20.41 kg or 20.4 kg is the same load.
        Assert.Null(Broken([S(10, 20.41)], [S(10, 20.4)]));
        Assert.Equal(RecordKind.Reps, Broken([S(10, 20.41)], [S(11, 20.4)])!.Kind);
        Assert.Equal(RecordKind.Weight, Broken([S(12, 20)], [S(12, 20), S(5, 22.5)])!.Kind);
        Assert.Equal(new PersonalRecord(RecordKind.Reps, 45, null, 40, null), Broken([S(40), S(30)], [S(45), S(20)]));
    }

    [Fact]
    public void Same_sets_give_the_same_minutes_as_the_rest_of_training()
    {
        foreach (var (m, sets, amount, rest) in new[] { (ExerciseMeasure.Reps, 3, 10, (int?)null), (ExerciseMeasure.Seconds, 3, 30, 45), (ExerciseMeasure.Minutes, 1, 30, null), (ExerciseMeasure.Reps, 4, 8, 90) })
            Assert.Equal(TrainingEndpoints.MinutesFor(m, sets, amount, rest), Minutes(m, [.. Enumerable.Repeat(new LoggedSet(amount, null), sets)], rest));
    }
}
