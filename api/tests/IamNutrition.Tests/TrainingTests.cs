using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Volet Entraînement: library, journal, own plans, programs and their admin.</summary>
public sealed class TrainingTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly DateOnly Monday = new(2026, 11, 30);

    private async Task<HttpClient> SignedInAsync(string? email = null, bool profile = true)
    {
        email ??= $"t{Guid.NewGuid():N}@test.local";
        var password = email == "admin@test.local" ? "AdminPass123" : "Password123";
        var c = factory.NewClient();
        if (email != "admin@test.local")
        {
            (await c.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true));
        }
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password })).EnsureSuccessStatusCode();
        if (profile)
            (await c.PutAsJsonAsync("/api/profile", new { firstName = "T", birthDate = "1990-01-01", sex = "M", heightCm = 180, weightKg = 80, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        return c;
    }

    private async Task<int> ExerciseIdAsync(string name)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return (await db.Exercises.FirstAsync(e => e.Name == name)).Id;
    }

    [Fact]
    public void Minutes_and_calories_follow_the_met_formula()
    {
        // 3 × 10 reps ≈ 3 s each + 2 rests of 60 s = 210 s.
        Assert.Equal(3.5, TrainingEndpoints.MinutesFor(ExerciseMeasure.Reps, 3, 10, null));
        // Plank 3 × 30 s with 45 s rest = 180 s.
        Assert.Equal(3, TrainingEndpoints.MinutesFor(ExerciseMeasure.Seconds, 3, 30, 45));
        Assert.Equal(30, TrainingEndpoints.MinutesFor(ExerciseMeasure.Minutes, 1, 30, null));
        // Jogging (MET 7), 80 kg, 30 min.
        Assert.Equal(280, TrainingEndpoints.KcalFor(7, 80, 30));
        Assert.Equal(0, TrainingEndpoints.DayIndexOf(Monday));
        Assert.Equal(6, TrainingEndpoints.DayIndexOf(Monday.AddDays(6)));
    }

    [Fact]
    public async Task Library_is_seeded_and_searchable()
    {
        var c = await SignedInAsync(profile: false);
        var all = await c.GetFromJsonAsync<JsonElement>("/api/training/exercises");
        Assert.True(all.GetArrayLength() >= 45);
        var squats = await c.GetFromJsonAsync<JsonElement>("/api/training/exercises?q=squat");
        Assert.True(squats.GetArrayLength() >= 2);
        Assert.All(squats.EnumerateArray(), e => Assert.Contains("quat", e.GetProperty("name").GetString()));
        var cardio = await c.GetFromJsonAsync<JsonElement>("/api/training/exercises?kind=Cardio&muscle=Cardio");
        Assert.Contains(cardio.EnumerateArray(), e => e.GetProperty("name").GetString() == "Jogging modéré" && e.GetProperty("measure").GetString() == "Minutes");
        // Same METs as the cardio catalog of Dom's Excel.
        Assert.Equal(7, cardio.EnumerateArray().First(e => e.GetProperty("name").GetString() == "Jogging modéré").GetProperty("met").GetDouble());
    }

    [Fact]
    public async Task Plan_shows_its_session_in_the_journal_and_done_logs_it()
    {
        var c = await SignedInAsync();
        var squat = await ExerciseIdAsync("Squat au poids du corps");
        var plank = await ExerciseIdAsync("Planche");
        var jog = await ExerciseIdAsync("Jogging modéré");

        var created = await c.PostAsJsonAsync("/api/training/plans", new { name = "Ma semaine" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var plan = await created.Content.ReadFromJsonAsync<JsonElement>();
        var id = plan.GetProperty("id").GetString();
        Assert.True(plan.GetProperty("followed").GetBoolean()); // first plan = followed

        (await c.PostAsJsonAsync($"/api/training/plans/{id}/items", new { dayIndex = 0, exerciseId = squat, sets = 3, amount = 12 })).EnsureSuccessStatusCode();
        var withPlank = await (await c.PostAsJsonAsync($"/api/training/plans/{id}/items", new { dayIndex = 0, exerciseId = plank })).Content.ReadFromJsonAsync<JsonElement>();
        var monday = withPlank.GetProperty("days")[0];
        Assert.Equal(2, monday.GetProperty("items").GetArrayLength());
        // Defaults by measure: plank = 3 × 30 s.
        Assert.Equal(30, monday.GetProperty("items")[1].GetProperty("amount").GetInt32());
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync($"/api/training/plans/{id}/items", new { dayIndex = 7, exerciseId = squat })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync($"/api/training/plans/{id}/items", new { dayIndex = 0, exerciseId = squat, sets = 50 })).StatusCode);

        // Copy Monday to Wednesday and Friday.
        var copied = await (await c.PostAsJsonAsync($"/api/training/plans/{id}/copy-day", new { fromDay = 0, toDays = new[] { 2, 4 } })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, copied.GetProperty("days")[4].GetProperty("items").GetArrayLength());

        // The journal shows Monday's session as planned; Tuesday has none.
        var day = await c.GetFromJsonAsync<JsonElement>($"/api/training/day/{Monday:yyyy-MM-dd}");
        Assert.Equal("Ma semaine", day.GetProperty("planName").GetString());
        Assert.Equal(2, day.GetProperty("planned").GetArrayLength());
        Assert.Equal(0, (await c.GetFromJsonAsync<JsonElement>($"/api/training/day/{Monday.AddDays(1):yyyy-MM-dd}")).GetProperty("planned").GetArrayLength());

        // Check off one row, then "Séance faite" logs the rest (not twice).
        var itemId = day.GetProperty("planned")[0].GetProperty("item").GetProperty("id").GetString();
        (await c.PostAsJsonAsync("/api/training/entries", new { date = Monday, exerciseId = squat, planItemId = itemId })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await c.PostAsJsonAsync("/api/training/entries", new { date = Monday, exerciseId = squat, planItemId = itemId })).StatusCode);
        var done = await (await c.PostAsync($"/api/training/day/{Monday:yyyy-MM-dd}/done", null)).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(2, done.GetProperty("entries").GetArrayLength());
        Assert.All(done.GetProperty("planned").EnumerateArray(), p => Assert.NotEqual(JsonValueKind.Null, p.GetProperty("entryId").ValueKind));

        // A free entry: 30 min of jogging at 80 kg = 7 × 80 × 0.5 = 280 kcal.
        var jogEntry = await (await c.PostAsJsonAsync("/api/training/entries", new { date = Monday, exerciseId = jog, minutes = 30 })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(280, jogEntry.GetProperty("kcal").GetDouble());
        var updated = await (await c.PutAsJsonAsync($"/api/training/entries/{jogEntry.GetProperty("id").GetString()}", new { minutes = 45 })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(420, updated.GetProperty("kcal").GetDouble());
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/training/entries", new { date = Monday, exerciseId = jog })).StatusCode);

        var days = await c.GetFromJsonAsync<JsonElement>($"/api/training/days?from={Monday:yyyy-MM-dd}&to={Monday.AddDays(6):yyyy-MM-dd}");
        Assert.Equal(1, days.GetArrayLength());

        // Another member sees none of it.
        var other = await SignedInAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync($"/api/training/plans/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.DeleteAsync($"/api/training/entries/{jogEntry.GetProperty("id").GetString()}")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await other.PostAsJsonAsync("/api/training/entries", new { date = Monday, exerciseId = squat, planItemId = itemId })).StatusCode);

        // Deleting the plan keeps the journal, unfollows it.
        Assert.Equal(HttpStatusCode.NoContent, (await c.DeleteAsync($"/api/training/plans/{id}")).StatusCode);
        var after = await c.GetFromJsonAsync<JsonElement>($"/api/training/day/{Monday:yyyy-MM-dd}");
        Assert.Equal(3, after.GetProperty("entries").GetArrayLength());
        Assert.Equal(0, after.GetProperty("planned").GetArrayLength());
    }

    [Fact]
    public async Task The_streak_counts_a_day_with_a_meal_or_with_training()
    {
        var c = await SignedInAsync();
        var walk = await ExerciseIdAsync("Marche (5 km/h)");
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        string D(DateOnly x) => x.ToString("yyyy-MM-dd");
        async Task<int> StreakAsync() => (await c.GetFromJsonAsync<JsonElement>($"/api/dashboard?date={D(today)}")).GetProperty("streak").GetInt32();
        Assert.Equal(0, await StreakAsync());

        // Two days ago: training only. Yesterday: a meal only. Today: training only. One streak of 3.
        (await c.PostAsJsonAsync("/api/training/entries", new { date = D(today.AddDays(-2)), exerciseId = walk, minutes = 20 })).EnsureSuccessStatusCode();
        Assert.Equal(1, await StreakAsync()); // the training day counts; yesterday is the week's forgiven day
        var food = (await c.GetFromJsonAsync<JsonElement>("/api/foods?q=riz"))[0];
        (await c.PostAsJsonAsync("/api/journal", new { date = D(today.AddDays(-1)), meal = "Lunch", foodId = food.GetProperty("id").GetInt32(), quantity = 100 })).EnsureSuccessStatusCode();
        Assert.Equal(2, await StreakAsync());
        (await c.PostAsJsonAsync("/api/training/entries", new { date = D(today), exerciseId = walk, minutes = 30 })).EnsureSuccessStatusCode();
        Assert.Equal(3, await StreakAsync());
    }

    [Fact]
    public async Task Programs_are_written_by_the_team_and_started_by_members()
    {
        var admin = await SignedInAsync("admin@test.local", profile: false);
        var member = await SignedInAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync("/api/admin/training/programs")).StatusCode);

        var created = await admin.PostAsJsonAsync("/api/admin/training/programs", new { name = "Départ test", goal = "Start", level = "Beginner", place = "Home" });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetString();
        // Not publishable empty.
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/admin/training/programs/{id}", new { summary = "3 séances", isPublished = true })).StatusCode);
        (await admin.PostAsJsonAsync($"/api/admin/training/programs/{id}/items", new { dayIndex = 0, exerciseId = await ExerciseIdAsync("Pompes"), sets = 3, amount = 8 })).EnsureSuccessStatusCode();
        (await admin.PostAsJsonAsync($"/api/admin/training/programs/{id}/items", new { dayIndex = 3, exerciseId = await ExerciseIdAsync("Marche (5 km/h)"), sets = 1, amount = 30 })).EnsureSuccessStatusCode();
        (await admin.PutAsJsonAsync($"/api/admin/training/programs/{id}", new { summary = "2 séances", authorName = "Coach Test", isPublished = true })).EnsureSuccessStatusCode();

        // Members browse it; Premium by default, so it is locked for a free member.
        var card = (await member.GetFromJsonAsync<JsonElement>("/api/training/programs")).EnumerateArray().Single(p => p.GetProperty("id").GetString() == id);
        Assert.True(card.GetProperty("locked").GetBoolean());
        Assert.Equal(2, card.GetProperty("sessionsPerWeek").GetInt32());
        Assert.Equal("Coach Test", card.GetProperty("authorName").GetString());
        var detail = await member.GetFromJsonAsync<JsonElement>($"/api/training/programs/{id}");
        Assert.Equal(1, detail.GetProperty("plan").GetProperty("days")[3].GetProperty("items").GetArrayLength());
        Assert.Equal(HttpStatusCode.Forbidden, (await member.PostAsync($"/api/training/programs/{id}/start", null)).StatusCode);

        // Marked free (the starter program): anyone can start it.
        (await admin.PutAsJsonAsync($"/api/admin/training/programs/{id}", new { isFree = true })).EnsureSuccessStatusCode();
        var started = await (await member.PostAsync($"/api/training/programs/{id}/start", null)).Content.ReadFromJsonAsync<JsonElement>();
        var planId = started.GetProperty("planId").GetString();
        var plan = await member.GetFromJsonAsync<JsonElement>($"/api/training/plans/{planId}");
        Assert.True(plan.GetProperty("followed").GetBoolean());
        Assert.Equal(1, plan.GetProperty("days")[0].GetProperty("items").GetArrayLength());
        // A copy: editing it does not touch the program.
        var item = plan.GetProperty("days")[0].GetProperty("items")[0].GetProperty("id").GetString();
        (await member.DeleteAsync($"/api/training/plans/{planId}/items/{item}")).EnsureSuccessStatusCode();
        Assert.Equal(1, (await admin.GetFromJsonAsync<JsonElement>($"/api/admin/training/programs/{id}")).GetProperty("plan").GetProperty("days")[0].GetProperty("items").GetArrayLength());
        // A member cannot edit the program's rows through their own routes.
        var progItem = detail.GetProperty("plan").GetProperty("days")[3].GetProperty("items")[0].GetProperty("id").GetString();
        Assert.Equal(HttpStatusCode.NotFound, (await member.DeleteAsync($"/api/training/plans/{id}/items/{progItem}")).StatusCode);

        // Unpublished = hidden.
        (await admin.PutAsJsonAsync($"/api/admin/training/programs/{id}", new { isPublished = false })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await member.GetAsync($"/api/training/programs/{id}")).StatusCode);
    }

    [Fact]
    public async Task Admin_edits_the_exercise_library()
    {
        var admin = await SignedInAsync("admin@test.local", profile: false);
        var edit = new { name = "Fente bulgare", kind = "Strength", muscle = "Legs", equipment = "Dumbbells", level = "Intermediate", measure = "Reps", met = 5.0, instructions = "Pied arrière sur un banc.", imageUrl = (string?)null, isActive = true };
        var res = await admin.PostAsJsonAsync("/api/admin/training/exercises", edit);
        res.EnsureSuccessStatusCode();
        var id = (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("exercise").GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/training/exercises", edit)).StatusCode); // same name
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/admin/training/exercises/{id}", edit with { met = 40.0 })).StatusCode);
        // A photo uploaded here, or one of the site's; never an address elsewhere.
        foreach (var bad in new[] { "https://ailleurs.example/photo.jpg", "//ailleurs.example/photo.jpg", "/api/admin/members" })
            Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync($"/api/admin/training/exercises/{id}", edit with { imageUrl = bad })).StatusCode);
        foreach (var good in new[] { "/training/move-2.webp", $"/api/images/{Guid.NewGuid():N}" })
            Assert.Equal(good, (await (await admin.PutAsJsonAsync($"/api/admin/training/exercises/{id}", edit with { imageUrl = good })).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("exercise").GetProperty("imageUrl").GetString());

        var member = await SignedInAsync(profile: false);
        Assert.Equal(HttpStatusCode.OK, (await member.GetAsync($"/api/training/exercises/{id}")).StatusCode);
        (await admin.PutAsJsonAsync($"/api/admin/training/exercises/{id}", edit with { isActive = false })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, (await member.GetAsync($"/api/training/exercises/{id}")).StatusCode);

        // The seeder never overwrites an exercise the team edited, and adds nothing twice.
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(0, await TrainingSeeder.SeedAsync(db));
    }
    [Fact]
    public async Task Health_check_needs_consent_and_every_answer_and_flags_caution()
    {
        var c = await SignedInAsync();
        var hc = await c.GetFromJsonAsync<JsonElement>("/api/health-check");
        var codes = hc.GetProperty("questions").EnumerateArray().Select(q => q.GetProperty("code").GetString()!).ToList();
        Assert.True(codes.Count >= 10);
        Assert.Equal(JsonValueKind.Null, hc.GetProperty("checkedAt").ValueKind);
        var all = codes.ToDictionary(k => k, _ => false);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/health-check", new { answers = all, consent = false })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/health-check", new { answers = all.Take(3).ToDictionary(), consent = true })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/health-check", new { answers = new Dictionary<string, bool>(all) { ["nope"] = true }, consent = true })).StatusCode);
        var saved = await (await c.PutAsJsonAsync("/api/health-check", new { answers = new Dictionary<string, bool>(all) { ["heart"] = true }, consent = true })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(saved.GetProperty("exerciseCaution").GetBoolean());
        Assert.False(saved.GetProperty("nutritionCaution").GetBoolean());
        Assert.NotEqual(JsonValueKind.Null, saved.GetProperty("checkedAt").ValueKind);
        // In the data export (access right), then erased when consent is withdrawn.
        var export = await c.GetFromJsonAsync<JsonElement>("/api/account/export");
        Assert.True(export.GetProperty("profile").GetProperty("healthCheck").GetProperty("heart").GetBoolean());
        Assert.Equal(HttpStatusCode.NoContent, (await c.DeleteAsync("/api/health-check")).StatusCode);
        Assert.Equal(JsonValueKind.Null, (await c.GetFromJsonAsync<JsonElement>("/api/health-check")).GetProperty("answers").ValueKind);

        // The legal notice: dated once.
        var first = (await (await c.PostAsync("/api/account/disclaimer", null)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("disclaimerAcceptedAt").GetDateTimeOffset();
        var again = (await (await c.PostAsync("/api/account/disclaimer", null)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("disclaimerAcceptedAt").GetDateTimeOffset();
        Assert.True(Math.Abs((first - again).TotalMilliseconds) < 1);
    }
    [Fact]
    public async Task Planned_rows_keep_their_exercise_and_the_account_deletes_with_its_training_data()
    {
        var admin = await SignedInAsync("admin@test.local", profile: false);
        var c = await SignedInAsync();
        // An exercise used in a plan, then retired from the library.
        var ex = new { name = $"Exercice retiré {Guid.NewGuid():N}", kind = "Strength", muscle = "Legs", equipment = "None", level = "Beginner", measure = "Reps", met = 4.0, instructions = (string?)null, imageUrl = (string?)null, isActive = true };
        var exId = (await (await admin.PostAsJsonAsync("/api/admin/training/exercises", ex)).Content.ReadFromJsonAsync<JsonElement>()).GetProperty("exercise").GetProperty("id").GetInt32();
        var plan = await (await c.PostAsJsonAsync("/api/training/plans", new { name = "P" })).Content.ReadFromJsonAsync<JsonElement>();
        var id = plan.GetProperty("id").GetString();
        var withItem = await (await c.PostAsJsonAsync($"/api/training/plans/{id}/items", new { dayIndex = 0, exerciseId = exId })).Content.ReadFromJsonAsync<JsonElement>();
        var itemId = withItem.GetProperty("days")[0].GetProperty("items")[0].GetProperty("id").GetString();
        (await admin.PutAsJsonAsync($"/api/admin/training/exercises/{exId}", ex with { isActive = false })).EnsureSuccessStatusCode();

        // Checking the row off logs the row's own exercise, whatever exercise id is sent, even once retired.
        var other = await ExerciseIdAsync("Pompes");
        var entry = await (await c.PostAsJsonAsync("/api/training/entries", new { date = Monday, exerciseId = other, planItemId = itemId })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(exId, entry.GetProperty("exercise").GetProperty("id").GetInt32());
        // But a retired exercise can no longer be added freely or to a plan.
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/training/entries", new { date = Monday, exerciseId = exId, minutes = 10 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync($"/api/training/plans/{id}/items", new { dayIndex = 1, exerciseId = exId })).StatusCode);
        // The plan and the day still load.
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync($"/api/training/plans/{id}")).StatusCode);
        Assert.Equal(1, (await c.GetFromJsonAsync<JsonElement>($"/api/training/day/{Monday:yyyy-MM-dd}")).GetProperty("entries").GetArrayLength());

        // Deleting the account removes plans, journal and health answers with it.
        var del = new HttpRequestMessage(HttpMethod.Delete, "/api/account") { Content = JsonContent.Create(new { password = "Password123" }) };
        Assert.Equal(HttpStatusCode.NoContent, (await c.SendAsync(del)).StatusCode);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.WorkoutPlans.AnyAsync(w => w.Id == Guid.Parse(id!)));
        Assert.False(await db.WorkoutLog.AnyAsync(e => e.ExerciseId == exId));
    }
}
