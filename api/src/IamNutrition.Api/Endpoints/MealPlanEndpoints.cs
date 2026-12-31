using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Meal plans (Premium). Same structure as Dominic's Excel ("PLAN ALIMENTAIRE"):
/// 7 days (or 1 for a single-day plan) × 3 meals; each meal has 6 typed rows (A, A, Q, I, I, I)
/// followed by 3 snack rows (A, Q, I). A = protein, Q = fat/dairy, I = carbs.
/// A slot only accepts a food of its group.
/// </summary>
public static class MealPlanEndpoints
{
    public static readonly FoodGroup[] MainSlots = [FoodGroup.Protein, FoodGroup.Protein, FoodGroup.Fat, FoodGroup.Carb, FoodGroup.Carb, FoodGroup.Carb];
    public static readonly FoodGroup[] SnackSlots = [FoodGroup.Protein, FoodGroup.Fat, FoodGroup.Carb];
    public static readonly MealType[] PlanMeals = [MealType.Breakfast, MealType.Lunch, MealType.Dinner];
    internal const int MaxPlans = 10;

    public sealed record CreatePlanRequest(string? Name, MealPlanKind Kind);
    public sealed record UpdatePlanRequest(string? Name, string? Notes);
    public sealed record SlotRequest(int DayIndex, MealType Meal, bool IsSnack, int Slot, int? FoodId, double? Quantity);
    public sealed record CopyDayRequest(int FromDay, List<int> ToDays);
    public sealed record ToJournalRequest(int DayIndex, DateOnly Date);

    public sealed record PlanSummary(Guid Id, string Name, MealPlanKind Kind, int FilledSlots, DateTimeOffset UpdatedAt);
    public sealed record SlotDto(int Slot, FoodGroup Group, FoodEndpoints.FoodDto? Food, double? Quantity, NutrientTotals? Nutrients);
    public sealed record MealBlockDto(MealType Meal, List<SlotDto> Slots, List<SlotDto> Snacks, NutrientTotals Totals);
    public sealed record PlanDayDto(int DayIndex, List<MealBlockDto> Meals, NutrientTotals Totals);
    public sealed record PlanDto(Guid Id, string Name, MealPlanKind Kind, string? Notes, List<PlanDayDto> Days, NutritionTargets? Targets, DateTimeOffset UpdatedAt);
    public sealed record GroceryItem(FoodEndpoints.FoodDto Food, double TotalQuantity, int Times);
    public sealed record GroceryGroup(FoodGroup Group, List<GroceryItem> Items);

    public static void MapMealPlans(this IEndpointRouteBuilder app)
    {
        // Member's own plans (Premium).
        var own = app.MapGroup("/api/meal-plans").WithTags("Meal plans").RequireAuthorization(Features.Policy(Features.MealPlans));
        MapPlanRoutes(own, (http, db) => TrackingEndpoints.ProfileAsync(db, http), NoProfile, journal: true);

        // Plans of a pro's client (same routes under /api/pro/clients/{clientId}).
        var pro = app.MapGroup("/api/pro/clients/{clientId:guid}/meal-plans").WithTags("Pro").RequireAuthorization(Policies.Pro);
        MapPlanRoutes(pro, (http, db) => ProEndpoints.ClientAsync(db, http), () => Results.NotFound(), journal: false, notifyClient: true);
    }

    /// <summary>
    /// The plans the member can follow (shown as "prévu" in the journal and on Aujourd'hui): their own while meal plans are open to them
    /// (Premium), and those of a pro they are linked to for nutrition (Premium too). A pro's plan stays the pro's: read live, what the pro
    /// changes shows right away, and it is gone as soon as the link or Premium ends. Nothing is erased: it all comes back with Premium.
    /// </summary>
    internal static async Task<IQueryable<MealPlan>> FollowableAsync(AppDbContext db, HttpContext http, Profile p, FeatureStore features, TimeProvider clock)
    {
        var own = await features.CanAsync(http.User, Features.MealPlans, clock) || await features.CanAsync(http.User, Features.PlanTemplates, clock);
        var pros = await features.CanAsync(http.User, Features.ProPlans, clock);
        return db.MealPlans.Where(m => (own && m.ProfileId == p.Id)
            || (pros && db.ProClientLinks.Any(l => l.UserId == p.UserId && l.RevokedAt == null && l.Nutrition && l.ClientProfileId == m.ProfileId)));
    }

