using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.Errors;
using IamNutrition.Api.MealPhoto;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>What is kept of an error, and above all what is not (Law 25). No database.</summary>
public class ErrorScrubberTests
{
    [Theory]
    // The name of a property of our code stays: it is what finds the bug.
    [InlineData("Cannot read properties of undefined (reading 'meals')", "Cannot read properties of undefined (reading 'meals')")]
    [InlineData("undefined is not an object (evaluating 'd.meals.length')", "undefined is not an object (evaluating 'd.meals.length')")]
    [InlineData("can't access property \"meals\", d is undefined", "can't access property \"meals\", d is undefined")]
    [InlineData("Minified React error #418; visit https://react.dev/errors/418?args[]=Camille for the full message", "Minified React error #418; visit [adresse] for the full message")]
    // Everything that may be content goes.
    [InlineData("Unexpected token 'C', \"Camille Tremblay\" is not valid JSON", "Unexpected token '…', '…' is not valid JSON")]
    [InlineData("Unexpected token C in \"Camille Trem", "Unexpected token C in '…'")]
    [InlineData("Invalid name 'Camille d'Astous' here", "Invalid name '…'")]
    [InlineData("undefined is not an object (evaluating 'a[\"Camille\"]')", "undefined is not an object (evaluating '…')")]
    [InlineData("No profile for camille.tremblay@exemple.ca", "No profile for [courriel]")]
    [InlineData("Weight 72,5 kg on 2026-12-28 is out of range", "Weight # kg on #-#-# is out of range")]
    [InlineData("Phone 819-555-1234", "Phone #-#-#")]
    [InlineData("Aliment « poutine de Camille » introuvable", "Aliment '…' introuvable")]
    [InlineData("boom\nsecond line with Camille", "boom")]
    [InlineData(null, "")]
    public void Message_keeps_the_code_and_drops_the_content(string? raw, string kept) => Assert.Equal(kept, ErrorScrubber.Message(raw));

    [Theory]
    [InlineData("/app/journal?repas=Lunch&nom=Camille#haut", "/app/journal")]
    [InlineData("/app/plans/3f2504e0-4f89-11d3-9a0c-0305e82c3301", "/app/plans/:id")]
    [InlineData("/pro/clients/42/notes", "/pro/clients/:id/notes")]
    [InlineData("/app/plans-types", "/app/plans-types")]
    [InlineData("/app/Camille%20Tremblay", "/app/:id")]
    [InlineData("/code/DOM15", "/code/:id")]
    [InlineData("", "/")]
    public void Path_keeps_our_routes_only(string raw, string kept) => Assert.Equal(kept, ErrorScrubber.Path(raw));

    [Fact]
    public void Frames_keep_our_scripts_only_and_forget_the_version_of_the_file()
    {
        // Chrome, then Safari and Firefox.
        var chrome = "TypeError: Camille\n    at r (https://x.app/_next/static/chunks/app/app/plans/%5Bid%5D/page-0a1b2c3d4e5f.js:1:234)\n    at chrome-extension://abc/x.js:1:1\n    at https://x.app/_next/static/chunks/4bd1b696-c023c6e3521b1417.js:1:99";
        Assert.Equal(["app/app/plans/[id]/page.js:1:234", "4bd1b696.js:1:99"], ErrorScrubber.Frames(chrome));
        Assert.Equal(["app/app/page.js:2:7"], ErrorScrubber.Frames("r@https://x.app/_next/static/chunks/app/app/page-0a1b2c3d4e5f.js:2:7"));
        Assert.Empty(ErrorScrubber.Frames("at Camille (https://ailleurs.com/a.js:1:1)"));
        Assert.Empty(ErrorScrubber.Frames(null));
    }

