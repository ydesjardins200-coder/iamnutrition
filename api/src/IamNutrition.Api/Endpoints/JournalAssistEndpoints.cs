using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.MealPhoto;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Journal helpers: log a meal in one sentence (text or voice, Premium), "Il te reste…" protein suggestions,
/// the day's plan as "prévu" rows, and "Remplacer" a food by an equivalent of the same group.
/// </summary>
public static class JournalAssistEndpoints
{
    public sealed record TextRequest(string Text);
    public sealed record TextStatus(bool Enabled, int RemainingToday, int DailyLimit);

    public sealed record FillItem(FoodEndpoints.FoodDto Food, double Quantity, NutrientTotals Nutrients, bool Usual);
    public sealed record FillDto(double ProteinLeftG, double KcalLeft, double ProteinTargetG, List<FillItem> Items);

    public sealed record PlannedItem(int Slot, bool IsSnack, MealType Meal, FoodGroup SlotGroup, FoodEndpoints.FoodDto Food, double Quantity, NutrientTotals Nutrients, bool Logged);
    /// <param name="ProName">The pro who prepared the plan, when it is not the member's own.</param>
    public sealed record PlannedDay(Guid? PlanId, string? PlanName, int DayIndex, List<PlannedItem> Items, string? ProName = null);
    public sealed record FollowRequest(bool Follow);

    public sealed record Equivalent(FoodEndpoints.FoodDto Food, double Quantity, NutrientTotals Nutrients, bool Usual);
    public sealed record EquivalentsDto(FoodGroup Group, double KeyMacroG, NutrientTotals Original, List<Equivalent> Items);

    private const int MaxText = 300;