    /// <summary>Who owns the plans of a route group: a profile (member or pro's client), or nobody (template content).</summary>
    internal sealed record PlanOwner(Guid? ProfileId, Profile? Profile);

    private static void MapPlanRoutes(RouteGroupBuilder g, Func<HttpContext, AppDbContext, Task<Profile?>> resolve, Func<IResult> missing, bool journal, bool notifyClient = false)
    {
        g.MapGet("/", async (HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await resolve(http, db);
            if (p is null) return missing();
            var list = await db.MealPlans.AsNoTracking().Where(x => x.ProfileId == p.Id).OrderByDescending(x => x.UpdatedAt)
                .Select(x => new PlanSummary(x.Id, x.Name, x.Kind, x.Items.Count, x.UpdatedAt)).ToListAsync();
            if (!journal || list.Count == 0) return Results.Ok(list);
            // Only member-owned plans. A reusable personal plan has no expiry of its own.
            var ids = list.Select(x => x.Id).ToArray();
            var programs = await db.PlanPrograms.AsNoTracking()
                .Where(x => x.ProfileId == p.Id && x.MealPlanId != null && ids.Contains(x.MealPlanId.Value))
                .Select(x => new { x.MealPlanId, x.StartDate, x.EndDate, x.EndedAt })
                .ToListAsync();
            // Quebec's day: in the evening, UTC would already call a program finished on its last day.
            var today = RecapEndpoints.TodayInQuebec(clock);
            return Results.Ok(list.Select(plan =>
            {
                var run = programs.Where(x => x.MealPlanId == plan.Id)
                    .OrderByDescending(x => x.EndedAt == null).ThenByDescending(x => x.StartDate).FirstOrDefault();
                var followed = p.FollowedPlanId == plan.Id;
                // Followed again in the journal after its program was stopped: that old program says nothing about today.
                if (followed && run?.EndedAt != null) run = null;
                return new
                {
                    plan.Id, plan.Name, plan.Kind, plan.FilledSlots, plan.UpdatedAt,
                    Followed = followed,
                    ProgramEnd = run?.EndDate,
                    Finished = run != null && today > run.EndDate,
                    Stopped = run?.EndedAt != null && RecapEndpoints.FirstDay(run.EndedAt.Value) <= run.EndDate
                };
            }).ToArray());
        });

        g.MapPost("/", async (CreatePlanRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock, IamNutrition.Api.Notifications.Notifier notifier) =>
        {
            var p = await resolve(http, db);
            if (p is null) return missing();
            if (await db.MealPlans.CountAsync(x => x.ProfileId == p.Id) >= MaxPlans) return Results.Problem($"Maximum de {MaxPlans} plans.", statusCode: 400);
            var name = string.IsNullOrWhiteSpace(r.Name) ? (r.Kind == MealPlanKind.Weekly ? "Ma semaine" : "Ma journée") : r.Name.Trim();
            if (name.Length > 150) return Results.Problem("Nom trop long.", statusCode: 400);
            var plan = new MealPlan { ProfileId = p.Id, Name = name, Kind = r.Kind, CreatedAt = clock.GetUtcNow(), UpdatedAt = clock.GetUtcNow() };
            db.MealPlans.Add(plan);
            await db.SaveChangesAsync();
            if (notifyClient)
                await notifier.NotifyLinkedClientAsync(p.Id, new IamNutrition.Api.Notifications.PushMessage("I AM NUTRITION", "Ton professionnel t'a partagé un nouveau plan de repas.", "/app/plans", "pro"));
            return Results.Created($"{http.Request.Path}/{plan.Id}", ToDto(plan, NutritionEndpoints.TargetsFor(p, engine, clock)));
        });

        g.MapPut("/{id:guid}", async (Guid id, UpdatePlanRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await resolve(http, db);
            if (p is null) return missing();
            var plan = await db.MealPlans.FirstOrDefaultAsync(x => x.Id == id && x.ProfileId == p.Id);
            if (plan is null) return Results.NotFound();
            if (r.Name is { } n)
            {
                if (string.IsNullOrWhiteSpace(n) || n.Trim().Length > 150) return Results.Problem("Nom invalide.", statusCode: 400);
                plan.Name = n.Trim();
            }
            if (r.Notes is { } notes)
            {
                if (notes.Length > 4000) return Results.Problem("Notes trop longues.", statusCode: 400);
                plan.Notes = notes;
            }
            plan.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        g.MapDelete("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var p = await resolve(http, db);
            if (p is null) return missing();
            var n = await db.MealPlans.Where(x => x.Id == id && x.ProfileId == p.Id).ExecuteDeleteAsync();
            if (n == 0) return Results.NotFound();
            // Nobody follows it any more: the member themselves, or the client it was prepared for.
            await db.Profiles.Where(x => x.FollowedPlanId == id).ExecuteUpdateAsync(s => s.SetProperty(x => x.FollowedPlanId, (Guid?)null));
            return Results.NoContent();
        });

        MapPlanContent(g, async (http, db) => await resolve(http, db) is { } p ? new PlanOwner(p.Id, p) : null, missing);

        if (!journal) return;

        // Copy one day of the plan into the journal (snack rows go to "Collations").
        g.MapPost("/{id:guid}/to-journal", async (Guid id, ToJournalRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            var p = await resolve(http, db);
            if (p is null) return missing();
            var plan = await LoadAsync(db, p.Id, id);
            if (plan is null) return Results.NotFound();
            return await CopyToJournalAsync(db, plan, p.Id, r, clock);
        });
    }

    /// <summary>Content routes shared by members' plans, clients' plans and template content: read, fill slots, copy a day, grocery list.</summary>
    internal static void MapPlanContent(RouteGroupBuilder g, Func<HttpContext, AppDbContext, Task<PlanOwner?>> owner, Func<IResult> missing)
    {
        static NutritionTargets? Targets(PlanOwner o, MealPlan? plan, NutritionEngine engine, TimeProvider clock) =>
            o.Profile is { } p ? WithPlanTargets(NutritionEndpoints.TargetsFor(p, engine, clock), plan) : null;

        g.MapGet("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var o = await owner(http, db);
            if (o is null) return missing();
            var plan = await LoadAsync(db, o.ProfileId, id);
            return plan is null ? Results.NotFound() : Results.Ok(ToDto(plan, Targets(o, plan, engine, clock)));
        });

        // Fill or clear one slot (FoodId null = clear). Returns the whole plan (small, keeps totals in sync).
        g.MapPut("/{id:guid}/slots", async (Guid id, SlotRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var o = await owner(http, db);
            if (o is null) return missing();
            var plan = await db.MealPlans.Include(x => x.Items).FirstOrDefaultAsync(x => x.Id == id && x.ProfileId == o.ProfileId);
            if (plan is null) return Results.NotFound();
            if (SlotError(plan, r.DayIndex, r.Meal, r.IsSnack, r.Slot) is { } err) return Results.Problem(err, statusCode: 400);
            var group = (r.IsSnack ? SnackSlots : MainSlots)[r.Slot];
            var existing = plan.Items.FirstOrDefault(i => i.DayIndex == r.DayIndex && i.Meal == r.Meal && i.IsSnack == r.IsSnack && i.Slot == r.Slot);
            if (r.FoodId is null)
            {
                if (existing is not null) db.MealPlanItems.Remove(existing);
            }
            else
            {
                if (r.Quantity is not ({ } q and > 0 and <= 5000)) return Results.Problem("Quantité invalide.", statusCode: 400);
                var food = await db.Foods.AsNoTracking().Visible(o.ProfileId).FirstOrDefaultAsync(f => f.Id == r.FoodId);
                if (food is null) return Results.Problem("Aliment introuvable.", statusCode: 400);
                if (food.Group != group) return Results.Problem($"Cette case attend un aliment du groupe {GroupLabel(group)}.", statusCode: 400);
                if (existing is null)
                    db.MealPlanItems.Add(new MealPlanItem { MealPlanId = plan.Id, DayIndex = r.DayIndex, Meal = r.Meal, IsSnack = r.IsSnack, Slot = r.Slot, SlotGroup = group, FoodId = food.Id, Quantity = q });
                else { existing.FoodId = food.Id; existing.Quantity = q; }
            }
            plan.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            var fresh = await LoadAsync(db, o.ProfileId, id);
            return Results.Ok(ToDto(fresh!, Targets(o, fresh, engine, clock)));
        });

        // Copy a whole day onto other days (replaces their content).
        g.MapPost("/{id:guid}/copy-day", async (Guid id, CopyDayRequest r, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock) =>
        {
            var o = await owner(http, db);
            if (o is null) return missing();
            var plan = await db.MealPlans.Include(x => x.Items).FirstOrDefaultAsync(x => x.Id == id && x.ProfileId == o.ProfileId);
            if (plan is null) return Results.NotFound();
            var days = DayCount(plan);
            var targets = (r.ToDays ?? []).Distinct().Where(d => d != r.FromDay).ToList();
            if (r.FromDay < 0 || r.FromDay >= days || targets.Count == 0 || targets.Any(d => d < 0 || d >= days))
                return Results.Problem("Jours invalides.", statusCode: 400);
            var source = plan.Items.Where(i => i.DayIndex == r.FromDay).ToList();
            db.MealPlanItems.RemoveRange(plan.Items.Where(i => targets.Contains(i.DayIndex)));
            foreach (var d in targets)
                db.MealPlanItems.AddRange(source.Select(i => new MealPlanItem
                {
                    MealPlanId = plan.Id, DayIndex = d, Meal = i.Meal, IsSnack = i.IsSnack, Slot = i.Slot, SlotGroup = i.SlotGroup, FoodId = i.FoodId, Quantity = i.Quantity,
                }));
            plan.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            var fresh = await LoadAsync(db, o.ProfileId, id);
            return Results.Ok(ToDto(fresh!, Targets(o, fresh, engine, clock)));
        });

        // Grocery list: total quantity per food over the whole plan, grouped A / Q / I.
        g.MapGet("/{id:guid}/grocery", async (Guid id, HttpContext http, AppDbContext db) =>
        {
            var o = await owner(http, db);
            if (o is null) return missing();
            var plan = await LoadAsync(db, o.ProfileId, id);
            if (plan is null) return Results.NotFound();
            return Results.Ok(Grocery(plan));
        });
    }