    [Fact]
    public void Kind_version_and_browser_accept_only_what_they_expect()
    {
        Assert.Equal("TypeError", ErrorScrubber.Kind("TypeError"));
        Assert.Equal("Error", ErrorScrubber.Kind("Camille Tremblay"));
        Assert.Equal("0ce6078", ErrorScrubber.Version("0ce6078aa11bb22cc33dd44ee55ff66778899001"));
        Assert.Null(ErrorScrubber.Version("Camille"));
        Assert.Null(ErrorScrubber.Version(""));
        Assert.Equal("Safari · iPhone", ErrorScrubber.Browser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"));
        Assert.Equal("Chrome · Android", ErrorScrubber.Browser("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"));
        Assert.Equal("Edge · Windows", ErrorScrubber.Browser("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0"));
        Assert.Equal("inconnu", ErrorScrubber.Browser(null));
    }

    [Fact]
    public void The_same_error_keeps_one_line_from_one_version_to_the_next()
    {
        static ErrorEvent E(string hash, int col, string path = "/app/plans/1") => ErrorEvent.FromBrowser("TypeError", "Cannot read properties of undefined (reading 'meals')", path,
            $"at r (https://x.app/_next/static/chunks/app/app/page-{hash}.js:1:{col})", null, null);
        Assert.Equal(E("0a1b2c3d4e5f", 10).Fingerprint, E("ffffffff0000", 999, "/app/plans/2").Fingerprint);
        Assert.NotEqual(E("0a1b2c3d4e5f", 10).Fingerprint, E("0a1b2c3d4e5f", 10, "/app/journal").Fingerprint);
    }

    [Fact]
    public void An_exception_never_keeps_its_message()
    {
        ErrorEvent e;
        try { throw new InvalidOperationException("Aliment de Camille Tremblay", new FormatException("72,5 kg")); }
        catch (Exception x) { e = ErrorEvent.FromException(x, "GET /api/journal", null); }
        Assert.Equal("InvalidOperationException › FormatException", e.Kind);
        Assert.Equal("", e.Message);
        Assert.StartsWith("ErrorLogTests.cs:", e.Frames);
        Assert.DoesNotContain("Camille", e.ToString());
        Assert.DoesNotContain("72", e.Message + e.Kind + e.Location);
    }
}

/// <summary>The log from end to end, on its own database.</summary>
public sealed class ErrorLogTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Saturation_counts_only_rejected_events_and_accepts_again_when_drained()
    {
        var queue = new ErrorLog();
        var item = ErrorEvent.FromException(new InvalidOperationException(), "test", null);
        Parallel.For(0, 250, _ => queue.Add(item));
        Assert.Equal(200, queue.Pending);
        Assert.Equal(50L, queue.Dropped);

        using var writer = new ErrorLogWriter(queue, factory.Services.GetRequiredService<IServiceScopeFactory>(),
            TimeProvider.System, Microsoft.Extensions.Logging.Abstractions.NullLogger<ErrorLogWriter>.Instance);
        await writer.StartAsync(default);
        try
        {
            for (var i = 0; i < 100 && queue.Pending == 200; i++) await Task.Delay(20);
            Assert.True(queue.Pending < 200);
            queue.Add(item);
            Assert.Equal(50L, queue.Dropped);
        }
        finally { await writer.StopAsync(default); }
    }

