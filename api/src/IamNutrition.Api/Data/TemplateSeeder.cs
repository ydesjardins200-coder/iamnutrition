using IamNutrition.Api.Endpoints;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Data;

/// <summary>
/// Example plan templates built from Dominic's food list, so the app can be shown before Dom writes his own.
/// Runs only when there is no template at all (once Dom has one, nothing is ever recreated) and only when
/// "Templates:SeedExamples" is on. Each one says in its description that it is an example to validate.
/// </summary>
public static class TemplateSeeder
{
    /// <summary>One food in a slot: slots 0–1 protein, 2 fat, 3–5 carbs; snack slots 0 protein, 1 fat, 2 carbs.</summary>
    private sealed record S(int Slot, string Food, double Qty);
    private sealed record Day(S[] Breakfast, S[] Lunch, S[] Dinner, S[] Snack);
    private sealed record Spec(string Name, TemplateGoal Goal, MealPlanKind Kind, string Summary, Day[] Days);

    private const string Note = "Plan préparé par l'équipe I AM NUTRITION. Les portions s'ajustent à tes calories et à tes macros.";

    private static readonly S[][] Breakfasts =
    [
        [new(0, "Oeufs brouillés", 2), new(2, "Yogourt grec, nature, 0%", 175), new(3, "Pain multigrain", 2), new(4, "Bleuets crus", 125)],
        [new(0, "Oeuf cuit dur (à la coque)", 2), new(2, "Beurre d'arachide naturel", 15), new(3, "Gruau instantané, ordinaire", 1), new(4, "Banane", 1)],
        [new(0, "Oeuf cuit dur (à la coque)", 1), new(2, "Yogourt grec, nature, 0%", 175), new(3, "Gruau instantané, ordinaire", 1), new(4, "Framboises", 125)],
        [new(0, "Viande froide, poitrine de dinde", 2), new(2, "Fromage cottage (1% M.G.)", 125), new(3, "Pain multigrain", 1), new(4, "Orange", 1)],
    ];
    private static readonly S[][] Lunches =
    [
        [new(0, "Poulet à griller, poitrine, viande, rôtie", 100), new(2, "Huile Olive", 10), new(3, "Quinoa, cuit", 175), new(4, "Salade Jardinière", 250), new(5, "Tomate crue", 1)],
        [new(0, "Thon, chair pâle, en conserve dans l'eau, égoutté, salé", 85), new(2, "Huile Olive", 10), new(3, "Tortilla de blé (20 cm diam)", 1), new(4, "Épinards, haché, crus", 250), new(5, "Avocat (1/2)", 1)],
        [new(0, "Dinde, viande blanche, rôtie", 100), new(2, "Huile Olive", 10), new(3, "Couscous, cuit", 175), new(4, "Carottes, fraîches ou congelées, bouillies, égouttées", 125)],
        [new(0, "Tofu, régulier, ferme et extra ferme", 150), new(2, "Graines de citrouille et de courge, écalées, séchées", 15), new(3, "Riz brun à grains longs, cuit", 175), new(4, "Edamame", 125), new(5, "Brocoli, haché, bouilli, égoutté", 125)],
    ];
    private static readonly S[][] Dinners =
    [
        [new(0, "Saumon sockeye, au four ou grillé", 120), new(2, "Huile Olive", 10), new(3, "Patate douce, cuite au four, pelée après cuisson (1/2)", 2), new(4, "Brocoli, haché, bouilli, égoutté", 250)],
        [new(0, "Boeuf haché, extra maigre, émiétté, sauté", 100), new(2, "Huile Olive", 5), new(3, "Spaghetti de blé entier, cuit", 250), new(4, "Courgette, tranchée, bouillie, égouttée", 125)],
        [new(0, "Morue de l'Atlantique, au four ou grillée", 130), new(2, "Huile Olive", 10), new(3, "Riz brun à grains longs, cuit", 175), new(4, "Chou-fleur, en morceaux, bouilli, égoutté", 125)],
        [new(0, "Poulet à griller, poitrine, viande, rôtie", 120), new(2, "Huile Olive", 10), new(3, "Lentilles, roses, bouillies", 125), new(4, "Épinards, haché, crus", 250)],
    ];
    private static readonly S[][] Snacks =
    [
        [new(1, "Amandes séchées", 30), new(2, "Pomme avec pelure (7 cm diam)", 1)],
        [new(1, "Fromage cottage (1% M.G.)", 125), new(2, "Framboises", 125)],
        [new(1, "Yogourt grec, nature, 0%", 175), new(2, "Kiwi", 1)],
        [new(0, "Oeuf cuit dur (à la coque)", 1), new(2, "Carottes naine crues", 8)],
    ];