    /// <summary>A plan started from a template keeps the template's targets (calories and macros) instead of the profile's.</summary>
    internal static NutritionTargets? WithPlanTargets(NutritionTargets? t, MealPlan? plan)
    {
        if (t is null || plan?.TargetKcal is not { } kcal) return t;
        var p = plan.TargetProteinG ?? t.ProteinRefG;
        var c = plan.TargetCarbG ?? t.CarbG.Mid;
        var f = plan.TargetFatG ?? t.FatG.Mid;
        return t with { TargetKcal = kcal, ProteinG = new IamNutrition.Core.Nutrition.Range(p, p), ProteinRefG = p, CarbG = new IamNutrition.Core.Nutrition.Range(c, c), FatG = new IamNutrition.Core.Nutrition.Range(f, f) };
    }

    internal static List<GroceryGroup> Grocery(MealPlan plan) =>
        new[] { FoodGroup.Protein, FoodGroup.Fat, FoodGroup.Carb }.Select(gr => new GroceryGroup(gr,
            plan.Items.Where(i => i.Food!.Group == gr).GroupBy(i => i.FoodId)
                .Select(x => new GroceryItem(FoodEndpoints.ToDto(x.First().Food!), Math.Round(x.Sum(i => i.Quantity), 1), x.Count()))
                .OrderBy(x => x.Food.Name).ToList())).ToList();

