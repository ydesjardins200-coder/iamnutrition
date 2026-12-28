using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Testimonials of the home page. The public list holds the published ones only; publishing requires the person's
/// written consent. The action log never holds the person's name.
/// </summary>
public static class TestimonialEndpoints
{
    public sealed record PublicTestimonial(Guid Id, string Name, string? Detail, string Text);
    public sealed record AdminTestimonial(Guid Id, string Name, string? Detail, string Text, bool Consent, bool IsPublished);
    public sealed record Edit(string? Name, string? Detail, string? Text, bool Consent, bool IsPublished);
    public sealed record OrderEdit(List<Guid>? Ids);
    private const int Max = 30;

    public static void MapTestimonials(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/testimonials", async (AppDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Testimonials.AsNoTracking().Where(t => t.IsPublished && t.ConsentAt != null).OrderBy(t => t.Position).Take(12)
                .Select(t => new PublicTestimonial(t.Id, t.Name, t.Detail, t.Text)).ToListAsync(ct))).AllowAnonymous().WithTags("Site");

        var g = app.MapGroup("/api/admin/testimonials").WithTags("Admin").RequireAuthorization(Policies.Content);
        g.MapGet("/", async (AppDbContext db, CancellationToken ct) =>
            Results.Ok((await db.Testimonials.AsNoTracking().OrderBy(t => t.Position).ToListAsync(ct)).Select(Row)));
        g.MapPost("/", async (Edit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (Invalid(r) is { } err) return Results.Problem(err, statusCode: 400);
            if (await db.Testimonials.CountAsync() >= Max) return Results.Problem($"{Max} témoignages au plus : supprimes-en un d'abord.", statusCode: 409);
            var t = new Testimonial { Position = (await db.Testimonials.MaxAsync(x => (int?)x.Position) ?? -1) + 1 };
            Apply(t, r, clock);
            db.Testimonials.Add(t);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "testimonial.create", "un témoignage", t.IsPublished ? "publié" : "brouillon");
            return Results.Created($"/api/admin/testimonials/{t.Id}", Row(t));
        });
        g.MapPut("/{id:guid}", async (Guid id, Edit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (Invalid(r) is { } err) return Results.Problem(err, statusCode: 400);
            var t = await db.Testimonials.FirstOrDefaultAsync(x => x.Id == id);
            if (t is null) return Results.NotFound();
            var was = t.IsPublished;
            Apply(t, r, clock);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "testimonial.edit", "un témoignage", was == t.IsPublished ? "texte" : t.IsPublished ? "publié" : "retiré du site");
            return Results.Ok(Row(t));
        });
        g.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            if (await db.Testimonials.Where(x => x.Id == id).ExecuteDeleteAsync() == 0) return Results.NotFound();
            await AdminEndpoints.AuditAsync(db, http, "testimonial.delete", "un témoignage");
            return Results.NoContent();
        });
        g.MapPut("/order", async (OrderEdit r, AppDbContext db) =>
        {
            var all = await db.Testimonials.OrderBy(t => t.Position).ToListAsync();
            var ordered = (r.Ids ?? []).Select(i => all.FirstOrDefault(t => t.Id == i)).OfType<Testimonial>().Distinct().ToList();
            ordered.AddRange(all.Except(ordered));
            for (var i = 0; i < ordered.Count; i++) ordered[i].Position = i;
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    private static AdminTestimonial Row(Testimonial t) => new(t.Id, t.Name, t.Detail, t.Text, t.ConsentAt is not null, t.IsPublished);

    private static void Apply(Testimonial t, Edit r, TimeProvider clock)
    {
        var now = clock.GetUtcNow();
        t.Name = r.Name!.Trim(); t.Detail = string.IsNullOrWhiteSpace(r.Detail) ? null : r.Detail.Trim(); t.Text = r.Text!.Trim();
        t.ConsentAt = r.Consent ? t.ConsentAt ?? now : null;
        t.IsPublished = r.IsPublished; t.UpdatedAt = now;
    }

    private static string? Invalid(Edit r)
    {
        if ((r.Name ?? "").Trim().Length is < 2 or > 60) return "Nom : de 2 à 60 caractères.";
        if (r.Detail?.Trim().Length > 80) return "Précision : 80 caractères au plus.";
        if ((r.Text ?? "").Trim().Length is < 10 or > 500) return "Témoignage : de 10 à 500 caractères.";
        if (r.IsPublished && !r.Consent) return "Confirme l'accord écrit de la personne avant de publier.";
        return null;
    }
}
