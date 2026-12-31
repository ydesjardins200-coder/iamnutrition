using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Errors;

/// <summary>What broke in a browser (public, anonymous) and the admin's list of errors.</summary>
public static class ErrorEndpoints
{
    public sealed record Report(string? Kind, string? Message, string? Path, string? Stack, string? Version);
    public sealed record ErrorDto(Guid Id, string Source, string Kind, string Message, string Location, string[] Frames, string? Version, string? Browser,
        int Count, DateTimeOffset FirstAt, DateTimeOffset LastAt, bool Reopened, DateTimeOffset? ResolvedAt);
    public sealed record ResolveRequest(bool Resolved);

    public static void MapErrors(this IEndpointRouteBuilder app)
    {
        // Anonymous on purpose, and the session is not read: the log must not know who the visitor is.
        app.MapPost("/api/errors", (Report r, HttpContext http, ErrorLog errors) =>
        {
            errors.Add(ErrorEvent.FromBrowser(r.Kind, r.Message, r.Path, r.Stack, r.Version, http.Request.Headers.UserAgent));
            return Results.NoContent();
        }).WithTags("Errors").AllowAnonymous().RequireRateLimiting("errors").WithMetadata(new RequestSizeLimitAttribute(16 * 1024));

        var g = app.MapGroup("/api/admin/errors").WithTags("Admin").RequireAuthorization(Policies.Admin);
        // Process-local counters, independent of the database and free of event payloads.
        g.MapGet("/queue", (ErrorLog errors) => Results.Ok(new { errors.Pending, errors.Dropped }));
        g.MapGet("/", async (AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            var from = clock.GetUtcNow().AddDays(-ErrorLogWriter.KeepDays);
            var rows = await db.ErrorReports.AsNoTracking().Where(x => x.LastAt >= from)
                .OrderBy(x => x.ResolvedAt == null ? 0 : 1).ThenByDescending(x => x.LastAt).Take(200).ToListAsync(ct);
            return Results.Ok(rows.Select(x => new ErrorDto(x.Id, x.Source, x.Kind, x.Message, x.Location, x.Frames.Split('\n', StringSplitOptions.RemoveEmptyEntries),
                x.Version, x.Browser, x.Count, x.FirstAt, x.LastAt, x.Reopened, x.ResolvedAt)));
        });
        g.MapPut("/{id:guid}/resolved", async (Guid id, ResolveRequest r, AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            DateTimeOffset? at = r.Resolved ? clock.GetUtcNow() : null;
            var n = await db.ErrorReports.Where(x => x.Id == id)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.ResolvedAt, at).SetProperty(x => x.Reopened, false), ct);
            return n == 0 ? Results.NotFound() : Results.NoContent();
        });
    }
}