    /// <summary>Copies one day of a plan into a journal (snack rows go to "Collations").</summary>
    internal static async Task<IResult> CopyToJournalAsync(AppDbContext db, MealPlan plan, Guid profileId, ToJournalRequest r, TimeProvider clock)
    {
        var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
        if (r.Date < new DateOnly(2020, 1, 1) || r.Date > today.AddDays(1)) return Results.Problem("Date invalide.", statusCode: 400);
        if (r.DayIndex < 0 || r.DayIndex >= DayCount(plan)) return Results.Problem("Jour invalide.", statusCode: 400);
        var items = plan.Items.Where(i => i.DayIndex == r.DayIndex).OrderBy(i => i.Meal).ThenBy(i => i.IsSnack).ThenBy(i => i.Slot).ToList();
        if (items.Count == 0) return Results.Problem("Ce jour du plan est vide.", statusCode: 400);
        var t = clock.GetUtcNow();
        db.FoodLog.AddRange(items.Select((i, k) => new FoodLogEntry
        {
            ProfileId = profileId, Date = r.Date, Meal = i.IsSnack ? MealType.Snack : i.Meal, FoodId = i.FoodId, Quantity = i.Quantity, CreatedAt = t.AddMilliseconds(k),
        }));
        await db.SaveChangesAsync();
        return Results.Ok(new { added = items.Count });
    }

