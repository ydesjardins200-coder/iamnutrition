using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// The member's own foods (values from a label) and recipes (ingredients → values per portion). Visible to them only.
/// Editing creates a new version and retires the old one, so past journal days keep their values.
/// </summary>
public static class MyFoodEndpoints
{
    public sealed record FoodInput(string? Name, FoodUnit Unit, double Portion, double Kcal, double ProteinG, double CarbG, double FatG, double? FibreG, FoodGroup? Group, double? SodiumMg = null, double? SatFatG = null, double? SugarG = null);
    public sealed record IngredientInput(int FoodId, double Quantity);
    public sealed record RecipeInput(string? Name, double Servings, List<IngredientInput>? Ingredients);
    public sealed record IngredientDto(FoodEndpoints.FoodDto Food, double Quantity, NutrientTotals Nutrients);
    public sealed record RecipeDto(FoodEndpoints.FoodDto Food, double Servings, List<IngredientDto> Ingredients, NutrientTotals Total);

    internal const int MaxOwnFoods = 300;
    internal const int MaxIngredients = 40;

    public static void MapMyFoods(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/my-foods").WithTags("My foods").RequireAuthorization();

        g.MapGet("/", async (HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var list = await db.Foods.AsNoTracking().Where(f => f.OwnerProfileId == p.Id && f.IsActive).OrderBy(f => f.Name).ToListAsync();
            return Results.Ok(list.Select(FoodEndpoints.ToDto));
        });

        g.MapPost("/foods", async (FoodInput r, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (FoodError(r) is { } err) return Results.Problem(err, statusCode: 400);
            if (await CountAsync(db, p.Id) >= MaxOwnFoods) return Results.Problem($"Maximum de {MaxOwnFoods} aliments et recettes.", statusCode: 400);
            var f = NewFood(p.Id, r);
            db.Foods.Add(f);
            await db.SaveChangesAsync();
            return Results.Created($"/api/foods/{f.Id}", FoodEndpoints.ToDto(f));
        });

        g.MapPut("/foods/{id:int}", async (int id, FoodInput r, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var old = await db.Foods.FirstOrDefaultAsync(f => f.Id == id && f.OwnerProfileId == p.Id && f.IsActive && f.Source == "custom");
            if (old is null) return Results.NotFound();
            if (FoodError(r) is { } err) return Results.Problem(err, statusCode: 400);
            old.IsActive = false;
            var f = NewFood(p.Id, r);
            db.Foods.Add(f);
            await db.SaveChangesAsync();
            return Results.Ok(FoodEndpoints.ToDto(f));
        });

        g.MapDelete("/{id:int}", async (int id, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var n = await db.Foods.Where(f => f.Id == id && f.OwnerProfileId == p.Id && f.IsActive).ExecuteUpdateAsync(s => s.SetProperty(f => f.IsActive, false));
            return n == 0 ? Results.NotFound() : Results.NoContent();
        });

        g.MapGet("/recipes/{id:int}", async (int id, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var f = await db.Foods.AsNoTracking().Include(x => x.Ingredients).ThenInclude(i => i.Food)
                .FirstOrDefaultAsync(x => x.Id == id && x.OwnerProfileId == p.Id && x.Source == "recipe");
            return f is null ? Results.NotFound() : Results.Ok(ToRecipe(f));
        });

        g.MapPost("/recipes", async (RecipeInput r, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            if (await CountAsync(db, p.Id) >= MaxOwnFoods) return Results.Problem($"Maximum de {MaxOwnFoods} aliments et recettes.", statusCode: 400);
            var (recipe, error, foods) = await BuildRecipeAsync(db, p.Id, r);
            if (error is not null) return Results.Problem(error, statusCode: 400);
            db.Foods.Add(recipe!);
            await db.SaveChangesAsync();
            return Results.Created($"/api/my-foods/recipes/{recipe!.Id}", ToRecipe(recipe, foods));
        });

        g.MapPut("/recipes/{id:int}", async (int id, RecipeInput r, HttpContext http, AppDbContext db) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return NoProfile();
            var old = await db.Foods.FirstOrDefaultAsync(f => f.Id == id && f.OwnerProfileId == p.Id && f.IsActive && f.Source == "recipe");
            if (old is null) return Results.NotFound();
            var (recipe, error, foods) = await BuildRecipeAsync(db, p.Id, r);
            if (error is not null) return Results.Problem(error, statusCode: 400);
            old.IsActive = false;
            db.Foods.Add(recipe!);
            await db.SaveChangesAsync();
            return Results.Ok(ToRecipe(recipe!, foods));
        });
    }

    private static IResult NoProfile() => Results.Problem("Complète ton profil d'abord.", statusCode: 409);

    internal static Task<int> CountAsync(AppDbContext db, Guid profileId) => db.Foods.CountAsync(f => f.OwnerProfileId == profileId && f.IsActive);

    private static string? FoodError(FoodInput r)
    {
        if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length > 120) return "Nom requis (120 caractères maximum).";
        if (!Enum.IsDefined(r.Unit) || (r.Group is { } g && !Enum.IsDefined(g))) return "Valeur invalide.";
        if (r.Portion is <= 0 or > 5000) return "Portion invalide.";
        if (r.Kcal is < 0 or > 10000) return "Calories invalides.";
        if (new[] { r.ProteinG, r.CarbG, r.FatG, r.FibreG ?? 0, r.SatFatG ?? 0, r.SugarG ?? 0 }.Any(x => x is < 0 or > 1000)) return "Macros invalides.";
        if (r.SodiumMg is < 0 or > 50000) return "Sodium invalide.";
        // A label can round a little, but not this much: calories from macros must stay close to the stated calories.
        var fromMacros = r.ProteinG * 4 + r.CarbG * 4 + r.FatG * 9;
        if (fromMacros > r.Kcal * 1.5 + 20) return "Les macros donnent beaucoup plus de calories que la valeur indiquée : vérifie l'étiquette.";
        return null;
    }

    /// <summary>Group = the one given, else the macro bringing the most calories (same rule as Open Food Facts products).</summary>
    private static FoodGroup GroupOf(double p, double c, double f) =>
        new[] { (FoodGroup.Protein, p * 4), (FoodGroup.Carb, c * 4), (FoodGroup.Fat, f * 9) }.MaxBy(x => x.Item2).Item1;

    private static Food NewFood(Guid profileId, FoodInput r) => new()
    {
        Name = r.Name!.Trim(), NormalizedName = TextNormalizer.Normalize(r.Name), OwnerProfileId = profileId, Source = "custom", IsActive = true,
        Unit = r.Unit, Portion = r.Portion, Kcal = r.Kcal, ProteinG = r.ProteinG, CarbG = r.CarbG, FatG = r.FatG, FibreG = r.FibreG,
        SodiumMg = r.SodiumMg, SatFatG = r.SatFatG, SugarG = r.SugarG,
        Group = r.Group ?? GroupOf(r.ProteinG, r.CarbG, r.FatG),
    };

    /// <summary>Recipe (profileId null = shared recipe from the team) = 1 portion (unit) with the ingredients' totals divided by the number of portions.</summary>
    internal static async Task<(Food? Recipe, string? Error, Dictionary<int, Food>? Foods)> BuildRecipeAsync(AppDbContext db, Guid? profileId, RecipeInput r)
    {
        if (string.IsNullOrWhiteSpace(r.Name) || r.Name.Trim().Length > 120) return (null, "Nom requis (120 caractères maximum).", null);
        if (r.Servings is < 1 or > 100) return (null, "Nombre de portions invalide (1 à 100).", null);
        var items = r.Ingredients ?? [];
        if (items.Count is 0 or > MaxIngredients) return (null, $"Entre 1 et {MaxIngredients} ingrédients.", null);
        if (items.Any(i => i.Quantity is <= 0 or > 5000)) return (null, "Quantité d'ingrédient invalide.", null);
        var ids = items.Select(i => i.FoodId).Distinct().ToList();
        var foods = await db.Foods.AsNoTracking().Visible(profileId).Where(f => ids.Contains(f.Id) && f.Source != "recipe").ToDictionaryAsync(f => f.Id);
        if (foods.Count != ids.Count) return (null, "Ingrédient introuvable.", null);

        var total = items.Aggregate(NutrientTotals.Zero, (a, i) => a + NutritionEngine.ForQuantity(foods[i.FoodId].ToNutrients(), i.Quantity));
        var per = 1 / r.Servings;
        var recipe = new Food
        {
            Name = r.Name.Trim(), NormalizedName = TextNormalizer.Normalize(r.Name), OwnerProfileId = profileId, Source = "recipe", IsActive = true,
            Unit = FoodUnit.Unit, Portion = 1, Servings = r.Servings,
            Kcal = Math.Round(total.Kcal * per, 1), ProteinG = Math.Round(total.ProteinG * per, 1), CarbG = Math.Round(total.CarbG * per, 1),
            FatG = Math.Round(total.FatG * per, 1), FibreG = Math.Round(total.FibreG * per, 1),
            Group = GroupOf(total.ProteinG, total.CarbG, total.FatG),
            SodiumMg = SumKnown(items, foods, f => f.SodiumMg, per, 0),
            SatFatG = SumKnown(items, foods, f => f.SatFatG, per, 1),
            SugarG = SumKnown(items, foods, f => f.SugarG, per, 1),
            Micros = Micronutrients.All
                .Select(m => (m.Code, v: SumKnown(items, foods, f => f.Micros is { } d && d.TryGetValue(m.Code, out var x) ? x : null, per, 2)))
                .Where(x => x.v is not null).ToDictionary(x => x.Code, x => x.v!.Value) is { Count: > 0 } d ? d : null,
            Ingredients = items.Select((i, k) => new RecipeIngredient { FoodId = i.FoodId, Quantity = i.Quantity, Position = k }).ToList(),
        };
        return (recipe, null, foods);
    }

    /// <summary>Per-serving total of an optional nutrient; null when one ingredient does not have it.</summary>
    private static double? SumKnown(List<IngredientInput> items, Dictionary<int, Food> foods, Func<Food, double?> get, double per, int digits)
    {
        double sum = 0;
        foreach (var i in items)
        {
            var f = foods[i.FoodId];
            if (get(f) is not { } v) return null;
            sum += v * i.Quantity / f.Portion;
        }
        return Math.Round(sum * per, digits);
    }

    internal static RecipeDto ToRecipe(Food f, Dictionary<int, Food>? foods = null)
    {
        Food FoodOf(RecipeIngredient i) => i.Food ?? foods![i.FoodId];
        var ings = f.Ingredients.OrderBy(i => i.Position).Select(i => new IngredientDto(FoodEndpoints.ToDto(FoodOf(i)), i.Quantity, NutritionEngine.ForQuantity(FoodOf(i).ToNutrients(), i.Quantity))).ToList();
        return new RecipeDto(FoodEndpoints.ToDto(f), f.Servings ?? 1, ings, ings.Aggregate(NutrientTotals.Zero, (a, i) => a + i.Nutrients));
    }
}
