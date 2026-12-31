using System.Security.Cryptography;
using System.Text;
using System.Threading.Channels;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Errors;

/// <summary>One occurrence, already cleaned: nothing in it says who it happened to.</summary>
public sealed record ErrorEvent(string Source, string Kind, string Message, string Location, string Frames, string? Version, string? Browser, string Fingerprint)
{
    public const string Web = "web", Api = "api";

    /// <summary>A crash in a visitor's browser.</summary>
    public static ErrorEvent FromBrowser(string? kind, string? message, string? path, string? stack, string? version, string? userAgent)
    {
        var frames = ErrorScrubber.Frames(stack);
        string k = ErrorScrubber.Kind(kind), m = ErrorScrubber.Message(message), p = ErrorScrubber.Path(path);
        // Line and column change at every release: only the page's own file tells two errors apart.
        var file = frames.Select(f => f[..f.IndexOf(':')]).FirstOrDefault(f => f.StartsWith("app/", StringComparison.Ordinal)) ?? "";
        return new(Web, k, m, p, string.Join('\n', frames), ErrorScrubber.Version(version), ErrorScrubber.Browser(userAgent), Print(Web, k, m, p, file));
    }

    /// <summary>
    /// An exception on the server. Its message is NOT kept: it can quote what a member typed. Its type, the database's
    /// or Stripe's own code, the route and the lines of our code are enough to find it.
    /// </summary>
    public static ErrorEvent FromException(Exception e, string location, string? version)
    {
        var root = e.GetBaseException();
        var kind = root == e || root.GetType() == e.GetType() ? e.GetType().Name : $"{e.GetType().Name} › {root.GetType().Name}";
        var code = root switch
        {
            Npgsql.PostgresException pg => $"Postgres {pg.SqlState}{(pg.ConstraintName is { } c ? $" ({c})" : "")}",
            Stripe.StripeException s => $"Stripe {(int)s.HttpStatusCode}{(s.StripeError?.Code is { } c ? $" ({c})" : "")}",
            HttpRequestException { StatusCode: { } h } => $"HTTP {(int)h}",
            _ => "",
        };
        var frames = OurLines(root).Concat(root == e ? [] : OurLines(e)).Distinct().Take(ErrorScrubber.MaxFrames).ToList();
        var file = frames.Count > 0 ? frames[0].Split(':')[0] : "";
        return new(Api, Cut(kind, 120), Cut(code, ErrorScrubber.MaxMessage), Cut(location, ErrorScrubber.MaxPath), string.Join('\n', frames), version, null, Print(Api, kind, code, location, file));
    }

    /// <summary>"AdminEndpoints.cs:132", from the lines of the stack that are in our own code.</summary>
    private static IEnumerable<string> OurLines(Exception e)
    {
        foreach (var f in new System.Diagnostics.StackTrace(e, fNeedFileInfo: true).GetFrames())
        {
            var type = f.GetMethod()?.DeclaringType;
            if (type?.FullName?.StartsWith("IamNutrition.", StringComparison.Ordinal) != true) continue;
            var file = f.GetFileName();
            while (type.DeclaringType is { } outer) type = outer;
            yield return file is null ? $"{type.Name}:0" : $"{Path.GetFileName(file.Replace('\\', '/'))}:{f.GetFileLineNumber()}";
        }
    }

    private static string Cut(string s, int max) => s.Length > max ? s[..max] : s;
    private static string Print(params string[] parts) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join('\u001f', parts))))[..32];
}

/// <summary>
/// Entry point: never throws, never waits. What it receives is written to the database a moment later, so that an
/// error page is not slower because the database is the thing that is failing.
/// </summary>
public sealed class ErrorLog
{
    private readonly Channel<ErrorEvent> _queue = Channel.CreateBounded<ErrorEvent>(new BoundedChannelOptions(200) { FullMode = BoundedChannelFullMode.Wait, SingleReader = true });
    internal ChannelReader<ErrorEvent> Reader => _queue.Reader;

    /// <summary>The commit Railway deployed.</summary>
    public string? Version { get; } = ErrorScrubber.Version(Environment.GetEnvironmentVariable("RAILWAY_GIT_COMMIT_SHA"));

    private long _dropped;
    public long Dropped => Interlocked.Read(ref _dropped);
    public int Pending => _queue.Reader.Count;