    public static void MapJournalAssist(this IEndpointRouteBuilder app)
    {
        // ---------- Ajout en une phrase (Premium) ----------
        var text = app.MapGroup("/api/journal/text").WithTags("Journal").RequireAuthorization(Features.Policy(Features.Sentence));

        text.MapGet("/status", async (HttpContext http, AppDbContext db, IMealTextParser parser, IOptions<MealPhotoOptions> o, FeatureStore features, TimeProvider clock) =>
        {
            var limit = await features.LimitAsync(Features.Sentence, o.Value.TextDailyLimit);
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Ok(new TextStatus(false, 0, limit));
            return Results.Ok(new TextStatus(parser.Enabled, await AiQuota.RemainingAsync(db, p.Id, AiUse.Sentence, limit, clock), limit));
        });

        text.MapPost("/", async (TextRequest r, HttpContext http, AppDbContext db, IMealTextParser parser, IOptions<MealPhotoOptions> opt, FeatureStore features, NutritionEngine engine, TimeProvider clock, CancellationToken ct) =>
        {
            var o = opt.Value;
            var limit = await features.LimitAsync(Features.Sentence, o.TextDailyLimit);
            if (!parser.Enabled) return Results.Problem("L'ajout en une phrase n'est pas encore offert.", statusCode: 404);
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var sentence = (r.Text ?? "").Trim();
            if (sentence.Length == 0) return Results.Problem("Dis-nous ce que tu as mangé.", statusCode: 400);
            if (sentence.Length > MaxText) return Results.Problem($"Garde ça court : {MaxText} caractères au plus.", statusCode: 400);
            var unit = await AiQuota.TakeAsync(db, p.Id, AiUse.Sentence, limit, clock, ct);
            if (unit is null) return Results.Problem($"Tu as atteint la limite de {limit} phrases aujourd'hui. Ajoute tes aliments par la recherche.", statusCode: 429);

            var foods = await parser.ParseAsync(sentence, ct);
            if (foods is null)
            {
                await AiQuota.GiveBackAsync(db, unit, ct);
                return Results.Problem("L'analyse ne répond pas pour le moment. Ajoute tes aliments par la recherche.", statusCode: 503);
            }
            await AiQuota.FoundAsync(db, unit, foods.Count);
            if (foods.Count == 0) return Results.Problem("Aucun aliment reconnu. Essaie par exemple : « 2 œufs, une rôtie et un café ».", statusCode: 422);

            var list = new List<MealPhotoEndpoints.PhotoItem>();
            foreach (var f in foods)
            {
                var candidates = await MealPhotoEndpoints.MatchAsync(db, f.Name, 4, p.Id, ct, engine);
                var best = candidates.FirstOrDefault();
                list.Add(new MealPhotoEndpoints.PhotoItem(f.Name, f.Grams, 1, candidates.Select(FoodEndpoints.ToDto).ToList(),
                    best?.Id, best is null ? null : SpokenQuantity(best, f, engine)));
            }
            return Results.Ok(new MealPhotoEndpoints.PhotoAnalysis(list, unit.Remaining));
        }).RequireRateLimiting("public");

        var g = app.MapGroup("/api").WithTags("Journal").RequireAuthorization();

        // ---------- Il te reste… ----------
        g.MapGet("/journal/fill", async (DateOnly date, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock, CancellationToken ct) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var t = NutritionEndpoints.TargetsFor(p, engine, clock);
            if (t is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var eaten = (await db.FoodLog.AsNoTracking().Include(e => e.Food).Where(e => e.ProfileId == p.Id && e.Date == date).ToListAsync(ct))
                .Aggregate(NutrientTotals.Zero, (a, e) => a + NutritionEngine.ForQuantity(e.Food!.ToNutrients(), e.Quantity));
            var proteinLeft = Math.Max(0, t.ProteinG.Min - eaten.ProteinG);
            var kcalLeft = Math.Max(0, t.TargetKcal - eaten.Kcal);
            var items = new List<FillItem>();
            if (proteinLeft >= 5)
            {
                var usual = await UsualAsync(db, p.Id, clock, ct);
                // Everyday foods of Dominic's list that are mostly protein (lean meats, fish, eggs, tofu), plus the member's usual ones.
                var pool = (await db.Foods.AsNoTracking().Visible(p.Id)
                    .Where(f => f.Group == FoodGroup.Protein && f.Source != "recipe" && f.Kcal > 0 && f.ProteinG * 4 >= f.Kcal * 0.5
                                && (f.Source == "dom-excel" || usual.Contains(f.Id)))
                    .ToListAsync(ct)).Where(f => usual.Contains(f.Id) || engine.IsEveryday(f.NormalizedName)).ToList();
                var seed = date.DayNumber;
                items = pool
                    .Select(f => (f, q: engine.FillQuantity(proteinLeft, kcalLeft, f.ToNutrients(), f.Unit)))
                    .Where(x => x.q is not null)
                    // Usual foods first, then a daily rotation among the rest (stable within a day).
                    .OrderByDescending(x => usual.Contains(x.f.Id))
                    .ThenBy(x => (x.f.Id * 2654435761u + (uint)seed) % 1000)
                    .Take(3)
                    .Select(x => new FillItem(FoodEndpoints.ToDto(x.f), x.q!.Value, NutritionEngine.ForQuantity(x.f.ToNutrients(), x.q.Value), usual.Contains(x.f.Id)))
                    .ToList();
            }
            return Results.Ok(new FillDto(Math.Round(proteinLeft), Math.Round(kcalLeft), Math.Round(t.ProteinG.Min), items));
        });

        // ---------- Le plan du jour dans le journal ----------
        g.MapGet("/journal/planned", async (DateOnly date, HttpContext http, AppDbContext db, FeatureStore features, TimeProvider clock, CancellationToken ct) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var planId = p.FollowedPlanId;
            if (planId is null)
            {
                // Programs started before "Suivre ce plan" existed: the active program's plan.
                planId = await db.PlanPrograms.AsNoTracking()
                    .Where(x => x.ProfileId == p.Id && x.EndedAt == null && x.StartDate <= date && x.EndDate >= date)
                    .OrderByDescending(x => x.CreatedAt).Select(x => (Guid?)x.MealPlanId).FirstOrDefaultAsync(ct);
            }
            var plan = planId is null ? null : await (await MealPlanEndpoints.FollowableAsync(db, http, p, features, clock)).AsNoTracking().Include(x => x.Items).ThenInclude(i => i.Food)
                .FirstOrDefaultAsync(x => x.Id == planId, ct);
            if (plan is null) return Results.Ok(new PlannedDay(null, null, 0, []));
            var day = plan.Kind == MealPlanKind.Weekly ? ((int)date.DayOfWeek + 6) % 7 : 0;
            var logged = await db.FoodLog.AsNoTracking().Where(e => e.ProfileId == p.Id && e.Date == date)
                .Select(e => new { e.Id, e.Meal, e.FoodId, e.Food!.Group }).ToListAsync(ct);
            var planned = plan.Items.Where(i => i.DayIndex == day && i.Food is not null)
                .OrderBy(i => i.IsSnack).ThenBy(i => i.Meal).ThenBy(i => i.Slot)
                .Select(i => (i, meal: i.IsSnack ? MealType.Snack : i.Meal)).ToList();
            // A planned food counts as eaten when the meal has it; then any other food of the same group in that meal
            // ("Remplacer", or a similar food logged by hand) covers one planned food of that group.
            var used = new HashSet<Guid>();
            var done = new HashSet<MealPlanItem>();
            foreach (var (i, meal) in planned)
                if (logged.FirstOrDefault(l => !used.Contains(l.Id) && l.Meal == meal && l.FoodId == i.FoodId) is { } hit) { used.Add(hit.Id); done.Add(i); }
            foreach (var (i, meal) in planned.Where(x => !done.Contains(x.i)))
                if (logged.FirstOrDefault(l => !used.Contains(l.Id) && l.Meal == meal && l.Group == i.SlotGroup) is { } hit) { used.Add(hit.Id); done.Add(i); }
            var items = planned.Select(x => new PlannedItem(x.i.Slot, x.i.IsSnack, x.meal, x.i.SlotGroup, FoodEndpoints.ToDto(x.i.Food!), x.i.Quantity,
                NutritionEngine.ForQuantity(x.i.Food!.ToNutrients(), x.i.Quantity), done.Contains(x.i))).ToList();
            return Results.Ok(new PlannedDay(plan.Id, plan.Name, day, items, plan.ProfileId == p.Id ? null : await LinkEndpoints.ProNameOfFileAsync(db, plan.ProfileId!.Value)));
        });

