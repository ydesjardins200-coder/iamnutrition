using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.Notifications;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// "Mes plans" (B-41): a pro writes a plan once (nutrition, training or both) and shares it with the clients they want. Each client gets
/// their own copy, and only the side they are followed for. A pro only reaches their own plans and their own clients.
/// </summary>
public static class ProPlanEndpoints
{
    private const int MaxPlans = 50;

    public sealed record SidesRequest(bool Nutrition, bool Training);
    public sealed record CreateRequest(string? Name, bool Nutrition, bool Training);
    public sealed record UpdateRequest(string? Name, string? Notes);
    /// <summary>Keep a plan already written in a client's file.</summary>
    public sealed record KeepRequest(Guid ClientId, Guid? MealPlanId, Guid? WorkoutPlanId);
    public sealed record ShareRequest(List<Guid>? ClientIds);
    public sealed record SharedClient(Guid Id, string Name);
    public sealed record Dto(Guid Id, string Name, string? Notes, Guid? MealPlanId, int MealDays, Guid? WorkoutPlanId, int TrainingDays, int Exercises,
        List<SharedClient> SharedWith, DateTimeOffset UpdatedAt);
    /// <summary>A client as the share list shows them: what they are followed for, and what they already have of this plan.</summary>
    public sealed record ShareTarget(Guid Id, string Name, bool Linked, bool Nutrition, bool Training, bool HasMeals, bool HasTraining);
    public sealed record Shared(int Count, List<string> Full, Dto Plan);

    public static void MapProPlans(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/pro/plans").WithTags("Pro").RequireAuthorization(Policies.Pro);

        g.MapGet("/", async (HttpContext http, AppDbContext db) => Results.Ok(await ListAsync(db, http.User.UserId(), null)));

        g.MapPost("/", async (CreateRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (!r.Nutrition && !r.Training) return NoSide();
            var pro = http.User.UserId();
            if (await FullAsync(db, pro)) return TooMany();
            var name = (r.Name ?? "").Trim();
            if (name.Length is 0 or > 150) return Results.Problem("Donne un nom à ton plan.", statusCode: 400);
            var now = clock.GetUtcNow();
            var p = new ProPlan { ProUserId = pro, Name = name, CreatedAt = now, UpdatedAt = now };
            db.ProPlans.Add(p);
            if (r.Nutrition) db.MealPlans.Add(EmptyMeals(p, now));
            if (r.Training) db.WorkoutPlans.Add(EmptyWeek(p, now));
            await db.SaveChangesAsync();
            return Results.Created($"/api/pro/plans/{p.Id}", await OneAsync(db, pro, p.Id));
        });

        // A plan written for one client, kept to be shared with others.
        g.MapPost("/keep", async (KeepRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var pro = http.User.UserId();
            if (!await db.Profiles.AnyAsync(f => f.Id == r.ClientId && f.ProUserId == pro && f.UserId == null)) return Results.NotFound();
            var meals = r.MealPlanId is { } m ? await db.MealPlans.AsNoTracking().Include(x => x.Items).FirstOrDefaultAsync(x => x.Id == m && x.ProfileId == r.ClientId) : null;
            var week = r.WorkoutPlanId is { } w ? await db.WorkoutPlans.AsNoTracking().Include(x => x.Items).FirstOrDefaultAsync(x => x.Id == w && x.ProfileId == r.ClientId) : null;
            if (meals is null && week is null) return Results.NotFound();
            if (await FullAsync(db, pro)) return TooMany();
            var now = clock.GetUtcNow();
            // Not the word written for that client: it was for them.
            var p = new ProPlan { ProUserId = pro, Name = (week?.Name ?? meals?.Name)!, CreatedAt = now, UpdatedAt = now };
            db.ProPlans.Add(p);
            if (meals is not null) { var c = Copy(meals, now); c.ProPlanId = p.Id; c.Notes = null; db.MealPlans.Add(c); }
            if (week is not null) { var c = Copy(week, now); c.ProPlanId = p.Id; c.Notes = null; db.WorkoutPlans.Add(c); }
            await db.SaveChangesAsync();
            return Results.Created($"/api/pro/plans/{p.Id}", await OneAsync(db, pro, p.Id));
        });

        g.MapGet("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) => await OneAsync(db, http.User.UserId(), id) is { } p ? Results.Ok(p) : Results.NotFound());

        g.MapPut("/{id:guid}", async (Guid id, UpdateRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var pro = http.User.UserId();
            var p = await db.ProPlans.FirstOrDefaultAsync(x => x.Id == id && x.ProUserId == pro);
            if (p is null) return Results.NotFound();
            if (r.Name is { } n)
            {
                if (n.Trim().Length is 0 or > 150) return Results.Problem("Nom invalide.", statusCode: 400);
                p.Name = n.Trim();
            }
            if (r.Notes is { } t)
            {
                if (t.Length > 4000) return Results.Problem("Texte trop long.", statusCode: 400);
                p.Notes = string.IsNullOrWhiteSpace(t) ? null : t.Trim();
            }
            p.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.Ok(await OneAsync(db, pro, id));
        });

        // Add the side that is missing.
        g.MapPost("/{id:guid}/sides", async (Guid id, SidesRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var pro = http.User.UserId();
            var p = await db.ProPlans.FirstOrDefaultAsync(x => x.Id == id && x.ProUserId == pro);
            if (p is null) return Results.NotFound();
            var now = clock.GetUtcNow();
            if (r.Nutrition && !await db.MealPlans.AnyAsync(m => m.ProPlanId == id)) db.MealPlans.Add(EmptyMeals(p, now));
            if (r.Training && !await db.WorkoutPlans.AnyAsync(w => w.ProPlanId == id)) db.WorkoutPlans.Add(EmptyWeek(p, now));
            p.UpdatedAt = now;
            await db.SaveChangesAsync();
            return Results.Ok(await OneAsync(db, pro, id));
        });

        // The copies already shared stay with the clients.
        g.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var pro = http.User.UserId();
            return await db.ProPlans.Where(x => x.Id == id && x.ProUserId == pro).ExecuteDeleteAsync() == 0 ? Results.NotFound() : Results.NoContent();
        });