    /// <summary>Muscle days: a second protein at lunch and dinner, a protein snack.</summary>
    private static S[] Plus(S[] meal, string food, double qty) => [.. meal, new S(1, food, qty)];

    private static Day[] Week(int offset, bool muscle = false) => Enumerable.Range(0, 7).Select(i =>
    {
        int k = (i + offset) % 4;
        return new Day(Breakfasts[k],
            muscle ? Plus(Lunches[k], "Oeuf cuit dur (à la coque)", 1) : Lunches[k],
            muscle ? Plus(Dinners[k], "Oeuf cuit dur (à la coque)", 1) : Dinners[k],
            muscle ? [new S(0, "Oeuf cuit dur (à la coque)", 2), new S(1, "Yogourt grec, nature, 0%", 175), new S(2, "Banane", 1)] : Snacks[k]);
    }).ToArray();

    private static readonly Spec[] Specs =
    [
        new("Perte de poids douce", TemplateGoal.WeightLoss, MealPlanKind.Weekly, "Déficit modéré, 3 repas et une collation, beaucoup de légumes.", Week(0)),
        new("Muscle et force", TemplateGoal.Muscle, MealPlanKind.Weekly, "Léger surplus, des protéines à chaque repas et en collation.", Week(1, muscle: true)),
        new("Maintien équilibré", TemplateGoal.Maintain, MealPlanKind.Weekly, "Des repas variés pour garder ton poids sans y penser.", Week(2)),
        new("Journée cardio", TemplateGoal.Cardio, MealPlanKind.SingleDay, "Des glucides autour de l'entraînement pour avoir du jus.",
            [new Day(Breakfasts[1], Lunches[0], Dinners[1], [new S(1, "Amandes séchées", 30), new S(2, "Banane", 1)])]),
        new("Énergie stable", TemplateGoal.Energy, MealPlanKind.SingleDay, "Des glucides lents et des fibres pour éviter le coup de barre.",
            [new Day(Breakfasts[2], Lunches[3], Dinners[0], Snacks[1])]),
    ];

    /// <summary>First wording of the examples' description (changed to "préparé par I AM NUTRITION").</summary>
    private const string OldNote = "Plan exemple préparé par l'équipe I AM NUTRITION à partir de la liste d'aliments de Dominic, en attendant sa validation.";

    /// <summary>Cover photos of the example plans (web/public/plans), by plan name.</summary>
    private static readonly Dictionary<string, string> Covers = new()
    {
        ["Perte de poids douce"] = "/plans/perte-de-poids-douce.webp",
        ["Muscle et force"] = "/plans/muscle-et-force.webp",
        ["Maintien équilibré"] = "/plans/maintien-equilibre.webp",
        ["Journée cardio"] = "/plans/journee-cardio.webp",
        ["Énergie stable"] = "/plans/energie-stable.webp",
    };

