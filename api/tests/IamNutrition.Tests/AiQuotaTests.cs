using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.MealPhoto;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace IamNutrition.Tests;

/// <summary>The daily limits of the AI features (photo and label share one, sentences, recipe ideas) when requests arrive together, fail or are abandoned.</summary>
public sealed class AiQuotaTests : IClassFixture<ApiFactory>, IAsyncDisposable
{
    /// <summary>A provider that takes its time: every request is inside it at once, as with the real one. Counts what would have been billed.</summary>
    private sealed class SlowProvider : IMealPhotoAnalyzer, INutritionLabelReader, IMealTextParser, IRecipeIdeas
    {
        private int _calls;
        public int Calls => _calls;
        public bool Down { get; set; }
        public TimeSpan Wait { get; set; } = TimeSpan.FromMilliseconds(400);
        public bool Enabled => true;
        private async Task CallAsync(CancellationToken ct) { Interlocked.Increment(ref _calls); await Task.Delay(Wait, ct); }

        public async Task<(PhotoResult, IReadOnlyList<DetectedFood>)> AnalyzeAsync(byte[] image, string mediaType, CancellationToken ct = default)
        {
            // Like the real one: a cancelled call is reported as unavailable.
            try { await CallAsync(ct); } catch (TaskCanceledException) { return (PhotoResult.Unavailable, []); }
            return Down ? (PhotoResult.Unavailable, []) : (PhotoResult.Ok, [new DetectedFood("riz", 100, 0.9)]);
        }
        public async Task<(PhotoResult, LabelValues?)> ReadAsync(byte[] image, string mediaType, CancellationToken ct = default)
        {
            await CallAsync(ct);
            return await new FakeNutritionLabelReader().ReadAsync(image, mediaType, ct);
        }
        public async Task<IReadOnlyList<SpokenFood>?> ParseAsync(string text, CancellationToken ct = default) { await CallAsync(ct); return Down ? null : [new SpokenFood("riz", 100, null)]; }
        public async Task<IReadOnlyList<RecipeIdea>?> SuggestAsync(IdeaRequest request, CancellationToken ct = default) { await CallAsync(ct); return []; }
    }

    private readonly SlowProvider _provider = new();
    private readonly WebApplicationFactory<Program> _app;

