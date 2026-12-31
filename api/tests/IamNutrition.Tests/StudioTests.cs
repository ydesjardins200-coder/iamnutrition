using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Admin › Studio (B-48): the content role prepares, an admin approves one version, and the log names the plan.</summary>
public sealed class StudioTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<HttpClient> LoginAsync(string email, string password)
    {
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password })).EnsureSuccessStatusCode();
        return c;
    }

    private async Task<HttpClient> MemberAsync(HttpClient admin, params string[] roles)
    {
        var email = $"studio{Guid.NewGuid():N}@test.local";
        (await factory.NewClient().PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true));
        if (roles.Length > 0) (await admin.PutAsJsonAsync($"/api/admin/team/{email}", new { roles })).EnsureSuccessStatusCode();
        return await LoginAsync(email, "Password123");
    }

    private static async Task<JsonElement> CardAsync(HttpClient c, string id) =>
        (await c.GetFromJsonAsync<JsonElement>("/api/admin/studio")).EnumerateArray().Single(x => x.GetProperty("id").GetString() == id);

    private static Task<HttpResponseMessage> ReviewAsync(HttpClient c, string id, JsonElement card, string action, bool @checked = false, string? reason = null) =>
        c.PostAsJsonAsync($"/api/admin/studio/{id}/review", new { version = card.GetProperty("version").GetString(), action, @checked, reason });

    [Fact]
    public async Task Content_role_prepares_both_kinds_and_only_an_admin_approves()
    {
        var admin = await LoginAsync("admin@test.local", "AdminPass123");
        var dom = await MemberAsync(admin, "content");
        Assert.Equal(HttpStatusCode.Forbidden, (await (await MemberAsync(admin)).GetAsync("/api/admin/studio")).StatusCode);

        var name = $"Studio {Guid.NewGuid():N}";
        var made = await (await dom.PostAsJsonAsync("/api/admin/plan-templates", new { name, kind = "SingleDay", goal = "Maintain" })).Content.ReadFromJsonAsync<JsonElement>();
        var id = made.GetProperty("id").GetString()!;
        Assert.True((await CardAsync(dom, id)).GetProperty("mine").GetBoolean());
        Assert.False((await CardAsync(admin, id)).GetProperty("mine").GetBoolean());
        // Nothing in it yet: nothing to review.
        Assert.Equal(HttpStatusCode.BadRequest, (await ReviewAsync(dom, id, await CardAsync(dom, id), "review")).StatusCode);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Add(new MealPlanItem { MealPlanId = Guid.Parse(id), DayIndex = 0, Meal = MealType.Breakfast, FoodId = await db.Foods.Select(f => f.Id).FirstAsync(), Quantity = 1 });
            await db.SaveChangesAsync();
        }
        (await dom.PutAsJsonAsync($"/api/admin/plan-templates/{id}/meta", new { summary = "Une journée" })).EnsureSuccessStatusCode();

        var card = await CardAsync(dom, id);
        Assert.Equal(HttpStatusCode.NoContent, (await ReviewAsync(dom, id, card, "review")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await ReviewAsync(dom, id, card, "approved", true)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await ReviewAsync(admin, id, card, "changes", reason: "photo")).StatusCode);
        Assert.Equal("photo", (await CardAsync(dom, id)).GetProperty("reason").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await ReviewAsync(dom, id, card, "review")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await ReviewAsync(admin, id, card, "approved", true)).StatusCode);
        Assert.Equal("approved", (await CardAsync(dom, id)).GetProperty("state").GetString());

        // Edited after the approval: it covered the version read, not this one.
        (await dom.PutAsJsonAsync($"/api/admin/plan-templates/{id}/meta", new { summary = "Une autre journée" })).EnsureSuccessStatusCode();
        Assert.Equal("draft", (await CardAsync(dom, id)).GetProperty("state").GetString());
        Assert.Equal(HttpStatusCode.Conflict, (await ReviewAsync(dom, id, card, "review")).StatusCode);

        // A copy by the content role is a draft of its own.
        var copy = await (await dom.PostAsJsonAsync($"/api/admin/studio/food/{id}/copy", new { name = name + " bis" })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.False((await CardAsync(dom, copy.GetProperty("id").GetString()!)).GetProperty("published").GetBoolean());

        // The action log names the plan, never the internal reference of the version.
        var log = (await admin.GetFromJsonAsync<JsonElement>("/api/admin/audit?take=50")).EnumerateArray()
            .Where(x => x.GetProperty("action").GetString()!.StartsWith("studio.")).Select(x => x.GetProperty("target").GetString()).ToList();
        Assert.Equal(4, log.Count(t => t == name));
        Assert.Contains(name + " bis", log);
        Assert.DoesNotContain(log, t => t!.StartsWith("food/"));
    }
}
