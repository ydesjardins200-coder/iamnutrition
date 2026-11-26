using IamNutrition.Api.Endpoints;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Data;

/// <summary>
/// Ten starter recipes built from Dominic's food list (values computed from it), created once as drafts,
/// then published once by <see cref="PublishAsync"/>. Each one can still be edited or unpublished in Admin › Recettes.
/// "Created once" is remembered by a line in the action log, so renaming or editing one never brings it back.
/// Seasonings and sauces are in the steps only, not in the values.
/// </summary>
public static class RecipeSeeder
{
    public const string Marker = "seed.recipes";

    private sealed record I(string Food, double Qty);
    private sealed record Spec(string Name, double Servings, int Minutes, string Pitch, I[] Ingredients, string[] Steps);

    private const string Chicken = "Poulet à griller, poitrine, viande, rôtie";
    private const string Yogurt = "Yogourt grec, nature, 0%";
    private const string Oil = "Huile Olive";
    private const string Turkey = "Dinde hachée, cuite";
    private const string Onion = "Oignon, jaune, haché, cru";
    private const string Pepper = "Poivron rouge cru (1/2)";
    private const string Broccoli = "Brocoli, haché, bouilli, égoutté";
    private const string TomatoSauce = "Sauce tomate, en conserve";
    private const string Corn = "Maïs, sucré, en grains, en conserve";