    /// <summary>Gives the example plans their cover when they have none (a photo Dom set is never replaced).</summary>
    public static async Task<int> CoversAsync(AppDbContext db)
    {
        var names = Covers.Keys.ToList();
        var list = await db.MealPlanTemplates.Include(t => t.Plan).Where(t => t.ImageUrl == null && names.Contains(t.Plan!.Name)).ToListAsync();
        foreach (var t in list) t.ImageUrl = Covers[t.Plan!.Name];
        if (list.Count > 0) await db.SaveChangesAsync();
        return list.Count;
    }

    public static async Task<int> SeedAsync(AppDbContext db, NutritionSettings settings, ILogger log)
    {
        // Examples created with the first wording: same text as the new ones.
        await db.MealPlanTemplates.Where(t => t.Description == OldNote).ExecuteUpdateAsync(s => s.SetProperty(t => t.Description, Note));
        if (await db.MealPlanTemplates.AnyAsync()) { await CoversAsync(db); return 0; }
        var names = Specs.SelectMany(s => s.Days).SelectMany(d => d.Breakfast.Concat(d.Lunch).Concat(d.Dinner).Concat(d.Snack)).Select(x => TextNormalizer.Normalize(x.Food)).ToHashSet();
        var foods = await db.Foods.AsNoTracking().Where(f => f.Source == "dom-excel" && f.IsActive && f.OwnerProfileId == null && names.Contains(f.NormalizedName))
            .ToListAsync();
        var byName = foods.GroupBy(f => f.NormalizedName).ToDictionary(g => g.Key, g => g.First());
        var missing = names.Where(n => !byName.ContainsKey(n)).ToList();
        if (missing.Count > 0) log.LogWarning("Plans exemples : {Count} aliments introuvables ({Names})", missing.Count, string.Join(", ", missing));

        var now = DateTimeOffset.UtcNow;
        var order = 0;
        foreach (var spec in Specs)
        {
            var d = settings.TemplateDefaults.GetValueOrDefault(spec.Goal) ?? new TemplateDefaults(0, 25, 45, 30);
            var plan = new MealPlan { ProfileId = null, Name = spec.Name, Kind = spec.Kind, CreatedAt = now, UpdatedAt = now };
            for (var day = 0; day < spec.Days.Length; day++)
            {
                void Add(MealType meal, bool snack, S[] items)
                {
                    foreach (var x in items)
                    {
                        if (!byName.TryGetValue(TextNormalizer.Normalize(x.Food), out var food)) continue;
                        var group = (snack ? MealPlanEndpoints.SnackSlots : MealPlanEndpoints.MainSlots)[x.Slot];
                        if (food.Group != group) continue; // the slot only takes its group (as in the editor)
                        if (plan.Items.Any(i => i.DayIndex == day && i.Meal == meal && i.IsSnack == snack && i.Slot == x.Slot)) continue;
                        plan.Items.Add(new MealPlanItem { MealPlanId = plan.Id, DayIndex = day, Meal = meal, IsSnack = snack, Slot = x.Slot, SlotGroup = group, FoodId = food.Id, Quantity = x.Qty });
                    }
                }
                var dd = spec.Days[day];
                Add(MealType.Breakfast, false, dd.Breakfast);
                Add(MealType.Lunch, false, dd.Lunch);
                Add(MealType.Dinner, false, dd.Dinner);
                Add(MealType.Lunch, true, dd.Snack);
            }
            var complete = Enumerable.Range(0, spec.Days.Length).All(day => plan.Items.Any(i => i.DayIndex == day));
            db.MealPlans.Add(plan);
            db.MealPlanTemplates.Add(new MealPlanTemplate
            {
                Id = plan.Id, Plan = plan, Goal = spec.Goal, Summary = spec.Summary, Description = Note,
                KcalAdjustmentPct = d.KcalAdjustmentPct, ProteinPct = d.ProteinPct, CarbPct = d.CarbPct, FatPct = d.FatPct,
                SortOrder = order++, IsPublished = complete,
            });
        }
        await db.SaveChangesAsync();
        await CoversAsync(db);
        return Specs.Length;
    }
}