    [Fact]
    public async Task Queue_counts_are_admin_only()
    {
        using var visitor = factory.NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await visitor.GetAsync("/api/admin/errors/queue")).StatusCode);
        using var admin = await AdminAsync();
        var result = await admin.GetFromJsonAsync<JsonElement>("/api/admin/errors/queue");
        Assert.Equal(2, result.EnumerateObject().Count());
        Assert.True(result.GetProperty("pending").GetInt32() >= 0);
        Assert.True(result.GetProperty("dropped").GetInt64() >= 0);
    }

    private sealed class BrokenAnalyzer : IMealPhotoAnalyzer
    {
        public bool Enabled => throw new InvalidOperationException("Camille Tremblay pèse 72 kg");
        public Task<(PhotoResult Result, IReadOnlyList<DetectedFood> Items)> AnalyzeAsync(byte[] image, string mediaType, CancellationToken ct = default) => throw new NotSupportedException();
    }

    private async Task<HttpClient> AdminAsync()
    {
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        return c;
    }

    /// <summary>The writing happens a moment after the answer.</summary>
    private static async Task<JsonElement> UntilAsync(HttpClient admin, Func<JsonElement, bool> found)
    {
        for (var i = 0; i < 100; i++)
        {
            foreach (var e in (await admin.GetFromJsonAsync<JsonElement>("/api/admin/errors")).EnumerateArray()) if (found(e)) return e;
            await Task.Delay(50);
        }
        throw new Xunit.Sdk.XunitException("The error never reached the log.");
    }

    [Fact]
    public async Task A_crash_in_a_browser_is_counted_resolved_and_comes_back()
    {
        var admin = await AdminAsync();
        var visitor = factory.NewClient();
        Task<HttpResponseMessage> Send(string id) => visitor.PostAsJsonAsync("/api/errors", new
        {
            kind = "TypeError", message = "Cannot read properties of undefined (reading 'meals') for camille@exemple.ca", path = $"/app/plans/{id}?nom=Camille",
            stack = "at r (https://x.app/_next/static/chunks/app/app/page-0a1b2c3d4e5f.js:1:10)", version = "0ce6078",
        });
        Assert.Equal(HttpStatusCode.NoContent, (await Send("1")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Send("2")).StatusCode);
        var e = await UntilAsync(admin, x => x.GetProperty("location").GetString() == "/app/plans/:id" && x.GetProperty("count").GetInt32() == 2);
        Assert.Equal("web", e.GetProperty("source").GetString());
        Assert.Equal("app/app/page.js:1:10", e.GetProperty("frames")[0].GetString());
        Assert.Equal("0ce6078", e.GetProperty("version").GetString());
        Assert.DoesNotContain("camille", e.ToString(), StringComparison.OrdinalIgnoreCase);
        Assert.True((await admin.GetFromJsonAsync<JsonElement>("/api/admin/dashboard")).GetProperty("openErrors").GetInt32() >= 1);

        // Marked as fixed, then it happens again: open again, and it says so.
        var id = e.GetProperty("id").GetString();
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync($"/api/admin/errors/{id}/resolved", new { resolved = true })).StatusCode);
        var done = await UntilAsync(admin, x => x.GetProperty("id").GetString() == id);
        Assert.Equal(JsonValueKind.String, done.GetProperty("resolvedAt").ValueKind);
        await Send("3");
        var back = await UntilAsync(admin, x => x.GetProperty("id").GetString() == id && x.GetProperty("count").GetInt32() == 3);
        Assert.True(back.GetProperty("reopened").GetBoolean());
        Assert.Equal(JsonValueKind.Null, back.GetProperty("resolvedAt").ValueKind);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync($"/api/admin/errors/{Guid.NewGuid()}/resolved", new { resolved = true })).StatusCode);

        // The list is the admin's only.
        Assert.Equal(HttpStatusCode.Unauthorized, (await visitor.GetAsync("/api/admin/errors")).StatusCode);
    }

    [Fact]
    public async Task An_exception_in_the_api_is_recorded_without_its_message()
    {
        using var broken = factory.WithWebHostBuilder(b => b.ConfigureTestServices(s =>
        {
            s.RemoveAll<IMealPhotoAnalyzer>();
            s.AddSingleton<IMealPhotoAnalyzer, BrokenAnalyzer>();
        }));
        var c = broken.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email = "admin@test.local", password = "AdminPass123" })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.InternalServerError, (await c.GetAsync("/api/me")).StatusCode);

        var e = await UntilAsync(await AdminAsync(), x => x.GetProperty("source").GetString() == "api");
        Assert.Equal("InvalidOperationException", e.GetProperty("kind").GetString());
        Assert.Equal("GET /api/me", e.GetProperty("location").GetString());
        Assert.Contains(e.GetProperty("frames").EnumerateArray(), f => f.GetString()!.StartsWith("AccountEndpoints.cs:"));
        Assert.DoesNotContain("Camille", e.ToString());
        Assert.DoesNotContain("72 kg", e.ToString());
    }

    [Fact]
    public async Task Old_errors_leave_and_a_flood_on_one_side_does_not_push_out_the_other()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var now = DateTimeOffset.UtcNow;
        ErrorReport Row(string source, DateTimeOffset last, bool resolved = false) =>
            new() { Fingerprint = Guid.NewGuid().ToString("N"), Source = source, Kind = "Prune", Count = 1, FirstAt = last, LastAt = last, ResolvedAt = resolved ? last : null };
        var old = Row("api", now.AddDays(-91)); var api = Row("api", now.AddDays(-80));
        var flood = Enumerable.Range(0, ErrorLogWriter.MaxPerSource + 5).Select(i => Row("web", now.AddMinutes(-i))).ToList();
        db.ErrorReports.AddRange([old, api, .. flood]);
        await db.SaveChangesAsync();
        await ErrorLogWriter.PruneAsync(db, "web", now, default);
        db.ChangeTracker.Clear();
        Assert.False(await db.ErrorReports.AnyAsync(x => x.Id == old.Id));
        Assert.True(await db.ErrorReports.AnyAsync(x => x.Id == api.Id));
        Assert.Equal(ErrorLogWriter.MaxPerSource, await db.ErrorReports.CountAsync(x => x.Source == "web"));
        await db.ErrorReports.Where(x => x.Kind == "Prune").ExecuteDeleteAsync();
    }
}