        g.MapGet("/{id:guid}/clients", async (Guid id, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var pro = http.User.UserId();
            if (!await db.ProPlans.AnyAsync(x => x.Id == id && x.ProUserId == pro)) return Results.NotFound();
            return Results.Ok(await TargetsAsync(db, pro, id, null, clock));
        });

        g.MapPost("/{id:guid}/share", async (Guid id, ShareRequest r, HttpContext http, AppDbContext db, TimeProvider clock, Notifier notifier) =>
        {
            var pro = http.User.UserId();
            var p = await db.ProPlans.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id && x.ProUserId == pro);
            if (p is null) return Results.NotFound();
            var ids = (r.ClientIds ?? []).Distinct().ToList();
            if (ids.Count is 0 or > 100) return Results.Problem("Choisis au moins un client.", statusCode: 400);
            var meals = await db.MealPlans.AsNoTracking().Include(m => m.Items).FirstOrDefaultAsync(m => m.ProPlanId == id);
            var week = await db.WorkoutPlans.AsNoTracking().Include(w => w.Items).FirstOrDefaultAsync(w => w.ProPlanId == id);
            // A side still empty is not shared.
            if (meals?.Items.Count == 0) meals = null;
            if (week?.Items.Count == 0) week = null;
            if (meals is null && week is null) return Results.Problem("Ton plan est encore vide.", statusCode: 400);

            var now = clock.GetUtcNow();
            var targets = await TargetsAsync(db, pro, id, ids, clock);
            var full = new List<string>();
            var reached = new List<Guid>();
            foreach (var c in targets)
            {
                var giveMeals = meals is not null && c.Nutrition && !c.HasMeals;
                var giveWeek = week is not null && c.Training && !c.HasTraining;
                if (!giveMeals && !giveWeek) continue;
                if ((giveMeals && await db.MealPlans.CountAsync(x => x.ProfileId == c.Id) >= MealPlanEndpoints.MaxPlans)
                    || (giveWeek && await db.WorkoutPlans.CountAsync(x => x.ProfileId == c.Id) >= TrainingEndpoints.MaxPlans)) { full.Add(c.Name); continue; }
                if (giveMeals) { var m = Copy(meals!, now); (m.ProfileId, m.FromProPlanId, m.Name, m.Notes) = (c.Id, id, p.Name, p.Notes); db.MealPlans.Add(m); }
                if (giveWeek) { var w = Copy(week!, now); (w.ProfileId, w.FromProPlanId, w.Name, w.Notes, w.SentAt) = (c.Id, id, p.Name, p.Notes, now); db.WorkoutPlans.Add(w); }
                reached.Add(c.Id);
            }
            await db.SaveChangesAsync();
            foreach (var c in reached)
                await notifier.NotifyLinkedClientAsync(c, new PushMessage("I AM NUTRITION", "Ton professionnel t'a préparé un plan.", "/app", "pro"));
            return Results.Ok(new Shared(reached.Count, full, (await OneAsync(db, pro, id))!));
        });

        // The content, with the same editors as everywhere else. The id is the content's own.
        MealPlanEndpoints.MapPlanContent(app.MapGroup("/api/pro/plan-content/meals").WithTags("Pro").RequireAuthorization(Policies.Pro),
            async (http, db) => RouteId(http) is { } id && await db.MealPlans.AnyAsync(m => m.Id == id && db.ProPlans.Any(p => p.Id == m.ProPlanId && p.ProUserId == http.User.UserId()))
                ? new MealPlanEndpoints.PlanOwner(null, null) : null, () => Results.NotFound());
        var training = app.MapGroup("/api/pro/plan-content/training").WithTags("Pro").RequireAuthorization(Policies.Pro);
        training.MapGet("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
            await OwnsWeekAsync(http, db) && await TrainingEndpoints.LoadPlanAsync(db, id, null) is { } plan ? Results.Ok(TrainingEndpoints.ToPlan(plan, false, null)) : Results.NotFound());
        TrainingEndpoints.MapItemRoutes(training, async (http, db) => await OwnsWeekAsync(http, db) ? (null, null, null) : null, () => Results.NotFound());
    }

    internal static Guid? RouteId(HttpContext http) => Guid.TryParse(http.Request.RouteValues["id"]?.ToString(), out var id) ? id : null;

    private static async Task<bool> OwnsWeekAsync(HttpContext http, AppDbContext db)
    {
        var (id, pro) = (RouteId(http), http.User.UserId());
        return await db.WorkoutPlans.AnyAsync(w => w.Id == id && db.ProPlans.Any(p => p.Id == w.ProPlanId && p.ProUserId == pro));
    }

    private static IResult NoSide() => Results.Problem("Choisis nutrition, exercice ou les deux.", statusCode: 400);
    private static IResult TooMany() => Results.Problem($"Maximum de {MaxPlans} plans. Supprimes-en un pour en créer un autre.", statusCode: 400);
    private static Task<bool> FullAsync(AppDbContext db, Guid pro) => db.ProPlans.Where(p => p.ProUserId == pro).Skip(MaxPlans - 1).AnyAsync();

    private static MealPlan EmptyMeals(ProPlan p, DateTimeOffset now) => new() { ProPlanId = p.Id, Name = p.Name, Kind = MealPlanKind.Weekly, CreatedAt = now, UpdatedAt = now };
    private static WorkoutPlan EmptyWeek(ProPlan p, DateTimeOffset now) => new() { ProPlanId = p.Id, Name = p.Name, CreatedAt = now, UpdatedAt = now };

    private static MealPlan Copy(MealPlan m, DateTimeOffset now) => new()
    {
        Name = m.Name, Kind = m.Kind, Notes = m.Notes, CreatedAt = now, UpdatedAt = now,
        Items = [.. m.Items.Select(i => new MealPlanItem { DayIndex = i.DayIndex, Meal = i.Meal, IsSnack = i.IsSnack, Slot = i.Slot, SlotGroup = i.SlotGroup, FoodId = i.FoodId, Quantity = i.Quantity })],
    };
    internal static WorkoutPlan Copy(WorkoutPlan w, DateTimeOffset now) => new() { Name = w.Name, Notes = w.Notes, CreatedAt = now, UpdatedAt = now, Items = TrainingEndpoints.CopyItems(w) };

    private static string NameOf(string first, string? last) => last is { Length: > 0 } ? $"{first} {last}" : first;

    private static async Task<Dto?> OneAsync(AppDbContext db, Guid pro, Guid id) => (await ListAsync(db, pro, id)).FirstOrDefault();

    private static async Task<List<Dto>> ListAsync(AppDbContext db, Guid pro, Guid? only)
    {
        var plans = await db.ProPlans.AsNoTracking().Where(p => p.ProUserId == pro && (only == null || p.Id == only)).ToListAsync();
        var ids = plans.Select(p => (Guid?)p.Id).ToList();
        var meals = await db.MealPlans.AsNoTracking().Where(m => ids.Contains(m.ProPlanId))
            .Select(m => new { m.ProPlanId, m.Id, Days = m.Items.Select(i => i.DayIndex).Distinct().Count(), m.UpdatedAt }).ToListAsync();
        var weeks = await db.WorkoutPlans.AsNoTracking().Where(w => ids.Contains(w.ProPlanId))
            .Select(w => new { w.ProPlanId, w.Id, Days = w.Items.Select(i => i.DayIndex).Distinct().Count(), Exercises = w.Items.Count, w.UpdatedAt }).ToListAsync();
        var copies = await db.MealPlans.Where(m => ids.Contains(m.FromProPlanId)).Select(m => new { Plan = m.FromProPlanId, m.ProfileId })
            .Union(db.WorkoutPlans.Where(w => ids.Contains(w.FromProPlanId)).Select(w => new { Plan = w.FromProPlanId, w.ProfileId }))
            .Join(db.Profiles, c => c.ProfileId, f => f.Id, (c, f) => new { c.Plan, f.Id, f.FirstName, f.LastName }).ToListAsync();
        return [.. plans.Select(p =>
        {
            var m = meals.FirstOrDefault(x => x.ProPlanId == p.Id);
            var w = weeks.FirstOrDefault(x => x.ProPlanId == p.Id);
            var at = new[] { p.UpdatedAt, m?.UpdatedAt ?? p.UpdatedAt, w?.UpdatedAt ?? p.UpdatedAt }.Max();
            return new Dto(p.Id, p.Name, p.Notes, m?.Id, m?.Days ?? 0, w?.Id, w?.Days ?? 0, w?.Exercises ?? 0,
                [.. copies.Where(c => c.Plan == p.Id).Select(c => new SharedClient(c.Id, NameOf(c.FirstName, c.LastName))).OrderBy(c => c.Name)], at);
        }).OrderByDescending(p => p.UpdatedAt)];
    }

    /// <summary>The pro's clients for a plan. Followed for: the link, else the open invitation, else both (nothing was said yet).</summary>
    private static async Task<List<ShareTarget>> TargetsAsync(AppDbContext db, Guid pro, Guid planId, List<Guid>? only, TimeProvider clock)
    {
        var now = clock.GetUtcNow();
        var files = await db.Profiles.AsNoTracking().Where(f => f.ProUserId == pro && f.UserId == null && (only == null || only.Contains(f.Id)))
            .Select(f => new { f.Id, f.FirstName, f.LastName }).ToListAsync();
        var ids = files.Select(f => f.Id).ToList();
        var links = (await db.ProClientLinks.AsNoTracking().Where(l => ids.Contains(l.ClientProfileId) && l.RevokedAt == null)
            .Select(l => new { l.ClientProfileId, l.Nutrition, l.Training }).ToListAsync()).ToDictionary(l => l.ClientProfileId);
        var invited = (await db.ProInvitations.AsNoTracking().Where(i => ids.Contains(i.ClientProfileId) && i.AcceptedAt == null && i.ClosedAt == null && i.ExpiresAt > now)
            .OrderBy(i => i.CreatedAt).Select(i => new { i.ClientProfileId, i.Nutrition, i.Training }).ToListAsync()).GroupBy(i => i.ClientProfileId).ToDictionary(x => x.Key, x => x.Last());
        var hasMeals = (await db.MealPlans.Where(m => m.FromProPlanId == planId && m.ProfileId != null).Select(m => m.ProfileId!.Value).ToListAsync()).ToHashSet();
        var hasWeek = (await db.WorkoutPlans.Where(w => w.FromProPlanId == planId && w.ProfileId != null).Select(w => w.ProfileId!.Value).ToListAsync()).ToHashSet();
        return [.. files.Select(f =>
        {
            var (n, t) = links.TryGetValue(f.Id, out var l) ? (l.Nutrition, l.Training) : invited.TryGetValue(f.Id, out var i) ? (i.Nutrition, i.Training) : (true, true);
            return new ShareTarget(f.Id, NameOf(f.FirstName, f.LastName), l is not null, n, t, hasMeals.Contains(f.Id), hasWeek.Contains(f.Id));
        }).OrderBy(c => c.Name)];
    }
}