    public void Add(ErrorEvent e)
    {
        // Wait mode makes TryWrite report a full channel. Producers never wait for a slot.
        if (!_queue.Writer.TryWrite(e)) Interlocked.Increment(ref _dropped);
    }
    public void Add(Exception e, string location)
    {
        try { Add(ErrorEvent.FromException(e, location, Version)); } catch { /* the log never makes things worse */ }
    }
}

/// <summary>Records the exceptions nobody caught; the answer to the visitor stays the usual one.</summary>
public sealed class ErrorLogHandler(ErrorLog errors) : IExceptionHandler
{
    public ValueTask<bool> TryHandleAsync(HttpContext http, Exception e, CancellationToken ct)
    {
        // Not ours: a visitor who left, or a request that could not be read (4xx).
        if (e is not (OperationCanceledException or BadHttpRequestException))
        {
            var route = (http.Features.Get<IExceptionHandlerFeature>()?.Endpoint as RouteEndpoint)?.RoutePattern.RawText;
            errors.Add(e, $"{http.Request.Method} {(route is null ? ErrorScrubber.Path(http.Request.Path) : "/" + route.Trim('/'))}");
        }
        return ValueTask.FromResult(false);
    }
}

/// <summary>Writes the queue: one row per distinct error, with a counter.</summary>
public sealed class ErrorLogWriter(ErrorLog errors, IServiceScopeFactory scopes, TimeProvider clock, ILogger<ErrorLogWriter> log) : BackgroundService
{
    /// <summary>Kept for 90 days after the last time, and at most this many per source (a flood on one side cannot push out the other).</summary>
    public const int KeepDays = 90, MaxPerSource = 300;

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        long reported = 0;
        await foreach (var e in errors.Reader.ReadAllAsync(stoppingToken))
        {
            var dropped = errors.Dropped;
            if (dropped > reported)
            {
                log.LogWarning("Journal saturé : {Lost} événements écartés, {Total} depuis le démarrage", dropped - reported, dropped);
                reported = dropped;
            }
            try
            {
                using var scope = scopes.CreateScope();
                await SaveAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(), e, clock.GetUtcNow(), stoppingToken);
            }
            catch (Exception x) when (x is not OperationCanceledException) { log.LogWarning("Journal des erreurs : écriture impossible ({Error})", x.GetType().Name); }
        }
    }

    internal static async Task SaveAsync(AppDbContext db, ErrorEvent e, DateTimeOffset now, CancellationToken ct)
    {
        // An error marked as fixed that comes back opens again, and says so.
        var count = (await db.Database.SqlQuery<int>($"""
            INSERT INTO "ErrorReports" ("Id", "Fingerprint", "Source", "Kind", "Message", "Location", "Frames", "Version", "Browser", "Count", "FirstAt", "LastAt", "ResolvedAt", "Reopened")
            VALUES ({Guid.NewGuid()}, {e.Fingerprint}, {e.Source}, {e.Kind}, {e.Message}, {e.Location}, {e.Frames}, {e.Version}, {e.Browser}, 1, {now}, {now}, NULL, FALSE)
            ON CONFLICT ("Fingerprint") DO UPDATE SET
                "Count" = "ErrorReports"."Count" + 1, "LastAt" = EXCLUDED."LastAt", "Frames" = EXCLUDED."Frames", "Version" = EXCLUDED."Version", "Browser" = EXCLUDED."Browser",
                "Reopened" = "ErrorReports"."Reopened" OR "ErrorReports"."ResolvedAt" IS NOT NULL, "ResolvedAt" = NULL
            RETURNING "Count" AS "Value"
            """).ToListAsync(ct))[0];
        if (count == 1) await PruneAsync(db, e.Source, now, ct);
    }

    public static async Task PruneAsync(AppDbContext db, string source, DateTimeOffset now, CancellationToken ct)
    {
        await db.ErrorReports.Where(x => x.LastAt < now.AddDays(-KeepDays)).ExecuteDeleteAsync(ct);
        var extra = await db.ErrorReports.Where(x => x.Source == source)
            .OrderBy(x => x.ResolvedAt == null ? 0 : 1).ThenByDescending(x => x.LastAt).Skip(MaxPerSource).Select(x => x.Id).ToListAsync(ct);
        if (extra.Count > 0) await db.ErrorReports.Where(x => extra.Contains(x.Id)).ExecuteDeleteAsync(ct);
    }
}