    private static readonly Spec[] Specs =
    [
        new("Gruau aux bleuets et yogourt grec", 1, 5, "Un déjeuner prêt en 5 minutes, avec 25 g de protéines pour bien partir la journée.",
            [new("Gruau instantané, ordinaire", 1), new("Bleuets crus", 125), new(Yogurt, 175), new("Amandes séchées", 30)],
            ["Préparer le gruau avec de l'eau chaude, selon le sachet.", "Ajouter le yogourt grec et mélanger.", "Garnir de bleuets et d'amandes. Une pincée de cannelle, si tu aimes."]),

        new("Omelette épinards et cheddar", 1, 10, "Trois œufs, des légumes et du fromage : rassasiant, avec très peu de glucides.",
            [new("Oeufs brouillés", 3), new("Épinards, haché, crus", 250), new(Pepper, 1), new("Cheddar, peu de gras (18% M.G.)", 30)],
            ["Battre les œufs avec du sel et du poivre.", "Faire tomber les épinards et le poivron en dés 2 minutes dans une poêle antiadhésive.", "Verser les œufs, cuire à feu moyen jusqu'à ce que le dessus soit presque pris.", "Ajouter le cheddar râpé, plier l'omelette en deux et servir."]),

        new("Bol poulet, riz brun et brocoli", 2, 25, "Le lunch classique qui se prépare d'avance : 48 g de protéines par portion.",
            [new(Chicken, 225), new("Riz brun à grains longs, cuit", 500), new(Broccoli, 500), new(Oil, 15)],
            ["Cuire le riz selon l'emballage.", "Couper le poulet en cubes et le saisir 6 à 8 minutes dans l'huile, avec sel, poivre et poudre d'ail.", "Cuire le brocoli à la vapeur 4 minutes.", "Répartir dans 2 bols. Un filet de sauce soya réduite en sel ou de jus de citron pour finir."]),

        new("Salade de thon et pois chiches", 2, 10, "Aucune cuisson, 10 minutes : parfaite pour les lunchs de la semaine.",
            [new("Thon, chair pâle, en conserve dans l'eau, égoutté, salé", 150), new("Pois chiches (garbanzo), en conserve, non drainé", 350), new("Tomate crue", 2), new("Concombre, pelé, cru", 8), new("Féta", 50), new(Oil, 15)],
            ["Rincer et égoutter les pois chiches. Égoutter le thon.", "Couper les tomates et le concombre en dés.", "Mélanger le tout avec l'huile d'olive, du jus de citron, du sel et du poivre.", "Émietter la féta sur le dessus. Se garde 2 jours au frigo."]),

        new("Chili de dinde aux lentilles", 4, 35, "Un chaudron pour 4 portions : ça se congèle bien et ça goûte encore meilleur le lendemain.",
            [new(Turkey, 450), new("Lentilles, roses, bouillies", 350), new(TomatoSauce, 500), new(Corn, 250), new(Onion, 120), new(Pepper, 2)],
            ["Faire revenir l'oignon et le poivron en dés 3 minutes dans un grand chaudron.", "Ajouter la dinde hachée et la défaire à la cuillère jusqu'à ce qu'elle soit cuite.", "Ajouter la sauce tomate, les lentilles, le maïs, 15 ml de poudre de chili et 5 ml de cumin.", "Laisser mijoter 20 minutes à feu doux. Saler, poivrer et servir."]),

        new("Saumon, patate douce et asperges", 2, 25, "Tout sur la même plaque au four : de bons gras et presque pas de vaisselle.",
            [new("Saumon de l'Atlantique d'élevage, au four ou grillé", 300), new("Patate douce, cuite au four, pelée après cuisson (1/2)", 4), new("Asperges, fraîches ou congelées, bouillies, égouttées", 12), new(Oil, 15)],
            ["Chauffer le four à 400 °F (200 °C).", "Couper les patates douces en cubes, les mélanger avec la moitié de l'huile et les cuire 10 minutes sur une plaque.", "Ajouter le saumon et les asperges sur la plaque, arroser du reste de l'huile, saler et poivrer.", "Cuire encore 12 à 15 minutes. Servir avec un quartier de citron."]),

        new("Pâté chinois allégé", 4, 45, "Le classique québécois, avec du bœuf extra-maigre : 40 g de protéines par portion.",
            [new("Boeuf haché, extra maigre, émiétté, sauté", 450), new(Corn, 500), new("Pommes de terre, en purée, maison, préparées avec lait 2% et margarine", 750), new(Onion, 60)],
            ["Chauffer le four à 375 °F (190 °C).", "Faire dorer l'oignon, ajouter le bœuf et le cuire en le défaisant. Saler et poivrer.", "Étendre le bœuf dans un plat allant au four, couvrir du maïs, puis de la purée de pommes de terre.", "Saupoudrer de paprika et cuire 25 minutes, jusqu'à ce que le dessus soit doré."]),

        new("Sauté de tofu et légumes sur quinoa", 2, 20, "Un souper végé prêt en 20 minutes, avec 29 g de protéines.",
            [new("Tofu, régulier, ferme et extra ferme", 300), new("Quinoa, cuit", 500), new(Broccoli, 250), new(Pepper, 2), new("Carottes, fraîches ou congelées, bouillies, égouttées", 250), new(Oil, 15)],
            ["Cuire le quinoa selon l'emballage.", "Couper le tofu en cubes, bien l'éponger et le faire dorer 6 minutes dans l'huile.", "Ajouter le brocoli, le poivron et les carottes, sauter 5 minutes.", "Ajouter 15 ml de sauce soya réduite en sel, de l'ail et du gingembre. Servir sur le quinoa."]),

        new("Spaghetti de blé entier, sauce à la dinde", 4, 30, "Le spaghetti du mardi soir, plus riche en protéines et en fibres.",
            [new("Spaghetti de blé entier, cuit", 1000), new(Turkey, 450), new(TomatoSauce, 500), new("Champignons, crus", 12), new(Onion, 60)],
            ["Cuire les pâtes selon l'emballage.", "Faire revenir l'oignon et les champignons tranchés 4 minutes.", "Ajouter la dinde hachée et la cuire en la défaisant.", "Ajouter la sauce tomate, de l'ail, du basilic et de l'origan. Mijoter 10 minutes et servir sur les pâtes."]),

        new("Smoothie banane et beurre d'arachide", 1, 5, "Une collation à boire après l'entraînement : 30 g de protéines sans poudre.",
            [new("Banane", 1), new("Beurre d'arachide naturel", 15), new("Lait écrémé", 250), new(Yogurt, 175)],
            ["Mettre tous les ingrédients dans le mélangeur, avec quelques glaçons.", "Mélanger 30 secondes, jusqu'à ce que ce soit lisse.", "Boire tout de suite. Banane congelée = smoothie plus épais."]),
    ];

    /// <summary>Photos in web/public/recettes, by recipe name.</summary>
    private static readonly Dictionary<string, string> Photos = new()
    {
        ["Gruau aux bleuets et yogourt grec"] = "/recettes/gruau-bleuets-yogourt.webp",
        ["Omelette épinards et cheddar"] = "/recettes/omelette-epinards-cheddar.webp",
        ["Bol poulet, riz brun et brocoli"] = "/recettes/bol-poulet-riz-brocoli.webp",
        ["Salade de thon et pois chiches"] = "/recettes/salade-thon-pois-chiches.webp",
        ["Chili de dinde aux lentilles"] = "/recettes/chili-dinde-lentilles.webp",
        ["Saumon, patate douce et asperges"] = "/recettes/saumon-patate-douce-asperges.webp",
        ["Pâté chinois allégé"] = "/recettes/pate-chinois-allege.webp",
        ["Sauté de tofu et légumes sur quinoa"] = "/recettes/saute-tofu-quinoa.webp",
        ["Spaghetti de blé entier, sauce à la dinde"] = "/recettes/spaghetti-sauce-dinde.webp",
        ["Smoothie banane et beurre d'arachide"] = "/recettes/smoothie-banane-arachide.webp",
    };