    private static IResult NoProfile() => Results.Problem("Complète ton profil d'abord.", statusCode: 409);
    internal static int DayCount(MealPlan p) => p.Kind == MealPlanKind.Weekly ? 7 : 1;
    private static string GroupLabel(FoodGroup g) => g switch { FoodGroup.Protein => "Protéines", FoodGroup.Fat => "Lipides", _ => "Glucides" };

    private static string? SlotError(MealPlan plan, int day, MealType meal, bool snack, int slot)
    {
        if (day < 0 || day >= DayCount(plan)) return "Jour invalide.";
        if (!PlanMeals.Contains(meal)) return "Repas invalide.";
        if (slot < 0 || slot >= (snack ? SnackSlots.Length : MainSlots.Length)) return "Case invalide.";
        return null;
    }

    internal static Task<MealPlan?> LoadAsync(AppDbContext db, Guid? profileId, Guid id) =>
        db.MealPlans.AsNoTracking().Include(x => x.Items).ThenInclude(i => i.Food).FirstOrDefaultAsync(x => x.Id == id && x.ProfileId == profileId);

    internal static PlanDto ToDto(MealPlan plan, NutritionTargets? targets)
    {
        SlotDto Slot(int day, MealType meal, bool snack, int slot, FoodGroup group)
        {
            var it = plan.Items.FirstOrDefault(i => i.DayIndex == day && i.Meal == meal && i.IsSnack == snack && i.Slot == slot);
            return it?.Food is { } f
                ? new SlotDto(slot, group, FoodEndpoints.ToDto(f), it.Quantity, NutritionEngine.ForQuantity(f.ToNutrients(), it.Quantity))
                : new SlotDto(slot, group, null, null, null);
        }
        static NutrientTotals Sum(IEnumerable<SlotDto> s) => s.Aggregate(NutrientTotals.Zero, (a, x) => x.Nutrients is { } n ? a + n : a);

        var days = Enumerable.Range(0, DayCount(plan)).Select(d =>
        {
            var meals = PlanMeals.Select(m =>
            {
                var main = MainSlots.Select((g, i) => Slot(d, m, false, i, g)).ToList();
                var snacks = SnackSlots.Select((g, i) => Slot(d, m, true, i, g)).ToList();
                return new MealBlockDto(m, main, snacks, Sum(main.Concat(snacks)));
            }).ToList();
            return new PlanDayDto(d, meals, meals.Aggregate(NutrientTotals.Zero, (a, m) => a + m.Totals));
        }).ToList();
        return new PlanDto(plan.Id, plan.Name, plan.Kind, plan.Notes, days, targets, plan.UpdatedAt);
    }
}
