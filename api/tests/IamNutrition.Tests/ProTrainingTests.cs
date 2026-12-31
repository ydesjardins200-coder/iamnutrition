using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Endpoints;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Pro portal, training side (B-41): scope of an invitation, two separate consents, the plan sent and followed, the sessions shared.</summary>
public sealed class ProTrainingTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly DateOnly Today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(-5));
    private static string Iso(DateOnly d) => d.ToString("yyyy-MM-dd");
    private static async Task<JsonElement> Json(HttpResponseMessage r) { r.EnsureSuccessStatusCode(); return await r.Content.ReadFromJsonAsync<JsonElement>(); }
    private static HttpStatusCode Status(HttpResponseMessage r) => r.StatusCode;

    private async Task<T> Db<T>(Func<AppDbContext, Task<T>> f)
    {
        using var scope = factory.Services.CreateScope();
        return await f(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private async Task<(HttpClient C, string Email)> UserAsync(bool premium = false, bool pro = false)
    {
        var email = $"pt{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true)
                .SetProperty(u => u.ProDisplayName, pro ? "Marie Roy" : null).SetProperty(u => u.OfferedPremiumUntil, premium ? DateTimeOffset.UtcNow.AddDays(30) : null));
            var users = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
            if (pro) await users.AddToRoleAsync((await users.FindByEmailAsync(email))!, IamNutrition.Api.Auth.Roles.Pro);
        }
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        if (!pro) (await c.PutAsJsonAsync("/api/profile", new { firstName = "Sophie", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 70, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        return (c, email);
    }

    private static async Task<string> FileAsync(HttpClient pro) =>
        "/api/pro/clients/" + (await Json(await pro.PostAsJsonAsync("/api/pro/clients", new { firstName = "Sophie", lastName = "M", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 70, activityLevel = "Active", goal = "Maintain" }))).GetProperty("id").GetString();

    private static async Task<string> InviteAsync(HttpClient pro, string file, bool nutrition, bool training)
    {
        var inv = await Json(await pro.PostAsJsonAsync($"{file}/invitation", new { nutrition, training }));
        return Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(new Uri(inv.GetProperty("link").GetString()!).Query)["code"].ToString();
    }

    private static async Task LinkAsync(HttpClient pro, string file, HttpClient client, bool nutrition, bool training, bool journal, bool sessions) =>
        Assert.Equal(HttpStatusCode.NoContent, Status(await client.PostAsJsonAsync($"/api/invitations/{await InviteAsync(pro, file, nutrition, training)}/accept", new { shareJournal = journal, shareSessions = sessions })));

    private Task<int> ExerciseAsync(string name) => Db(db => db.Exercises.Where(e => e.Name == name).Select(e => e.Id).FirstAsync());

    /// <summary>A plan with one exercise on today's weekday: 3 × 10 at 20 kg.</summary>
    private async Task<Guid> PlanAsync(HttpClient pro, string file)
    {
        var id = (await Json(await pro.PostAsJsonAsync($"{file}/training-plans", new { name = "Reprise" }))).GetProperty("plan").GetProperty("id").GetGuid();
        await Json(await pro.PostAsJsonAsync($"{file}/training-plans/{id}/items", new { dayIndex = TrainingEndpoints.DayIndexOf(Today), exerciseId = await ExerciseAsync("Squat gobelet"), sets = 3, amount = 10, weightKg = 20, note = "Talons au sol." }));
        return id;
    }

    [Fact]
    public async Task An_invitation_says_what_the_client_is_followed_for()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (client, _) = await UserAsync();
        var file = await FileAsync(pro);
        Assert.Equal(HttpStatusCode.BadRequest, Status(await pro.PostAsJsonAsync($"{file}/invitation", new { nutrition = false, training = false })));
        var code = await InviteAsync(pro, file, nutrition: false, training: true);
        var info = await client.GetFromJsonAsync<JsonElement>($"/api/invitations/{code}");
        Assert.False(info.GetProperty("nutrition").GetBoolean());
        Assert.True(info.GetProperty("training").GetBoolean());
        Assert.True((await pro.GetFromJsonAsync<JsonElement>($"{file}/link")).GetProperty("training").GetBoolean());

        // Asked for training only: a journal consent sent anyway is not kept.
        (await client.PostAsJsonAsync($"/api/invitations/{code}/accept", new { shareJournal = true, shareSessions = true })).EnsureSuccessStatusCode();
        var link = await pro.GetFromJsonAsync<JsonElement>($"{file}/link");
        Assert.Equal("linked", link.GetProperty("status").GetString());
        Assert.False(link.GetProperty("sharesJournal").GetBoolean());
        Assert.True(link.GetProperty("sharesSessions").GetBoolean());
        Assert.Equal(HttpStatusCode.Forbidden, Status(await pro.GetAsync($"{file}/app")));
    }

    [Fact]
    public async Task Accepting_without_sharing_opens_nothing_and_each_consent_is_changed_on_its_own()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (client, _) = await UserAsync();
        var file = await FileAsync(pro);
        await LinkAsync(pro, file, client, nutrition: true, training: true, journal: false, sessions: false);
        Assert.Equal(HttpStatusCode.Forbidden, Status(await pro.GetAsync($"{file}/app")));
        Assert.Equal(HttpStatusCode.Forbidden, Status(await pro.GetAsync($"{file}/training")));

        // A day noted while the journal is not shared does not even show in the pro's list.
        var food = (await client.GetFromJsonAsync<JsonElement>("/api/foods?q=poulet&group=Protein&take=1"))[0];
        (await client.PostAsJsonAsync("/api/journal", new { date = Iso(Today), meal = "Lunch", foodId = food.GetProperty("id").GetInt32(), quantity = 1 })).EnsureSuccessStatusCode();
        var row = (await pro.GetFromJsonAsync<JsonElement>("/api/pro/clients"))[0];
        Assert.Equal(JsonValueKind.Null, row.GetProperty("lastLoggedOn").ValueKind);
        Assert.True(row.GetProperty("linked").GetBoolean());
        Assert.False(row.GetProperty("sharesJournal").GetBoolean());

        var id = (await client.GetFromJsonAsync<JsonElement>("/api/account/pros"))[0].GetProperty("linkId").GetString();
        (await client.PutAsJsonAsync($"/api/account/pros/{id}", new { journal = false, sessions = true })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK, Status(await pro.GetAsync($"{file}/training")));
        Assert.Equal(HttpStatusCode.Forbidden, Status(await pro.GetAsync($"{file}/app")));
        (await client.PutAsJsonAsync($"/api/account/pros/{id}", new { journal = true, sessions = false })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, Status(await pro.GetAsync($"{file}/training")));
        Assert.Equal(HttpStatusCode.OK, Status(await pro.GetAsync($"{file}/app")));

        // Someone else cannot change it.
        Assert.Equal(HttpStatusCode.NotFound, Status(await (await UserAsync()).C.PutAsJsonAsync($"/api/account/pros/{id}", new { journal = true, sessions = true })));
        Assert.Equal(HttpStatusCode.NotFound, Status(await pro.PutAsJsonAsync($"/api/account/pros/{id}", new { journal = true, sessions = true })));
    }

    [Fact]
    public async Task A_pro_who_adds_training_later_sees_no_session_until_the_client_agrees()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (client, _) = await UserAsync();
        var file = await FileAsync(pro);
        await LinkAsync(pro, file, client, nutrition: true, training: false, journal: true, sessions: true);
        Assert.Equal(HttpStatusCode.BadRequest, Status(await pro.PutAsJsonAsync($"{file}/link", new { nutrition = false, training = false })));
        (await pro.PutAsJsonAsync($"{file}/link", new { nutrition = true, training = true })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, Status(await pro.GetAsync($"{file}/training")));

        // Dropping nutrition closes the journal, and coming back does not open it again.
        (await pro.PutAsJsonAsync($"{file}/link", new { nutrition = false, training = true })).EnsureSuccessStatusCode();
        (await pro.PutAsJsonAsync($"{file}/link", new { nutrition = true, training = true })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden, Status(await pro.GetAsync($"{file}/app")));
    }

    [Fact]
    public async Task The_client_sees_a_plan_once_sent_and_follows_it_live()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (client, _) = await UserAsync(premium: true);
        var file = await FileAsync(pro);
        await LinkAsync(pro, file, client, nutrition: false, training: true, journal: false, sessions: true);
        var empty = (await Json(await pro.PostAsJsonAsync($"{file}/training-plans", new { }))).GetProperty("plan").GetProperty("id").GetGuid();
        Assert.Equal(HttpStatusCode.BadRequest, Status(await pro.PostAsync($"{file}/training-plans/{empty}/send", null)));
        var plan = await PlanAsync(pro, file);

        // Still being written: the client sees nothing.
        Assert.Empty((await client.GetFromJsonAsync<JsonElement>("/api/shared/training")).EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, Status(await client.PostAsync($"/api/shared/training/{plan}/follow", null)));

        await Json(await pro.PostAsync($"{file}/training-plans/{plan}/send", null));
        var shared = Assert.Single((await client.GetFromJsonAsync<JsonElement>("/api/shared/training")).EnumerateArray());
        Assert.Equal("Marie Roy", shared.GetProperty("proName").GetString());
        Assert.False(shared.GetProperty("locked").GetBoolean());
        (await client.PostAsync($"/api/shared/training/{plan}/follow", null)).EnsureSuccessStatusCode();

        var day = await client.GetFromJsonAsync<JsonElement>($"/api/training/day/{Iso(Today)}");
        Assert.Equal("Marie Roy", day.GetProperty("proName").GetString());
        var item = day.GetProperty("planned")[0].GetProperty("item");
        Assert.Equal(20, item.GetProperty("weightKg").GetDouble());

        // The pro changes the load: the client has it at once.
        (await pro.PutAsJsonAsync($"{file}/training-plans/{plan}/items/{item.GetProperty("id").GetString()}", new { weightKg = 15 })).EnsureSuccessStatusCode();
        Assert.Equal(15, (await client.GetFromJsonAsync<JsonElement>($"/api/training/session/{Iso(Today)}")).GetProperty("items")[0].GetProperty("item").GetProperty("weightKg").GetDouble());

        // The plan is the pro's: the client cannot change it, and noting it by hand takes the load prescribed.
        Assert.Equal(HttpStatusCode.NotFound, Status(await client.DeleteAsync($"/api/training/plans/{plan}")));
        Assert.Equal(HttpStatusCode.NotFound, Status(await client.PutAsJsonAsync($"/api/training/plans/{plan}/items/{item.GetProperty("id").GetString()}", new { sets = 1 })));
        var done = await Json(await client.PostAsync($"/api/training/day/{Iso(Today)}/done", null));
        Assert.Equal(15, done.GetProperty("entries")[0].GetProperty("weightKg").GetDouble());

        // The pro sees it: this week, one day done, one planned.
        var seen = await pro.GetFromJsonAsync<JsonElement>($"{file}/training?date={Iso(Today)}");
        var week = seen.GetProperty("weeks").EnumerateArray().Last();
        Assert.Equal((1, 1), (week.GetProperty("done").GetInt32(), week.GetProperty("planned").GetInt32()));
        Assert.Equal(JsonValueKind.Null, seen.GetProperty("weeks")[0].GetProperty("planned").ValueKind);
        Assert.Equal("Squat gobelet", seen.GetProperty("exercises")[0].GetProperty("name").GetString());

        // The link ends: the plan is gone, what was noted stays the client's, and a plan of their own is followed right away.
        var id = (await client.GetFromJsonAsync<JsonElement>("/api/account/pros"))[0].GetProperty("linkId").GetString();
        (await client.DeleteAsync($"/api/account/pros/{id}")).EnsureSuccessStatusCode();
        day = await client.GetFromJsonAsync<JsonElement>($"/api/training/day/{Iso(Today)}");
        Assert.Empty(day.GetProperty("planned").EnumerateArray());
        Assert.Single(day.GetProperty("entries").EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, Status(await pro.GetAsync($"{file}/training")));
        Assert.True((await Json(await client.PostAsJsonAsync("/api/training/plans", new { name = "À moi" }))).GetProperty("followed").GetBoolean());
    }

    [Fact]
    public async Task Without_premium_the_client_sees_that_a_plan_is_ready_but_does_not_follow_it()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (client, email) = await UserAsync();
        var file = await FileAsync(pro);
        await LinkAsync(pro, file, client, nutrition: false, training: true, journal: false, sessions: false);
        var plan = await PlanAsync(pro, file);
        (await pro.PostAsync($"{file}/training-plans/{plan}/send", null)).EnsureSuccessStatusCode();
        var shared = Assert.Single((await client.GetFromJsonAsync<JsonElement>("/api/shared/training")).EnumerateArray());
        Assert.True(shared.GetProperty("locked").GetBoolean());
        Assert.Equal(1, shared.GetProperty("exercises").GetInt32());
        Assert.Equal(HttpStatusCode.Forbidden, Status(await client.GetAsync($"/api/shared/training/{plan}")));
        Assert.Equal(HttpStatusCode.Forbidden, Status(await client.PostAsync($"/api/shared/training/{plan}/follow", null)));

        // Followed with Premium, then Premium ends: the pro's plan steps back, and its rows cannot be noted.
        async Task Premium(DateTimeOffset? until) => await Db(db => db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.OfferedPremiumUntil, until)));
        await Premium(DateTimeOffset.UtcNow.AddDays(1));
        (await client.PostAsync($"/api/shared/training/{plan}/follow", null)).EnsureSuccessStatusCode();
        var row = (await client.GetFromJsonAsync<JsonElement>($"/api/training/day/{Iso(Today)}")).GetProperty("planned")[0].GetProperty("item").GetProperty("id").GetGuid();
        await Premium(null);
        Assert.Empty((await client.GetFromJsonAsync<JsonElement>($"/api/training/day/{Iso(Today)}")).GetProperty("planned").EnumerateArray());
        Assert.Equal(HttpStatusCode.BadRequest, Status(await client.PostAsJsonAsync("/api/training/entries", new { date = Iso(Today), exerciseId = 1, planItemId = row })));
        Assert.Equal(HttpStatusCode.BadRequest, Status(await client.PostAsync($"/api/training/day/{Iso(Today)}/done", null)));
    }

    [Fact]
    public async Task A_pro_only_reaches_their_own_files_and_a_member_only_what_was_sent_to_them()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (other, _) = await UserAsync(pro: true);
        var (client, _) = await UserAsync(premium: true);
        var file = await FileAsync(pro);
        var plan = await PlanAsync(pro, file);
        (await pro.PostAsync($"{file}/training-plans/{plan}/send", null)).EnsureSuccessStatusCode();
        foreach (var r in new[] { $"{file}/training-plans", $"{file}/training-plans/{plan}", $"{file}/training" }) Assert.Equal(HttpStatusCode.NotFound, Status(await other.GetAsync(r)));
        Assert.Equal(HttpStatusCode.NotFound, Status(await other.PostAsJsonAsync($"{file}/training-plans/{plan}/items", new { dayIndex = 0, exerciseId = 1 })));
        Assert.Equal(HttpStatusCode.NotFound, Status(await other.DeleteAsync($"{file}/training-plans/{plan}")));
        Assert.Equal(HttpStatusCode.Forbidden, Status(await client.GetAsync($"{file}/training-plans")));

        // Not linked, then linked for nutrition only: no training plan either way.
        Assert.Equal(HttpStatusCode.NotFound, Status(await client.GetAsync($"/api/shared/training/{plan}")));
        await LinkAsync(pro, file, client, nutrition: true, training: false, journal: true, sessions: false);
        Assert.Empty((await client.GetFromJsonAsync<JsonElement>("/api/shared/training")).EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, Status(await client.PostAsync($"/api/shared/training/{plan}/follow", null)));
    }

    [Fact]
    public async Task A_plan_starts_from_a_program_and_deleting_it_keeps_what_the_client_noted()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (client, email) = await UserAsync(premium: true);
        var file = await FileAsync(pro);
        await LinkAsync(pro, file, client, nutrition: false, training: true, journal: false, sessions: true);
        var squat = await ExerciseAsync("Squat gobelet");
        var programId = Guid.NewGuid();
        await Db(db =>
        {
            db.WorkoutTemplates.Add(new WorkoutTemplate { Id = programId, IsPublished = true, Summary = "Trois séances",
                Plan = new WorkoutPlan { Id = programId, Name = "Programme d'essai", Items = [new() { DayIndex = 2, ExerciseId = squat, Sets = 4, Amount = 8 }] } });
            return db.SaveChangesAsync();
        });
        var program = (await pro.GetFromJsonAsync<JsonElement>("/api/training/programs")).EnumerateArray().Single(x => x.GetProperty("id").GetGuid() == programId);
        var copy = await Json(await pro.PostAsJsonAsync($"{file}/training-plans", new { fromProgramId = program.GetProperty("id").GetString() }));
        Assert.Equal(program.GetProperty("name").GetString(), copy.GetProperty("plan").GetProperty("name").GetString());
        Assert.Contains(copy.GetProperty("plan").GetProperty("days").EnumerateArray(), d => d.GetProperty("items").GetArrayLength() > 0);
        Assert.Equal(HttpStatusCode.BadRequest, Status(await pro.PostAsJsonAsync($"{file}/training-plans", new { fromProgramId = Guid.NewGuid() })));

        var plan = await PlanAsync(pro, file);
        (await pro.PostAsync($"{file}/training-plans/{plan}/send", null)).EnsureSuccessStatusCode();
        (await client.PostAsync($"/api/shared/training/{plan}/follow", null)).EnsureSuccessStatusCode();
        (await client.PostAsync($"/api/training/day/{Iso(Today)}/done", null)).EnsureSuccessStatusCode();
        (await pro.DeleteAsync($"{file}/training-plans/{plan}")).EnsureSuccessStatusCode();
        var day = await client.GetFromJsonAsync<JsonElement>($"/api/training/day/{Iso(Today)}");
        Assert.Equal(JsonValueKind.Null, Assert.Single(day.GetProperty("entries").EnumerateArray()).GetProperty("planItemId").ValueKind);
        Assert.Null(await Db(db => db.Profiles.Where(p => db.Users.Any(u => u.Id == p.UserId && u.Email == email)).Select(p => p.FollowedWorkoutPlanId).FirstAsync()));
    }

    // ---------- "Mes plans": written once, shared with several clients ----------

    /// <summary>A plan with both sides filled: one food, one exercise.</summary>
    private async Task<JsonElement> LibraryAsync(HttpClient pro, bool nutrition = true, bool training = true)
    {
        var p = await Json(await pro.PostAsJsonAsync("/api/pro/plans", new { name = "Remise en forme", nutrition, training }));
        if (nutrition)
        {
            var food = (await pro.GetFromJsonAsync<JsonElement>("/api/foods?q=poulet&group=Protein&take=1"))[0];
            (await pro.PutAsJsonAsync($"/api/pro/plan-content/meals/{p.GetProperty("mealPlanId").GetString()}/slots", new { dayIndex = 0, meal = "Dinner", isSnack = false, slot = 0, foodId = food.GetProperty("id").GetInt32(), quantity = 100 })).EnsureSuccessStatusCode();
        }
        if (training)
            await Json(await pro.PostAsJsonAsync($"/api/pro/plan-content/training/{p.GetProperty("workoutPlanId").GetString()}/items", new { dayIndex = 0, exerciseId = await ExerciseAsync("Squat gobelet"), weightKg = 20 }));
        return await pro.GetFromJsonAsync<JsonElement>($"/api/pro/plans/{p.GetProperty("id").GetString()}");
    }

    private static string IdOf(string file) => file.Split('/')[^1];

    [Fact]
    public async Task A_plan_is_shared_with_several_clients_who_each_get_the_side_they_are_followed_for()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (sophie, _) = await UserAsync(premium: true);
        var (karim, _) = await UserAsync(premium: true);
        string both = await FileAsync(pro), trainingOnly = await FileAsync(pro), notYet = await FileAsync(pro);
        await LinkAsync(pro, both, sophie, nutrition: true, training: true, journal: false, sessions: false);
        await LinkAsync(pro, trainingOnly, karim, nutrition: false, training: true, journal: false, sessions: false);
        var plan = await LibraryAsync(pro);
        var url = $"/api/pro/plans/{plan.GetProperty("id").GetString()}";
        (await pro.PutAsJsonAsync(url, new { notes = "On commence doucement." })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, Status(await pro.PostAsJsonAsync($"{url}/share", new { clientIds = Array.Empty<Guid>() })));

        var shared = await Json(await pro.PostAsJsonAsync($"{url}/share", new { clientIds = new[] { IdOf(both), IdOf(trainingOnly), IdOf(notYet) } }));
        Assert.Equal(3, shared.GetProperty("count").GetInt32());
        Assert.Equal(3, shared.GetProperty("plan").GetProperty("sharedWith").GetArrayLength());

        var week = Assert.Single((await sophie.GetFromJsonAsync<JsonElement>("/api/shared/training")).EnumerateArray());
        Assert.Equal(("Remise en forme", "On commence doucement."), (week.GetProperty("name").GetString(), week.GetProperty("notes").GetString()));
        Assert.Single((await sophie.GetFromJsonAsync<JsonElement>("/api/shared/plans")).EnumerateArray());
        Assert.Single((await karim.GetFromJsonAsync<JsonElement>("/api/shared/training")).EnumerateArray());
        Assert.Empty((await pro.GetFromJsonAsync<JsonElement>($"{trainingOnly}/meal-plans")).EnumerateArray());

        // Sharing again gives nothing twice.
        Assert.Equal(0, (await Json(await pro.PostAsJsonAsync($"{url}/share", new { clientIds = new[] { IdOf(both), IdOf(trainingOnly) } }))).GetProperty("count").GetInt32());
        // Karim is followed for nutrition too from now on: he gets the side that was missing.
        (await pro.PutAsJsonAsync($"{trainingOnly}/link", new { nutrition = true, training = true })).EnsureSuccessStatusCode();
        Assert.Equal(1, (await Json(await pro.PostAsJsonAsync($"{url}/share", new { clientIds = new[] { IdOf(trainingOnly) } }))).GetProperty("count").GetInt32());
        Assert.Single((await karim.GetFromJsonAsync<JsonElement>("/api/shared/training")).EnumerateArray());
        Assert.Single((await karim.GetFromJsonAsync<JsonElement>("/api/shared/plans")).EnumerateArray());
    }

    [Fact]
    public async Task Each_copy_lives_its_own_life_and_outlives_the_plan()
    {
        var (pro, _) = await UserAsync(pro: true);
        string a = await FileAsync(pro), b = await FileAsync(pro);
        var plan = await LibraryAsync(pro, nutrition: false);
        var url = $"/api/pro/plans/{plan.GetProperty("id").GetString()}";
        (await pro.PostAsJsonAsync($"{url}/share", new { clientIds = new[] { IdOf(a), IdOf(b) } })).EnsureSuccessStatusCode();
        async Task<JsonElement> Week(string file) => await pro.GetFromJsonAsync<JsonElement>($"{file}/training-plans/{(await pro.GetFromJsonAsync<JsonElement>($"{file}/training-plans"))[0].GetProperty("id").GetString()}");
        static JsonElement Row(JsonElement w) => w.GetProperty("plan").GetProperty("days")[0].GetProperty("items")[0];
        var mine = await Week(a);
        await Json(await pro.PutAsJsonAsync($"{a}/training-plans/{mine.GetProperty("plan").GetProperty("id").GetString()}/items/{Row(mine).GetProperty("id").GetString()}", new { weightKg = 5 }));
        Assert.Equal(5, Row(await Week(a)).GetProperty("weightKg").GetDouble());
        Assert.Equal(20, Row(await Week(b)).GetProperty("weightKg").GetDouble());
        Assert.Equal(20, (await pro.GetFromJsonAsync<JsonElement>($"/api/pro/plan-content/training/{plan.GetProperty("workoutPlanId").GetString()}")).GetProperty("days")[0].GetProperty("items")[0].GetProperty("weightKg").GetDouble());

        (await pro.DeleteAsync(url)).EnsureSuccessStatusCode();
        Assert.Equal(20, Row(await Week(b)).GetProperty("weightKg").GetDouble());
        Assert.Equal(HttpStatusCode.NotFound, Status(await pro.GetAsync($"/api/pro/plan-content/training/{plan.GetProperty("workoutPlanId").GetString()}")));
    }

    [Fact]
    public async Task A_week_written_for_a_client_is_kept_as_a_plan_without_the_word_written_for_them_and_starts_a_draft_for_another()
    {
        var (pro, _) = await UserAsync(pro: true);
        string a = await FileAsync(pro), b = await FileAsync(pro);
        var week = await PlanAsync(pro, a);
        (await pro.PutAsJsonAsync($"{a}/training-plans/{week}", new { notes = "Attention à ton épaule." })).EnsureSuccessStatusCode();
        var kept = await Json(await pro.PostAsJsonAsync("/api/pro/plans/keep", new { clientId = IdOf(a), workoutPlanId = week }));
        Assert.Equal("Reprise", kept.GetProperty("name").GetString());
        Assert.Equal(1, kept.GetProperty("exercises").GetInt32());
        Assert.Equal(JsonValueKind.Null, kept.GetProperty("notes").ValueKind);
        Assert.DoesNotContain("épaule", (await pro.GetFromJsonAsync<JsonElement>($"/api/pro/plan-content/training/{kept.GetProperty("workoutPlanId").GetString()}")).GetRawText());

        var draft = await Json(await pro.PostAsJsonAsync($"{b}/training-plans", new { fromProPlanId = kept.GetProperty("id").GetString() }));
        Assert.Equal(JsonValueKind.Null, draft.GetProperty("sentAt").ValueKind);
        Assert.Equal("Reprise", draft.GetProperty("plan").GetProperty("name").GetString());
    }

    [Fact]
    public async Task A_pros_plans_and_clients_are_theirs_alone_even_for_the_team()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (other, _) = await UserAsync(pro: true);
        var theirs = await FileAsync(other);
        var plan = await LibraryAsync(pro);
        string id = plan.GetProperty("id").GetString()!, meals = plan.GetProperty("mealPlanId").GetString()!, week = plan.GetProperty("workoutPlanId").GetString()!;
        Assert.Empty((await other.GetFromJsonAsync<JsonElement>("/api/pro/plans")).EnumerateArray());
        foreach (var r in new[] { $"/api/pro/plans/{id}", $"/api/pro/plans/{id}/clients", $"/api/pro/plan-content/meals/{meals}", $"/api/pro/plan-content/training/{week}" })
            Assert.Equal(HttpStatusCode.NotFound, Status(await other.GetAsync(r)));
        Assert.Equal(HttpStatusCode.NotFound, Status(await other.DeleteAsync($"/api/pro/plans/{id}")));
        Assert.Equal(HttpStatusCode.NotFound, Status(await other.PostAsJsonAsync($"/api/pro/plans/{id}/share", new { clientIds = new[] { IdOf(theirs) } })));
        Assert.Equal(HttpStatusCode.NotFound, Status(await other.PostAsJsonAsync($"/api/pro/plan-content/training/{week}/copy-day", new { fromDay = 0, toDays = new[] { 1 } })));
        Assert.Equal(HttpStatusCode.BadRequest, Status(await other.PostAsJsonAsync($"{theirs}/training-plans", new { fromProPlanId = id })));
        // Another pro's client is not reached.
        Assert.Equal(0, (await Json(await pro.PostAsJsonAsync($"/api/pro/plans/{id}/share", new { clientIds = new[] { IdOf(theirs) } }))).GetProperty("count").GetInt32());
        Assert.Empty((await other.GetFromJsonAsync<JsonElement>($"{theirs}/training-plans")).EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, Status(await pro.PostAsJsonAsync("/api/pro/plans/keep", new { clientId = IdOf(theirs), workoutPlanId = Guid.NewGuid() })));

        // The editors of the team's templates and programs do not open it.
        var admin = factory.NewClient();
        (await admin.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound, Status(await admin.GetAsync($"/api/admin/plan-templates/{meals}")));
        Assert.Equal(HttpStatusCode.NotFound, Status(await admin.DeleteAsync($"/api/admin/plan-templates/{meals}")));
        Assert.Equal(HttpStatusCode.NotFound, Status(await admin.PostAsJsonAsync($"/api/admin/training/programs/{week}/items", new { dayIndex = 0, exerciseId = await ExerciseAsync("Squat gobelet") })));
    }

    // ---------- How it felt, and what the pro does about it ----------

    private static WorkoutPlan Plan(params (int Exercise, int Day, double? Kg)[] rows) => new()
    {
        SentAt = Noon(Today.AddDays(-60)),
        Items = [.. rows.Select(r => new WorkoutPlanItem { ExerciseId = r.Exercise, Exercise = new Exercise { Id = r.Exercise, Name = $"E{r.Exercise}", Measure = r.Exercise == 9 ? ExerciseMeasure.Minutes : ExerciseMeasure.Reps }, DayIndex = r.Day, WeightKg = r.Kg })],
    };
    private static DateTimeOffset Noon(DateOnly d) => new(d.ToDateTime(new TimeOnly(12, 0)), TimeSpan.Zero);
    private static WorkoutLogEntry Did(int exercise, int daysAgo, ExerciseFeeling? feeling = null, double? kg = 20, int amount = 10, string? note = null, Guid? row = null) =>
        new() { ExerciseId = exercise, Date = Today.AddDays(-daysAgo), CreatedAt = Noon(Today.AddDays(-daysAgo)), Sets = 3, Amount = amount, WeightKg = kg, Feeling = feeling, FeelingNote = note, PlanItemId = row };

    [Fact]
    public void An_exercise_deserves_a_look_when_it_was_too_hard_or_easy_twice_in_a_row()
    {
        const ExerciseFeeling H = ExerciseFeeling.Hard, E = ExerciseFeeling.Easy, R = ExerciseFeeling.Right;
        List<ProFollowUp.WatchKind> Kinds(WorkoutPlan plan, params WorkoutLogEntry[] log) => [.. ProFollowUp.Watch(plan, log).Select(w => w.Kind)];
        Assert.Equal([ProFollowUp.WatchKind.Hard], Kinds(Plan((1, 0, 20)), Did(1, 3, H), Did(1, 1, H)));
        Assert.Equal([ProFollowUp.WatchKind.Easy], Kinds(Plan((1, 0, 20)), Did(1, 3, E), Did(1, 1, E)));
        // Not said that day: the last two times it was said still count. Said otherwise since, once only, or twice in one day: no.
        Assert.Single(Kinds(Plan((1, 0, 20)), Did(1, 5, H), Did(1, 3, H), Did(1, 1)));
        Assert.Empty(Kinds(Plan((1, 0, 20)), Did(1, 5, H), Did(1, 3, H), Did(1, 1, R)));
        Assert.Empty(Kinds(Plan((1, 0, 20)), Did(1, 1, H)));
        Assert.Empty(Kinds(Plan((1, 0, 20)), Did(1, 1, H), Did(1, 1, H)));
        // No longer in the plan, before the plan was sent, or before the pro last looked: no.
        Assert.Empty(Kinds(Plan((2, 0, 20)), Did(1, 3, H), Did(1, 1, H)));
        Assert.Empty(Kinds(Plan((1, 0, 20)), Did(1, 63, H), Did(1, 61, H)));
        var seen = Plan((1, 0, 20), (1, 3, 20));
        seen.Items[1].AdjustedAt = Noon(Today.AddDays(-2));
        Assert.Empty(Kinds(seen, Did(1, 3, H), Did(1, 1, H)));

        // Too hard first, with the client's latest words, and only the rows prescribed the same way.
        var plan = Plan((1, 0, 20), (1, 2, 20), (1, 4, 30), (2, 0, null));
        var rows = ProFollowUp.Watch(plan, [Did(2, 3, E, null), Did(2, 1, E, 12), Did(1, 3, H, note: "Je bloque à la 6e."), Did(1, 1, H, 18, row: plan.Items[1].Id)]);
        Assert.Equal([ProFollowUp.WatchKind.Hard, ProFollowUp.WatchKind.Easy], rows.Select(r => r.Kind));
        Assert.Equal([0, 2], rows[0].Days);
        Assert.Equal((20, "Je bloque à la 6e."), (rows[0].WeightKg, rows[0].Said));
        Assert.Equal(12, rows[1].WeightKg); // no load prescribed: the last one used
    }

    [Fact]
    public void An_exercise_that_stalls_is_shown_but_not_a_walk_nor_one_that_grows()
    {
        List<ProFollowUp.WatchRow> Of(int exercise, params WorkoutLogEntry[] log) => ProFollowUp.Watch(Plan((exercise, 0, 20)), log);
        Assert.Equal(ProFollowUp.WatchKind.Stalled, Assert.Single(Of(1, Did(1, 20), Did(1, 13), Did(1, 7), Did(1, 1))).Kind);
        Assert.Empty(Of(1, Did(1, 20), Did(1, 13), Did(1, 7), Did(1, 1, kg: 22.5)));
        Assert.Empty(Of(1, Did(1, 20), Did(1, 13), Did(1, 7), Did(1, 1, amount: 11)));
        Assert.Empty(Of(1, Did(1, 7), Did(1, 5), Did(1, 3), Did(1, 1)));               // under two weeks
        Assert.Empty(Of(1, Did(1, 20), Did(1, 13), Did(1, 7), Did(1, 1, ExerciseFeeling.Hard))); // not the moment
        Assert.Empty(Of(9, Did(9, 20, kg: null), Did(9, 13, kg: null), Did(9, 7, kg: null), Did(9, 1, kg: null)));

        var monday = Today.AddDays(-TrainingEndpoints.DayIndexOf(Today) - 7);
        Assert.Equal(new ProFollowUp.MissedWeek(monday, 1, 3), ProFollowUp.Missed(Today, monday, 3, [monday, monday, monday.AddDays(7), monday.AddDays(-1)]));
        Assert.Equal(0, ProFollowUp.Missed(Today, monday, 1, [])!.Done);
        Assert.Null(ProFollowUp.Missed(Today, monday, 3, [monday, monday.AddDays(2)]));
        Assert.Null(ProFollowUp.Missed(Today, monday.AddDays(1), 3, [])); // sent during the week
        Assert.Null(ProFollowUp.Missed(Today, null, 3, []));
    }

    [Fact]
    public async Task The_client_says_how_it_felt_and_the_pro_adjusts_the_week()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (client, email) = await UserAsync(premium: true);
        var file = await FileAsync(pro);
        var plan = await PlanAsync(pro, file);
        await LinkAsync(pro, file, client, nutrition: true, training: true, journal: false, sessions: false);
        await Json(await pro.PostAsync($"{file}/training-plans/{plan}/send", null));
        (await client.PostAsync($"/api/shared/training/{plan}/follow", null)).EnsureSuccessStatusCode();
        async Task<JsonElement> Row() => (await pro.GetFromJsonAsync<JsonElement>($"{file}/training-plans/{plan}")).GetProperty("plan").GetProperty("days").EnumerateArray().SelectMany(d => d.GetProperty("items").EnumerateArray()).Single();
        var row = (await Row()).GetProperty("id").GetGuid();
        var squat = await ExerciseAsync("Squat gobelet");
        Task<HttpResponseMessage> Feel(HttpClient c, string? feeling, string? note = null, DateOnly? on = null) => c.PutAsJsonAsync("/api/training/feeling", new { date = Iso(on ?? Today), planItemId = row, feeling, note });
        Task<HttpResponseMessage> Adjust(HttpClient c, object change) => c.PostAsJsonAsync($"{file}/training-plans/{plan}/adjust", change);
        async Task<JsonElement> Seen() => await Json(await pro.GetAsync($"{file}/training?date={Iso(Today)}"));
        async Task<string?> InList() => (await pro.GetFromJsonAsync<JsonElement>("/api/pro/clients")).EnumerateArray().Single().GetProperty("tooHard").GetString();

        // Not shared: not asked, and refused. Shared: asked, once the exercise is noted.
        async Task<string?> Asked() => (await client.GetFromJsonAsync<JsonElement>($"/api/training/day/{Iso(Today)}")).GetProperty("feelingFor").GetString();
        await Json(await client.PostAsJsonAsync("/api/training/entries", new { date = Iso(Today), exerciseId = squat, planItemId = row }));
        Assert.Null(await Asked());
        Assert.Equal(HttpStatusCode.Conflict, Status(await Feel(client, "Hard")));
        var link = (await client.GetFromJsonAsync<JsonElement>("/api/account/pros")).EnumerateArray().Single().GetProperty("linkId").GetString();
        (await client.PutAsJsonAsync($"/api/account/pros/{link}", new { journal = false, sessions = true })).EnsureSuccessStatusCode();
        Assert.Equal("Marie Roy", await Asked());
        Assert.Equal("Marie Roy", (await client.GetFromJsonAsync<JsonElement>($"/api/training/session/{Iso(Today)}")).GetProperty("feelingFor").GetString());
        Assert.Equal(HttpStatusCode.Conflict, Status(await Feel(client, "Hard", on: Today.AddDays(-1))));
        Assert.Equal(HttpStatusCode.BadRequest, Status(await Feel(client, "Hard", new string('a', 201))));
        Assert.Equal(HttpStatusCode.Conflict, Status(await Feel((await UserAsync(premium: true)).C, "Hard")));
        Assert.Equal(HttpStatusCode.NoContent, Status(await Feel(client, "Hard", "  Je bloque à la 6e. ")));

        // Once is a bad day. A second one, two days before, and the exercise is there to look at, in the file and in the list.
        Assert.Empty((await Seen()).GetProperty("watch").EnumerateArray());
        await Db(async db =>
        {
            var e = await db.WorkoutLog.SingleAsync(x => x.PlanItemId == row);
            await db.WorkoutPlans.Where(w => w.Id == plan).ExecuteUpdateAsync(x => x.SetProperty(w => w.SentAt, DateTimeOffset.UtcNow.AddDays(-30)));
            db.WorkoutLog.Add(new WorkoutLogEntry { ProfileId = e.ProfileId, ExerciseId = squat, Date = Today.AddDays(-2), CreatedAt = DateTimeOffset.UtcNow.AddDays(-2), PlanItemId = row, Sets = 3, Amount = 10, WeightKg = 20, Feeling = ExerciseFeeling.Hard });
            return await db.SaveChangesAsync();
        });
        var data = await Seen();
        var watch = data.GetProperty("watch").EnumerateArray().Single();
        Assert.Equal(("Hard", "Je bloque à la 6e.", 20.0), (watch.GetProperty("kind").GetString(), watch.GetProperty("said").GetString(), watch.GetProperty("weightKg").GetDouble()));
        Assert.Equal("Hard", data.GetProperty("exercises").EnumerateArray().Single().GetProperty("feeling").GetString());
        Assert.Equal("Je bloque à la 6e.", data.GetProperty("days").EnumerateArray().First().GetProperty("exercises").EnumerateArray().Single().GetProperty("feelingNote").GetString());
        Assert.Equal("Squat gobelet", await InList());

        // Only their own pro, only rows of that plan, only sane values.
        var ids = new[] { row };
        Assert.Equal(HttpStatusCode.NotFound, Status(await Adjust((await UserAsync(pro: true)).C, new { exerciseId = squat, itemIds = ids, weightKg = 15 })));
        Assert.Equal(HttpStatusCode.Forbidden, Status(await Adjust(client, new { exerciseId = squat, itemIds = ids, weightKg = 15 })));
        Assert.Equal(HttpStatusCode.Conflict, Status(await Adjust(pro, new { exerciseId = squat, itemIds = new[] { row, Guid.NewGuid() }, weightKg = 15 })));
        Assert.Equal(HttpStatusCode.Conflict, Status(await Adjust(pro, new { exerciseId = squat, weightKg = 15 })));
        Assert.Equal(HttpStatusCode.BadRequest, Status(await Adjust(pro, new { exerciseId = squat, itemIds = ids, amount = 0 })));
        Assert.Equal(20, (await Row()).GetProperty("weightKg").GetDouble());
        Assert.Equal("Squat gobelet", await InList()); // a refused change does not count as a look

        // Lighter, with a word: in the client's day at once, and nothing left to look at.
        Assert.Equal(HttpStatusCode.NoContent, Status(await Adjust(pro, new { exerciseId = squat, itemIds = ids, weightKg = 17.5, note = "On baisse un peu." })));
        var item = (await client.GetFromJsonAsync<JsonElement>($"/api/training/day/{Iso(Today)}")).GetProperty("planned").EnumerateArray().Single().GetProperty("item");
        Assert.Equal((17.5, 10, "On baisse un peu."), (item.GetProperty("weightKg").GetDouble(), item.GetProperty("amount").GetInt32(), item.GetProperty("note").GetString()));
        Assert.Empty((await Seen()).GetProperty("watch").EnumerateArray());
        Assert.Null(await InList());

        // Another exercise, counted in seconds: its own dose, no load, no advice left from the first one. What was done stays as it was.
        var plank = await ExerciseAsync("Planche");
        Assert.Equal(HttpStatusCode.BadRequest, Status(await Adjust(pro, new { exerciseId = squat, itemIds = ids, replaceWithId = squat })));
        Assert.Equal(HttpStatusCode.NoContent, Status(await Adjust(pro, new { exerciseId = squat, itemIds = ids, replaceWithId = plank })));
        item = await Row();
        Assert.Equal((plank, 3, 30), (item.GetProperty("exercise").GetProperty("id").GetInt32(), item.GetProperty("sets").GetInt32(), item.GetProperty("amount").GetInt32()));
        Assert.Equal((JsonValueKind.Null, JsonValueKind.Null), (item.GetProperty("weightKg").ValueKind, item.GetProperty("note").ValueKind));
        Assert.Equal(HttpStatusCode.Conflict, Status(await Adjust(pro, new { exerciseId = squat }))); // no longer in the plan
        Assert.Equal(2, await Db(db => db.WorkoutLog.CountAsync(e => e.ExerciseId == squat && e.PlanItemId == row)));

        // Taken back by the client, and found in their own data.
        Assert.Contains("Je bloque", await client.GetStringAsync("/api/account/export"));
        Assert.Equal(HttpStatusCode.NoContent, Status(await Feel(client, null, "reste?")));
        Assert.Equal(0, await Db(db => db.WorkoutLog.CountAsync(e => e.Date == Today && e.PlanItemId == row && (e.Feeling != null || e.FeelingNote != null))));
    }

    [Fact]
    public async Task Seen_without_a_change_leaves_the_week_alone()
    {
        var (pro, _) = await UserAsync(pro: true);
        var file = await FileAsync(pro);
        var plan = await PlanAsync(pro, file);
        var squat = await ExerciseAsync("Squat gobelet");
        var before = await Db(db => db.WorkoutPlans.Where(w => w.Id == plan).Select(w => w.UpdatedAt).SingleAsync());
        Assert.Equal(HttpStatusCode.NoContent, Status(await pro.PostAsJsonAsync($"{file}/training-plans/{plan}/adjust", new { exerciseId = squat })));
        var (updated, item) = await Db(async db => (await db.WorkoutPlans.Where(w => w.Id == plan).Select(w => w.UpdatedAt).SingleAsync(), await db.WorkoutPlanItems.SingleAsync(i => i.WorkoutPlanId == plan)));
        Assert.Equal(before, updated);
        Assert.NotNull(item.AdjustedAt);
        Assert.Equal((3, 10, 20.0, "Talons au sol."), (item.Sets, item.Amount, item.WeightKg, item.Note));
    }

    [Fact]
    public async Task An_evening_in_Quebec_is_still_today()
    {
        // 9 p.m. in Quebec: already the next day in UTC.
        var utc = DateTime.UtcNow.Date.AddHours(2);
        var evening = new DateTimeOffset(utc, TimeSpan.Zero);
        var expected = Iso(DateOnly.FromDateTime(utc).AddDays(-1));
        using var late = factory.WithWebHostBuilder(b => b.ConfigureServices(s => s.AddSingleton<TimeProvider>(new FixedClock(evening))));
        var (pro, proEmail) = await UserAsync(pro: true);
        var (_, email) = await UserAsync();
        async Task<HttpClient> InAsync(string who)
        {
            var c = late.CreateClient();
            (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = who, password = "Password123" })).EnsureSuccessStatusCode();
            return c;
        }
        var file = await FileAsync(await InAsync(proEmail));
        var weighed = (await pro.GetFromJsonAsync<JsonElement>($"{file}/weights")).EnumerateArray().Single();
        Assert.Equal(expected, weighed.GetProperty("date").GetString());

        // The member's own profile, changed that same evening.
        (await (await InAsync(email)).PutAsJsonAsync("/api/profile", new { firstName = "Sophie", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 68.5, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        Assert.True(await Db(db => db.WeightLog.AnyAsync(w => w.WeightKg == 68.5 && w.Date == DateOnly.Parse(expected) && db.Profiles.Any(p => p.Id == w.ProfileId && db.Users.Any(u => u.Id == p.UserId && u.Email == email)))));

        // The list says since when the file exists: a new client is not one to call back.
        Assert.Equal(JsonValueKind.String, (await pro.GetFromJsonAsync<JsonElement>("/api/pro/clients")).EnumerateArray().Single().GetProperty("createdAt").ValueKind);
    }

    // ---------- The pro's meal plan, followed the same way (B-64) ----------

    private Task<int> ProteinAsync(int skip) => Db(db => db.Foods.Where(f => f.IsActive && f.OwnerProfileId == null && f.Group == IamNutrition.Core.Nutrition.FoodGroup.Protein).OrderBy(f => f.Id).Skip(skip).Select(f => f.Id).FirstAsync());
    private static Task<HttpResponseMessage> SlotAsync(HttpClient c, string plans, Guid plan, int food, double quantity) =>
        c.PutAsJsonAsync($"{plans}/{plan}/slots", new { dayIndex = TrainingEndpoints.DayIndexOf(Today), meal = "Dinner", isSnack = false, slot = 0, foodId = food, quantity });
    /// <summary>A week of meals with one food at supper today.</summary>
    private async Task<Guid> MealsAsync(HttpClient c, string plans, string name)
    {
        var id = (await Json(await c.PostAsJsonAsync(plans, new { name, kind = "Weekly" }))).GetProperty("id").GetGuid();
        await Json(await SlotAsync(c, plans, id, await ProteinAsync(0), 120));
        return id;
    }
    private static Task<JsonElement> PlannedAsync(HttpClient c) => c.GetFromJsonAsync<JsonElement>($"/api/journal/planned?date={Iso(Today)}");
    private static Task<HttpResponseMessage> FollowMealsAsync(HttpClient c, Guid plan, bool follow = true) => c.PutAsJsonAsync($"/api/meal-plans/{plan}/follow", new { follow });

    [Fact]
    public async Task The_client_follows_the_pros_meal_plan_live_until_the_link_ends()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (client, _) = await UserAsync(premium: true);
        var (stranger, _) = await UserAsync(premium: true);
        var file = await FileAsync(pro);
        var plan = await MealsAsync(pro, $"{file}/meal-plans", "Semaine de Marie");
        // Not linked, linked for training only: not theirs to follow.
        Assert.Equal(HttpStatusCode.NotFound, Status(await FollowMealsAsync(client, plan)));
        await LinkAsync(pro, file, client, nutrition: true, training: false, journal: false, sessions: false);
        Assert.Equal(HttpStatusCode.NotFound, Status(await FollowMealsAsync(stranger, plan)));

        async Task<bool> Followed() => Assert.Single((await client.GetFromJsonAsync<JsonElement>("/api/shared/plans")).EnumerateArray()).GetProperty("followed").GetBoolean();
        Assert.False(await Followed());
        Assert.Equal(JsonValueKind.Null, (await PlannedAsync(client)).GetProperty("planId").ValueKind); // prepared is not followed: the client chooses
        Assert.Equal(HttpStatusCode.NoContent, Status(await FollowMealsAsync(client, plan)));
        Assert.True(await Followed());
        var day = await PlannedAsync(client);
        Assert.Equal(("Semaine de Marie", "Marie Roy"), (day.GetProperty("planName").GetString(), day.GetProperty("proName").GetString()));
        Assert.Equal(120, Assert.Single(day.GetProperty("items").EnumerateArray()).GetProperty("quantity").GetDouble());

        // The pro changes supper: the client's day follows, and what they note counts for it.
        var other = await ProteinAsync(1);
        await Json(await SlotAsync(pro, $"{file}/meal-plans", plan, other, 150));
        var item = Assert.Single((await PlannedAsync(client)).GetProperty("items").EnumerateArray());
        Assert.Equal((other, 150d, false), (item.GetProperty("food").GetProperty("id").GetInt32(), item.GetProperty("quantity").GetDouble(), item.GetProperty("logged").GetBoolean()));
        await Json(await client.PostAsJsonAsync("/api/journal", new { date = Iso(Today), meal = "Dinner", foodId = other, quantity = 150 }));
        Assert.True((await PlannedAsync(client)).GetProperty("items")[0].GetProperty("logged").GetBoolean());

        // Consent withdrawn: the plan leaves the client's day at once. Stopping is still possible.
        var link = (await client.GetFromJsonAsync<JsonElement>("/api/account/pros"))[0].GetProperty("linkId").GetString();
        Assert.Equal(HttpStatusCode.NoContent, Status(await client.DeleteAsync($"/api/account/pros/{link}")));
        Assert.Empty((await PlannedAsync(client)).GetProperty("items").EnumerateArray());
        Assert.Equal(HttpStatusCode.NoContent, Status(await FollowMealsAsync(client, plan, false)));
        Assert.Equal(HttpStatusCode.NotFound, Status(await FollowMealsAsync(client, plan)));
    }

    [Fact]
    public async Task When_premium_ends_no_meal_plan_shows_in_the_day_and_it_comes_back_with_premium()
    {
        var (pro, _) = await UserAsync(pro: true);
        var (client, email) = await UserAsync(premium: true);
        var file = await FileAsync(pro);
        await LinkAsync(pro, file, client, nutrition: true, training: false, journal: false, sessions: false);
        var pros = await MealsAsync(pro, $"{file}/meal-plans", "Semaine de Marie");
        var own = await MealsAsync(client, "/api/meal-plans", "Ma semaine");
        async Task Premium(DateTimeOffset? until) => await Db(db => db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.OfferedPremiumUntil, until)));
        foreach (var plan in new[] { own, pros })
        {
            await Premium(DateTimeOffset.UtcNow.AddDays(1));
            Assert.Equal(HttpStatusCode.NoContent, Status(await FollowMealsAsync(client, plan)));
            Assert.Single((await PlannedAsync(client)).GetProperty("items").EnumerateArray());
            await Premium(null);
            var day = await PlannedAsync(client);
            Assert.Equal(JsonValueKind.Null, day.GetProperty("planId").ValueKind);
            Assert.Empty(day.GetProperty("items").EnumerateArray());
            Assert.Equal(HttpStatusCode.NotFound, Status(await FollowMealsAsync(client, plan)));
            // The journal itself stays free, and nothing was lost.
            await Json(await client.PostAsJsonAsync("/api/journal", new { date = Iso(Today), meal = "Lunch", foodId = await ProteinAsync(0), quantity = 100 }));
            await Premium(DateTimeOffset.UtcNow.AddDays(1));
            Assert.Equal(plan, (await PlannedAsync(client)).GetProperty("planId").GetGuid());
        }
        // The pro deletes the plan: the client follows nothing.
        Assert.Equal(HttpStatusCode.NoContent, Status(await pro.DeleteAsync($"{file}/meal-plans/{pros}")));
        Assert.Null(await Db(db => db.Profiles.Where(p => db.Users.Any(u => u.Id == p.UserId && u.Email == email)).Select(p => p.FollowedPlanId).SingleAsync()));
    }
}