    public AiQuotaTests(ApiFactory factory) => _app = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s =>
    {
        s.RemoveAll<IMealPhotoAnalyzer>(); s.AddSingleton<IMealPhotoAnalyzer>(_provider);
        s.RemoveAll<INutritionLabelReader>(); s.AddSingleton<INutritionLabelReader>(_provider);
        s.RemoveAll<IMealTextParser>(); s.AddSingleton<IMealTextParser>(_provider);
        s.RemoveAll<IRecipeIdeas>(); s.AddSingleton<IRecipeIdeas>(_provider);
    }));

    public ValueTask DisposeAsync() => _app.DisposeAsync();

    /// <summary>A Premium member who agreed to photo analysis, with only <paramref name="left"/> uses left today.</summary>
    private async Task<(HttpClient Client, Guid Profile)> MemberAsync(string status, int left)
    {
        var email = $"q{Guid.NewGuid():N}@test.local";
        var c = _app.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "Q", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        using var scope = _app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = await db.Users.SingleAsync(u => u.Email == email);
        db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = "active", CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(30) });
        var profile = await db.Profiles.SingleAsync(p => p.UserId == user.Id);
        profile.PhotoConsentAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();
        var used = (await c.GetFromJsonAsync<JsonElement>(status)).GetProperty("dailyLimit").GetInt32() - left;
        for (var i = 0; i < used; i++)
        {
            if (status.Contains("ideas")) db.RecipeIdeaUsages.Add(new RecipeIdeaUsage { ProfileId = profile.Id });
            else db.MealPhotoUsages.Add(new MealPhotoUsage { ProfileId = profile.Id, FromText = status.Contains("text") });
        }
        await db.SaveChangesAsync();
        Assert.Equal(left, await LeftAsync(c, status));
        return (c, profile.Id);
    }

    private static async Task<int> LeftAsync(HttpClient c, string status) => (await c.GetFromJsonAsync<JsonElement>(status)).GetProperty("remainingToday").GetInt32();

    private static MultipartFormDataContent Photo()
    {
        var f = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]);
        f.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        return new MultipartFormDataContent { { f, "photo", "repas.jpg" } };
    }

    [Fact]
    public async Task Photos_and_labels_sent_together_never_pass_the_limit_they_share()
    {
        const string status = "/api/journal/photo/status";
        var (c, _) = await MemberAsync(status, left: 2);
        var all = await Task.WhenAll(Enumerable.Range(0, 8).Select(i => c.PostAsync(i % 2 == 0 ? "/api/journal/photo" : "/api/journal/photo/label", Photo())));
        Assert.Equal(2, all.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal(6, all.Count(r => r.StatusCode == HttpStatusCode.TooManyRequests));
        Assert.Equal(2, _provider.Calls); // refused before the provider is paid, not after
        Assert.Equal(0, await LeftAsync(c, status));
        // Each answer says what was really left once it was served.
        var told = new List<int>();
        foreach (var r in all.Where(r => r.IsSuccessStatusCode)) told.Add((await r.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("remainingToday").GetInt32());
        Assert.Equal([0, 1], told.Order());
    }

    [Fact]
    public async Task Sentences_sent_together_never_pass_the_limit_and_leave_the_photos_alone()
    {
        const string status = "/api/journal/text/status";
        var (c, _) = await MemberAsync(status, left: 1);
        var photos = await LeftAsync(c, "/api/journal/photo/status");
        var all = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => c.PostAsJsonAsync("/api/journal/text", new { text = "du riz" })));
        Assert.Equal(1, all.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal(1, _provider.Calls);
        Assert.Equal(photos, await LeftAsync(c, "/api/journal/photo/status"));
    }

    [Fact]
    public async Task Recipe_ideas_asked_together_never_pass_the_limit()
    {
        const string status = "/api/fridge/ideas/status";
        var (c, profile) = await MemberAsync(status, left: 1);
        using (var scope = _app.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.FridgeItems.AddRange(new FridgeItem { ProfileId = profile, Name = "Riz" }, new FridgeItem { ProfileId = profile, Name = "Œufs" });
            await db.SaveChangesAsync();
        }
        var all = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => c.PostAsync("/api/fridge/ideas", null)));
        Assert.Equal(1, all.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal(1, _provider.Calls);
    }

    [Fact]
    public async Task An_analysis_that_fails_gives_the_unit_back()
    {
        const string status = "/api/journal/photo/status";
        var (c, _) = await MemberAsync(status, left: 1);
        _provider.Down = true;
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await c.PostAsync("/api/journal/photo", Photo())).StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await c.PostAsJsonAsync("/api/journal/text", new { text = "du riz" })).StatusCode);
        Assert.Equal(1, await LeftAsync(c, status));
        _provider.Down = false;
        Assert.Equal(HttpStatusCode.OK, (await c.PostAsync("/api/journal/photo", Photo())).StatusCode);
        Assert.Equal(0, await LeftAsync(c, status));
    }

    [Fact]
    public async Task A_photo_abandoned_once_sent_still_counts()
    {
        const string status = "/api/journal/photo/status";
        var (c, _) = await MemberAsync(status, left: 1);
        _provider.Wait = TimeSpan.FromSeconds(3);
        using var leave = new CancellationTokenSource();
        var sent = c.PostAsync("/api/journal/photo", Photo(), leave.Token);
        for (var i = 0; _provider.Calls == 0 && i < 100; i++) await Task.Delay(50);
        leave.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => sent);
        await Task.Delay(500);
        // The provider received it: closing the page before the answer must not make the next one free.
        Assert.Equal(0, await LeftAsync(c, status));
    }
}
