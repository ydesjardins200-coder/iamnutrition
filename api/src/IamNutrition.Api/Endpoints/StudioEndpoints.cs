using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

// Editorial review is advisory. Only the existing editors can publish. An audit event
// refers to one saved revision, never to a future edit or to a member's personal plan.
internal static class StudioEndpoints
{
    public sealed record Review(string Version, string Action, bool Checked = false, string? Reason = null);
    public sealed record Copy(string? Name);
    private sealed record Card(Guid Id, string Kind, string Name, string Goal, string Summary, string? Author,
        string? Image, int Days, int Required, int Count, bool Mine, bool Published, DateTimeOffset UpdatedAt)
    {
        public string Version => $"{Kind}/{Id:N}/{UpdatedAt.UtcDateTime.Ticks}";
        public string? Reason { get; init; }
        public string State { get; init; } = "draft";
    }

    internal static void MapStudio(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/admin/studio").WithTags("Admin").RequireAuthorization(Policies.Content);
        g.MapGet("/", async (HttpContext http, AppDbContext db) =>
        {
            var cards = await Cards(db, http, null);
            var keys = cards.Select(c => c.Version).ToArray();
            var events = await db.AdminAudit.AsNoTracking()
                .Where(e => keys.Contains(e.Target) && e.Action.StartsWith("studio."))
                .OrderByDescending(e => e.At).Select(e => new { e.Action, e.Target, e.Details }).ToListAsync();
            var latest = events.GroupBy(e => e.Target).ToDictionary(x => x.Key, x => x.First());
            return Results.Ok(cards.OrderByDescending(c => c.UpdatedAt).Select(c => c with
            {
                State = c.Published ? "published" : State(latest.GetValueOrDefault(c.Version)?.Action),
                Reason = !c.Published && latest.GetValueOrDefault(c.Version) is { Action: "studio.changes" } evt ? evt.Details : null
            }));
        });

        g.MapPost("/{id:guid}/review", async (Guid id, Review r, HttpContext http, AppDbContext db) =>
        {
            if (r.Action is not ("review" or "approved" or "changes")) return Results.BadRequest();
            if (r.Action != "review" && !http.User.IsInRole(Roles.Admin)) return Results.Forbid();
            var card = (await Cards(db, http, id)).FirstOrDefault(c => c.Version == r.Version);
            if (card is null || card.Published) return Results.Conflict();
            var last = await db.AdminAudit.Where(e => e.Target == card.Version && e.Action.StartsWith("studio."))
                .OrderByDescending(e => e.At).Select(e => e.Action).FirstOrDefaultAsync();
            var state = State(last);
            if (r.Action == "review" ? state is not ("draft" or "changes") : state != "review") return Results.Conflict();
            if (card.Days < card.Required || string.IsNullOrWhiteSpace(card.Summary)) return Results.BadRequest();
            if (r.Action == "changes" && r.Reason is not ("content" or "dose" or "photo" or "author")) return Results.BadRequest();
            if (r.Action == "approved" && !r.Checked) return Results.BadRequest();
            await AdminEndpoints.AuditAsync(db, http, "studio." + r.Action, card.Version,
                r.Action == "approved" ? "contenu et qualifications de l'auteur vérifiés" : r.Action == "changes" ? r.Reason : null);
            return Results.NoContent();
        });

        g.MapPost("/sport/{id:guid}/copy", async (Guid id, Copy r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length > 150) return Results.BadRequest();
            var t = await db.WorkoutTemplates.AsNoTracking().Include(x => x.Plan).ThenInclude(p => p!.Items)
                .FirstOrDefaultAsync(x => x.Id == id);
            if (t?.Plan is not { } source) return Results.NotFound();
            var now = clock.GetUtcNow();
            var plan = new WorkoutPlan { Name = r.Name.Trim(), Notes = source.Notes, CreatedAt = now, UpdatedAt = now,
                Items = TrainingEndpoints.CopyItems(source) };
            db.WorkoutTemplates.Add(new WorkoutTemplate
            {
                Id = plan.Id, Plan = plan, Goal = t.Goal, Level = t.Level, Place = t.Place, Weeks = t.Weeks,
                Summary = t.Summary, Description = t.Description, IsFree = t.IsFree, AuthorName = t.AuthorName,
                ImageUrl = t.ImageUrl, IsPublished = false, CreatedByUserId = http.User.UserId(),
                SortOrder = await db.WorkoutTemplates.CountAsync()
            });
            // AuditAsync saves the entire graph and its audit row in one SaveChanges.
            await AdminEndpoints.AuditAsync(db, http, "studio.copy", plan.Name, Source(source.Name));
            return Results.Ok(new { plan.Id });
        });

