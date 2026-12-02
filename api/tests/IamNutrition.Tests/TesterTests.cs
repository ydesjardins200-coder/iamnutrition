using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Tester accounts made by the admin: own data, Premium offered, labelled, out of the counts, deleted together.</summary>
public sealed class TesterTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static string Until => DateOnly.FromDateTime(DateTime.UtcNow).AddDays(30).ToString("yyyy-MM-dd");

    private async Task<HttpClient> LoginAsync(string email, string password)
    {
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password })).EnsureSuccessStatusCode();
        return c;
    }
    private Task<HttpClient> AdminAsync() => LoginAsync("admin@test.local", "AdminPass123");
    private async Task<(HttpClient Client, string Email)> MemberAsync()
    {
        var email = $"t{Guid.NewGuid():N}@test.local";
        (await factory.NewClient().PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        return (await LoginAsync(email, "Password123"), email);
    }
    private static async Task<List<JsonElement>> TestersAsync(HttpClient admin) =>
        (await admin.GetFromJsonAsync<JsonElement>("/api/admin/members?access=testers")).GetProperty("items").EnumerateArray().ToList();

    [Fact]
    public async Task The_admin_creates_tester_accounts_by_number_each_with_its_own_login_and_premium()
    {
        var admin = await AdminAsync();
        var before = await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard");

        var made = (await (await admin.PostAsJsonAsync("/api/admin/testers", new { count = 3, until = Until })).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToList();
        Assert.Equal(3, made.Count);
        Assert.Equal(3, made.Select(m => m.GetProperty("email").GetString()).Distinct().Count());
        Assert.All(made, m =>
        {
            Assert.Equal("created", m.GetProperty("status").GetString());
            Assert.EndsWith("@iam.test", m.GetProperty("email").GetString());
            Assert.Matches("^[a-z]{4}-[a-z]{4}-[0-9]{4}$", m.GetProperty("password").GetString());
        });

        // Each one signs in with its own password, has Premium, and starts with nothing (its own data).
        var tester = await LoginAsync(made[0].GetProperty("email").GetString()!, made[0].GetProperty("password").GetString()!);
        var me = await tester.GetFromJsonAsync<JsonElement>("/api/me");
        Assert.True(me.GetProperty("premium").GetBoolean());
        Assert.False(me.GetProperty("hasProfile").GetBoolean());
        Assert.Equal(HttpStatusCode.Forbidden, (await tester.GetAsync("/api/admin/members")).StatusCode);

        // Labelled, in the "Testeurs" filter, and out of the dashboard counts.
        var rows = await TestersAsync(admin);
        Assert.All(made, m => Assert.Contains(rows, r => r.GetProperty("email").GetString() == m.GetProperty("email").GetString() && r.GetProperty("isTester").GetBoolean() && r.GetProperty("access").GetString() == "offered"));
        var after = await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard");
        Assert.Equal(before.GetProperty("users").GetProperty("total").GetInt32(), after.GetProperty("users").GetProperty("total").GetInt32());
        Assert.Equal(before.GetProperty("testers").GetInt32() + 3, after.GetProperty("testers").GetInt32());

        // Only the hash is kept, and the history says nothing of the password.
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var password = made[0].GetProperty("password").GetString()!;
        Assert.False(await db.AdminAudit.AnyAsync(a => a.Details != null && a.Details.Contains(password)));
        Assert.True(await db.AdminAudit.AnyAsync(a => a.Action == "tester.create" && a.Target == made[0].GetProperty("email").GetString()));
    }

    [Fact]
    public async Task Tester_accounts_by_email_skip_the_addresses_that_exist_or_are_not_emails()
    {
        var admin = await AdminAsync();
        var (_, existing) = await MemberAsync();
        var fresh = $"dom{Guid.NewGuid():N}@test.local";
        var made = (await (await admin.PostAsJsonAsync("/api/admin/testers", new { emails = new[] { fresh, existing, "pas-un-courriel", " " + fresh.ToUpperInvariant() + " " }, until = Until })).Content.ReadFromJsonAsync<JsonElement>())
            .EnumerateArray().ToDictionary(m => m.GetProperty("email").GetString()!, m => m);
        Assert.Equal(3, made.Count); // the same address twice counts once
        Assert.Equal("created", made[fresh].GetProperty("status").GetString());
        Assert.Equal("exists", made[existing].GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, made[existing].GetProperty("password").ValueKind);
        Assert.Equal("invalid", made["pas-un-courriel"].GetProperty("status").GetString());

        var row = (await TestersAsync(admin)).Single(r => r.GetProperty("email").GetString() == fresh);
        Assert.False(row.GetProperty("emailConfirmed").GetBoolean()); // a real address is confirmed by its owner, not by us
        Assert.DoesNotContain(await TestersAsync(admin), r => r.GetProperty("email").GetString() == existing); // an existing member is not touched
        await LoginAsync(fresh, made[fresh].GetProperty("password").GetString()!);
    }

    [Fact]
    public async Task Creating_testers_is_for_admins_and_checks_its_input()
    {
        var admin = await AdminAsync();
        var (member, _) = await MemberAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await member.PostAsJsonAsync("/api/admin/testers", new { count = 1, until = Until })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await member.DeleteAsync("/api/admin/testers")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/testers", new { until = Until })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/testers", new { count = 2, emails = new[] { "a@test.local" }, until = Until })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/testers", new { count = 26, until = Until })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/testers", new { count = 1, until = "2020-01-01" })).StatusCode);
    }

    [Fact]
    public async Task A_member_can_be_marked_as_tester_and_all_testers_are_deleted_together_except_the_team()
    {
        var admin = await AdminAsync();
        var (member, email) = await MemberAsync();
        var id = (await member.GetFromJsonAsync<JsonElement>("/api/me")).GetProperty("id").GetString();

        // Mark an existing member: label and counts only.
        var total = (await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard")).GetProperty("users").GetProperty("total").GetInt32();
        (await admin.PutAsJsonAsync($"/api/admin/members/{id}/tester", new { isTester = true })).EnsureSuccessStatusCode();
        Assert.Contains(await TestersAsync(admin), r => r.GetProperty("email").GetString() == email);
        Assert.Equal(total - 1, (await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard")).GetProperty("users").GetProperty("total").GetInt32());
        (await admin.PutAsJsonAsync($"/api/admin/members/{id}/tester", new { isTester = false })).EnsureSuccessStatusCode();
        Assert.DoesNotContain(await TestersAsync(admin), r => r.GetProperty("email").GetString() == email);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync($"/api/admin/members/{Guid.NewGuid()}/tester", new { isTester = true })).StatusCode);

        // Two testers; one joins the team (a role): it is kept when the testers are deleted.
        var made = (await (await admin.PostAsJsonAsync("/api/admin/testers", new { count = 2, until = Until })).Content.ReadFromJsonAsync<JsonElement>()).EnumerateArray().ToList();
        string Email(int i) => made[i].GetProperty("email").GetString()!;
        (await admin.PutAsJsonAsync($"/api/admin/team/{Email(1)}", new { roles = new[] { "content" } })).EnsureSuccessStatusCode();
        var gone = await LoginAsync(Email(0), made[0].GetProperty("password").GetString()!);
        (await gone.PutAsJsonAsync("/api/profile", new { firstName = "Testeuse", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();

        var res = await (await admin.DeleteAsync("/api/admin/testers")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(res.GetProperty("deleted").GetInt32() >= 1);
        Assert.True(res.GetProperty("kept").GetInt32() >= 1);
        var left = await TestersAsync(admin);
        Assert.DoesNotContain(left, r => r.GetProperty("email").GetString() == Email(0));
        Assert.Contains(left, r => r.GetProperty("email").GetString() == Email(1));
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.NewClient().PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = Email(0), password = made[0].GetProperty("password").GetString() })).StatusCode);
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.False(await db.Profiles.AnyAsync(p => p.FirstName == "Testeuse")); // its data went with it
        Assert.True(await db.Users.AnyAsync(u => u.Email == email)); // the member who is no longer a tester is still there
    }
}