        // The member's own plan, or one a linked pro prepared for them.
        g.MapPut("/meal-plans/{id:guid}/follow", async (Guid id, FollowRequest r, HttpContext http, AppDbContext db, FeatureStore features, TimeProvider clock) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http, tracking: true);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            // Stopping is always possible, even after Premium or the link has ended.
            if ((r.Follow || p.FollowedPlanId != id) && !await (await MealPlanEndpoints.FollowableAsync(db, http, p, features, clock)).AnyAsync(x => x.Id == id)) return Results.NotFound();
            if (r.Follow) p.FollowedPlanId = id;
            else if (p.FollowedPlanId == id) p.FollowedPlanId = null;
            await db.SaveChangesAsync();
            return Results.NoContent();
        });

        // ---------- Remplacer un aliment ----------
        g.MapGet("/foods/{id:int}/equivalents", async (int id, double quantity, FoodGroup? group, HttpContext http, AppDbContext db, NutritionEngine engine, TimeProvider clock, CancellationToken ct) =>
        {
            if (quantity is <= 0 or > 5000) return Results.Problem("Quantité invalide.", statusCode: 400);
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            var food = await db.Foods.AsNoTracking().Visible(p?.Id).FirstOrDefaultAsync(f => f.Id == id, ct);
            if (food is null) return Results.NotFound();
            var g0 = group ?? food.Group;
            var from = food.ToNutrients();
            HashSet<int> usual = p is null ? [] : await UsualAsync(db, p.Id, clock, ct);
            var pool = await db.Foods.AsNoTracking().Visible(p?.Id)
                .Where(f => f.Id != id && f.Group == g0 && f.Source != "recipe" && (f.Source == "dom-excel" || usual.Contains(f.Id)))
                .ToListAsync(ct);
            var original = NutritionEngine.ForQuantity(from, quantity);
            var items = pool
                .Select(f => (f, q: engine.EquivalentQuantity(g0, from, quantity, f.ToNutrients(), f.Unit)))
                .Where(x => x.q is not null)
                .Select(x => (x.f, q: x.q!.Value, n: NutritionEngine.ForQuantity(x.f.ToNutrients(), x.q!.Value)))
                .OrderByDescending(x => usual.Contains(x.f.Id))
                .ThenByDescending(x => engine.IsEveryday(x.f.NormalizedName))
                .ThenBy(x => Math.Abs(x.n.Kcal - original.Kcal))
                .Take(10)
                .Select(x => new Equivalent(FoodEndpoints.ToDto(x.f), x.q, x.n, usual.Contains(x.f.Id)))
                .ToList();
            return Results.Ok(new EquivalentsDto(g0, Math.Round(NutritionEngine.KeyMacro(g0, from, quantity), 1), original, items));
        });
    }

    /// <summary>Quantity in the food's unit: the count when the member gave one for a "unit" food, else from the grams.</summary>
    internal static double SpokenQuantity(Food f, SpokenFood s, NutritionEngine engine) =>
        f.Unit == FoodUnit.Unit && s.Count is { } n ? engine.RoundPortion(n, FoodUnit.Unit) : MealPhotoEndpoints.Quantity(f, s.Grams, engine);

    /// <summary>Foods logged on at least 2 days in the last 30 days.</summary>
    private static async Task<HashSet<int>> UsualAsync(AppDbContext db, Guid profileId, TimeProvider clock, CancellationToken ct)
    {
        var since = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime).AddDays(-30);
        var ids = await db.FoodLog.AsNoTracking().Where(e => e.ProfileId == profileId && e.Date >= since)
            .GroupBy(e => e.FoodId).Where(x => x.Select(e => e.Date).Distinct().Count() >= 2).Select(x => x.Key).ToListAsync(ct);
        return ids.ToHashSet();
    }
}