        g.MapPost("/food/{id:guid}/copy", async (Guid id, Copy r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length > 150) return Results.BadRequest();
            var t = await db.MealPlanTemplates.AsNoTracking().Include(x => x.Plan).ThenInclude(p => p!.Items)
                .FirstOrDefaultAsync(x => x.Id == id);
            if (t?.Plan is not { } source) return Results.NotFound();
            var now = clock.GetUtcNow();
            var plan = new MealPlan { Name = r.Name.Trim(), Notes = source.Notes, Kind = source.Kind, CreatedAt = now, UpdatedAt = now };
            plan.Items = source.Items.Select(i => new MealPlanItem
            {
                MealPlanId = plan.Id, DayIndex = i.DayIndex, Meal = i.Meal, IsSnack = i.IsSnack,
                Slot = i.Slot, SlotGroup = i.SlotGroup, FoodId = i.FoodId, Quantity = i.Quantity
            }).ToList();
            db.MealPlanTemplates.Add(new MealPlanTemplate
            {
                Id = plan.Id, Plan = plan, Goal = t.Goal, Summary = t.Summary, Description = t.Description,
                KcalAdjustmentPct = t.KcalAdjustmentPct, ProteinPct = t.ProteinPct, CarbPct = t.CarbPct, FatPct = t.FatPct,
                ImageUrl = t.ImageUrl, IsPublished = false, CreatedByUserId = http.User.UserId(),
                SortOrder = await db.MealPlanTemplates.CountAsync()
            });
            await AdminEndpoints.AuditAsync(db, http, "studio.copy", plan.Name, Source(source.Name));
            return Results.Ok(new { plan.Id });
        });
    }

    private static string Source(string name) => $"copie de « {name} »";

    /// <summary>
    /// For the action log: a review is kept against one version ("sport/{id}/{ticks}"), which says nothing to a reader. Gives the plan's name.
    /// </summary>
    internal static async Task<Dictionary<string, string>> NamesAsync(AppDbContext db, IEnumerable<string> targets, CancellationToken ct)
    {
        var ids = targets.Distinct().Select(t => (Target: t, Parts: t.Split('/')))
            .Where(x => x.Parts.Length == 3 && Guid.TryParse(x.Parts[1], out _)).ToDictionary(x => x.Target, x => Guid.Parse(x.Parts[1]));
        if (ids.Count == 0) return [];
        var wanted = ids.Values.Distinct().ToList();
        var names = await db.WorkoutTemplates.Where(t => wanted.Contains(t.Id)).Select(t => new { t.Id, t.Plan!.Name })
            .Concat(db.MealPlanTemplates.Where(t => wanted.Contains(t.Id)).Select(t => new { t.Id, t.Plan!.Name })).ToDictionaryAsync(x => x.Id, x => x.Name, ct);
        return ids.ToDictionary(x => x.Key, x => names.GetValueOrDefault(x.Value) ?? "un modèle supprimé");
    }

    private static string State(string? action) => action switch
    {
        "studio.review" => "review", "studio.changes" => "changes", "studio.approved" => "approved", _ => "draft"
    };

    private static async Task<List<Card>> Cards(AppDbContext db, HttpContext http, Guid? id)
    {
        var user = http.User.UserId();
        var cards = await db.WorkoutTemplates.AsNoTracking().Where(t => id == null || t.Id == id)
            .Select(t => new Card(t.Id, "sport", t.Plan!.Name, t.Goal.ToString(), t.Summary, t.AuthorName, t.ImageUrl,
                t.Plan!.Items.Select(i => i.DayIndex).Distinct().Count(), 1, t.Plan!.Items.Count,
                t.CreatedByUserId == user, t.IsPublished, t.Plan!.UpdatedAt)).ToListAsync();
        // The content role writes meal templates too (PlanTemplateEndpoints): the same people see both here.
        cards.AddRange(await db.MealPlanTemplates.AsNoTracking().Where(t => id == null || t.Id == id)
            .Select(t => new Card(t.Id, "food", t.Plan!.Name, t.Goal.ToString(), t.Summary, null, t.ImageUrl,
                t.Plan!.Items.Select(i => i.DayIndex).Distinct().Count(), t.Plan!.Kind == MealPlanKind.Weekly ? 7 : 1,
                t.Plan!.Items.Count, t.CreatedByUserId == user, t.IsPublished, t.Plan!.UpdatedAt)).ToListAsync());
        return cards;
    }
}