    /// <summary>Gives its photo to a starter recipe that has none (same name). A photo chosen in the admin is never replaced.</summary>
    public static async Task<int> PhotosAsync(AppDbContext db)
    {
        var n = 0;
        foreach (var (name, url) in Photos)
        {
            var norm = TextNormalizer.Normalize(name);
            n += await db.Foods.Where(f => f.OwnerProfileId == null && f.Source == "recipe" && f.NormalizedName == norm && f.ImageUrl == null)
                .ExecuteUpdateAsync(x => x.SetProperty(f => f.ImageUrl, url));
        }
        return n;
    }

    public const string PublishMarker = "seed.recipes.publish";

    /// <summary>
    /// Publishes the starter recipes, once (asked by Yan on 2026-11-26 for the demo). Remembered in the action log:
    /// a recipe put back to draft in the admin afterwards stays a draft.
    /// </summary>
    public static async Task<int> PublishAsync(AppDbContext db)
    {
        if (await db.AdminAudit.AnyAsync(a => a.Action == PublishMarker)) return 0;
        var names = Specs.Select(s => TextNormalizer.Normalize(s.Name)).ToList();
        var n = await db.Foods.Where(f => f.OwnerProfileId == null && f.Source == "recipe" && !f.IsActive && names.Contains(f.NormalizedName))
            .ExecuteUpdateAsync(x => x.SetProperty(f => f.IsActive, true));
        if (n == 0) return 0; // nothing to publish yet: try again at the next start
        db.AdminAudit.Add(new AdminAuditEntry { ActorEmail = "I AM NUTRITION", Action = PublishMarker, Target = $"{n} recettes de départ" });
        await db.SaveChangesAsync();
        return n;
    }

    public static async Task<int> SeedAsync(AppDbContext db, ILogger log)
    {
        if (await db.AdminAudit.AnyAsync(a => a.Action == Marker)) { await PhotosAsync(db); return 0; }
        var names = Specs.SelectMany(s => s.Ingredients).Select(i => TextNormalizer.Normalize(i.Food)).ToHashSet();
        var foods = (await db.Foods.AsNoTracking().Where(f => f.Source == "dom-excel" && f.IsActive && f.OwnerProfileId == null && names.Contains(f.NormalizedName)).ToListAsync())
            .GroupBy(f => f.NormalizedName).ToDictionary(g => g.Key, g => g.First());
        if (foods.Count == 0) return 0; // the food list is not there yet: try again at the next start

        var now = DateTimeOffset.UtcNow;
        var created = 0;
        foreach (var s in Specs)
        {
            var missing = s.Ingredients.Where(i => !foods.ContainsKey(TextNormalizer.Normalize(i.Food))).Select(i => i.Food).ToList();
            if (missing.Count > 0) { log.LogWarning("Recette de départ « {Name} » non créée : aliments introuvables ({Foods})", s.Name, string.Join(", ", missing)); continue; }
            var input = new MyFoodEndpoints.RecipeInput(s.Name, s.Servings, s.Ingredients.Select(i => new MyFoodEndpoints.IngredientInput(foods[TextNormalizer.Normalize(i.Food)].Id, i.Qty)).ToList());
            var (recipe, error, _) = await MyFoodEndpoints.BuildRecipeAsync(db, null, input);
            if (recipe is null) { log.LogWarning("Recette de départ « {Name} » non créée : {Error}", s.Name, error); continue; }
            recipe.IsActive = false; // draft
            recipe.Description = s.Pitch;
            recipe.Instructions = string.Join("\n", s.Steps);
            recipe.PrepMinutes = s.Minutes;
            recipe.ImageUrl = Photos.GetValueOrDefault(s.Name);
            recipe.EditedAt = now;
            db.Foods.Add(recipe);
            created++;
        }
        db.AdminAudit.Add(new AdminAuditEntry { At = now, ActorEmail = "I AM NUTRITION", Action = Marker, Target = $"{created} recettes de départ", Details = "en brouillon, à valider puis publier" });
        await db.SaveChangesAsync();
        return created;
    }
}
