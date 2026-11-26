using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Photos uploaded in the admin, kept in Postgres (a few hundred small webp/jpeg files). The browser resizes and
/// compresses before sending; the API only checks the format and size. The raw body (Content-Type image/webp or
/// image/jpeg) needs a CORS preflight, so another site cannot post one with the admin's cookie.
/// Can move to object storage (R2) later: only the URL in ImageUrl changes.
/// </summary>
public static class ImageEndpoints
{
    public const string Prefix = "/api/images/";
    public const int MaxBytes = 1_500_000;

    public static void MapImages(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/admin/content/images", async (HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var type = http.Request.ContentType?.Split(';')[0].Trim().ToLowerInvariant();
            if (type is not ("image/webp" or "image/jpeg")) return Results.Problem("Format accepté : webp ou jpeg.", statusCode: 415);
            if (http.Request.ContentLength is > MaxBytes) return Results.Problem("Photo trop lourde (1,5 Mo au plus).", statusCode: 413);
            using var ms = new MemoryStream();
            await http.Request.Body.CopyToAsync(ms);
            if (ms.Length is 0 or > MaxBytes) return Results.Problem("Photo trop lourde (1,5 Mo au plus).", statusCode: 413);
            var data = ms.ToArray();
            if (!Matches(data, type)) return Results.Problem("Ce fichier n'est pas une image valide.", statusCode: 415);
            var img = new StoredImage { ContentType = type, Data = data, CreatedAt = clock.GetUtcNow() };
            db.Images.Add(img);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "image.upload", $"{data.Length / 1024} Ko");
            return Results.Created($"{Prefix}{img.Id:N}", new { url = $"{Prefix}{img.Id:N}" });
        }).RequireAuthorization(Policies.Content).WithTags("Admin");

        // Public (recipe and food photos are shown to every member); an id never gets another image: cached a year.
        app.MapGet("/api/images/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var img = await db.Images.AsNoTracking().Where(i => i.Id == id).Select(i => new { i.ContentType, i.Data }).FirstOrDefaultAsync(ct);
            if (img is null) return Results.NotFound();
            http.Response.Headers.CacheControl = "public, max-age=31536000, immutable";
            return Results.File(img.Data, img.ContentType);
        }).AllowAnonymous().WithTags("Images");
    }

    /// <summary>Magic bytes: RIFF....WEBP, or JPEG FF D8 FF.</summary>
    private static bool Matches(byte[] d, string type) => type == "image/webp"
        ? d.Length > 12 && d[0] == 'R' && d[1] == 'I' && d[2] == 'F' && d[3] == 'F' && d[8] == 'W' && d[9] == 'E' && d[10] == 'B' && d[11] == 'P'
        : d.Length > 3 && d[0] == 0xFF && d[1] == 0xD8 && d[2] == 0xFF;
}
