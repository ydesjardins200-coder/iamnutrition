using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>The 2 ad spaces: written by the team, shown only once approved, counted without knowing who.</summary>
public sealed class AdTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<HttpClient> SignedInAsync(string? email = null, bool premium = false)
    {
        email ??= $"a{Guid.NewGuid():N}@test.local";
        var password = email == "admin@test.local" ? "AdminPass123" : "Password123";
        var c = factory.NewClient();
        if (email != "admin@test.local")
        {
            (await c.PostAsJsonAsync("/api/auth/register", new { email, password })).EnsureSuccessStatusCode();
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true));
            if (premium) await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.OfferedPremiumUntil, DateTimeOffset.UtcNow.AddDays(30)));
        }
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password })).EnsureSuccessStatusCode();
        return c;
    }

    private static object Edit(string title, string kind = "Internal", string slot = "Today", string audience = "All", string url = "/app/produits", string? advertiser = null) =>
        new { kind, advertiserName = advertiser, title, body = "Un conseil utile.", ctaLabel = "Voir", url, imageUrl = (string?)null, slot, audience, startsOn = (string?)null, endsOn = (string?)null, priority = 5 };

    [Fact]
    public async Task Ads_show_only_once_approved_in_their_space_and_audience()
    {
        var admin = await SignedInAsync("admin@test.local");
        var free = await SignedInAsync();
        var premium = await SignedInAsync(premium: true);
        Assert.Equal(HttpStatusCode.Forbidden, (await free.GetAsync("/api/admin/ads")).StatusCode);

        // Validation: links stay in the app or use https; a sponsored ad names its advertiser.
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/ads", Edit("Lien douteux", url: "javascript:alert(1)"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/ads", Edit("Lien douteux", url: "//evil.test"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/ads", Edit("Sans annonceur", kind: "Sponsored", url: "https://ferme.test"))).StatusCode);

        var tip = await (await admin.PostAsJsonAsync("/api/admin/ads", Edit("Les légumineuses comptent"))).Content.ReadFromJsonAsync<JsonElement>();
        var tipId = tip.GetProperty("id").GetString();
        Assert.Equal("Draft", tip.GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await free.GetAsync("/api/ads/Today")).StatusCode); // draft: not shown

        // Refused needs a reason; then resubmitted and approved.
        (await admin.PostAsync($"/api/admin/ads/{tipId}/submit", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync($"/api/admin/ads/{tipId}/review", new { approve = false })).StatusCode);
        var refused = await (await admin.PostAsJsonAsync($"/api/admin/ads/{tipId}/review", new { approve = false, reason = "Source à ajouter" })).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Rejected", refused.GetProperty("status").GetString());
        (await admin.PostAsync($"/api/admin/ads/{tipId}/submit", null)).EnsureSuccessStatusCode();
        (await admin.PostAsJsonAsync($"/api/admin/ads/{tipId}/review", new { approve = true })).EnsureSuccessStatusCode();

        var shown = await free.GetFromJsonAsync<JsonElement>("/api/ads/Today");
        Assert.Equal(tipId, shown.GetProperty("id").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await free.GetAsync("/api/ads/Journal")).StatusCode); // other space

        // Sponsored ad for free members only.
        var sp = await (await admin.PostAsJsonAsync("/api/admin/ads", Edit("Légumes livrés", kind: "Sponsored", slot: "Journal", audience: "FreeOnly", url: "https://ferme.test", advertiser: "Ferme Test"))).Content.ReadFromJsonAsync<JsonElement>();
        var spId = sp.GetProperty("id").GetString();
        (await admin.PostAsync($"/api/admin/ads/{spId}/submit", null)).EnsureSuccessStatusCode();
        (await admin.PostAsJsonAsync($"/api/admin/ads/{spId}/review", new { approve = true })).EnsureSuccessStatusCode();
        Assert.Equal("Ferme Test", (await free.GetFromJsonAsync<JsonElement>("/api/ads/Journal")).GetProperty("advertiserName").GetString());
        Assert.Equal(HttpStatusCode.NoContent, (await premium.GetAsync("/api/ads/Journal")).StatusCode);

        // Views and clicks: totals only.
        (await free.PostAsync($"/api/ads/{tipId}/view", null)).EnsureSuccessStatusCode();
        (await free.PostAsync($"/api/ads/{tipId}/view", null)).EnsureSuccessStatusCode();
        (await free.PostAsync($"/api/ads/{tipId}/click", null)).EnsureSuccessStatusCode();
        var row = (await admin.GetFromJsonAsync<JsonElement>("/api/admin/ads")).EnumerateArray().Single(a => a.GetProperty("id").GetString() == tipId);
        Assert.Equal((2, 1), (row.GetProperty("impressions").GetInt64(), row.GetProperty("clicks").GetInt64()));
        Assert.True(row.GetProperty("live").GetBoolean());

        // Editing an approved ad sends it back for approval; paused = hidden.
        (await admin.PutAsJsonAsync($"/api/admin/ads/{tipId}", Edit("Les légumineuses, des protéines"))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await free.GetAsync("/api/ads/Today")).StatusCode);
        (await admin.PostAsync($"/api/admin/ads/{spId}/pause", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await free.GetAsync("/api/ads/Journal")).StatusCode);

        // Dates: an ad that has not started yet is not shown.
        var later = new { kind = "Internal", title = "Bientôt", body = "", ctaLabel = "Voir", url = "/app", slot = "Both", audience = "All",
            startsOn = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(5)).ToString("yyyy-MM-dd"), endsOn = (string?)null, priority = 5 };
        var l = await (await admin.PostAsJsonAsync("/api/admin/ads", later)).Content.ReadFromJsonAsync<JsonElement>();
        (await admin.PostAsync($"/api/admin/ads/{l.GetProperty("id").GetString()}/submit", null)).EnsureSuccessStatusCode();
        (await admin.PostAsJsonAsync($"/api/admin/ads/{l.GetProperty("id").GetString()}/review", new { approve = true })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NoContent, (await free.GetAsync("/api/ads/Today")).StatusCode);
    }
}
