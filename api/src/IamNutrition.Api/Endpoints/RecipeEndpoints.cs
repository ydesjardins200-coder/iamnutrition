using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Recipes published by I AM NUTRITION: shared recipes (Source "recipe", no owner) written in Admin › Recettes.
/// Members browse them, log a portion like any food, or copy one into their own recipes to adjust it.
/// Editing changes the recipe in place (like a shared food): journal days that used it follow the new values.
/// </summary>
public static class RecipeEndpoints
{
    public sealed record RecipeCard(FoodEndpoints.FoodDto Food, double Servings, int? PrepMinutes, string? Description, int Ingredients);
    public sealed record RecipePage(MyFoodEndpoints.RecipeDto Recipe, int? PrepMinutes, string? Description, string? Instructions);
    public sealed record AdminRecipeRow(RecipeCard Card, bool IsActive, DateTimeOffset? EditedAt);
    public sealed record RecipeEdit(string? Name, double Servings, List<MyFoodEndpoints.IngredientInput>? Ingredients,
        string? Description, string? Instructions, int? PrepMinutes, string? ImageUrl, bool IsActive);

    private static IQueryable<Food> Shared(AppDbContext db) => db.Foods.Where(f => f.OwnerProfileId == null && f.Source == "recipe");

    public static void MapRecipes(this IEndpointRouteBuilder app)
    {
        // ---------- Members ----------
        var m = app.MapGroup("/api/recipes").WithTags("Recettes").RequireAuthorization();

        m.MapGet("/", async (AppDbContext db, CancellationToken ct) =>
        {
            var list = await Shared(db).AsNoTracking().Where(f => f.IsActive).Include(f => f.Ingredients)
                .OrderByDescending(f => f.EditedAt).ThenByDescending(f => f.Id).ToListAsync(ct);
            return Results.Ok(list.Select(Card));
        });

        m.MapGet("/{id:int}", async (int id, AppDbContext db, CancellationToken ct) =>
        {
            var f = await Load(db, id, ct);
            return f is null || !f.IsActive ? Results.NotFound() : Results.Ok(Page(f));
        });

        // Into "Mes recettes", to change an ingredient or the number of portions.
        m.MapPost("/{id:int}/copy", async (int id, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var f = await Load(db, id, ct);
            if (f is null || !f.IsActive) return Results.NotFound();
            if (await MyFoodEndpoints.CountAsync(db, p.Id) >= MyFoodEndpoints.MaxOwnFoods) return Results.Problem($"Maximum de {MyFoodEndpoints.MaxOwnFoods} aliments et recettes.", statusCode: 400);
            var input = new MyFoodEndpoints.RecipeInput(f.Name, f.Servings ?? 1, f.Ingredients.OrderBy(i => i.Position).Select(i => new MyFoodEndpoints.IngredientInput(i.FoodId, i.Quantity)).ToList());
            var (copy, error, foods) = await MyFoodEndpoints.BuildRecipeAsync(db, p.Id, input);
            if (error is not null) return Results.Problem(error, statusCode: 400);
            copy!.ImageUrl = f.ImageUrl;
            db.Foods.Add(copy);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/my-foods/recipes/{copy.Id}", MyFoodEndpoints.ToRecipe(copy, foods));
        });

        // ---------- Admin › Recettes ----------
        var a = app.MapGroup("/api/admin/content/recipes").WithTags("Admin").RequireAuthorization(Policies.Content);

        a.MapGet("/", async (AppDbContext db, CancellationToken ct) =>
        {
            var list = await Shared(db).AsNoTracking().Include(f => f.Ingredients).OrderByDescending(f => f.IsActive).ThenBy(f => f.Name).ToListAsync(ct);
            return Results.Ok(list.Select(f => new AdminRecipeRow(Card(f), f.IsActive, f.EditedAt)));
        });

        a.MapGet("/{id:int}", async (int id, AppDbContext db, CancellationToken ct) =>
        {
            var f = await Load(db, id, ct);
            return f is null ? Results.NotFound() : Results.Ok(new { page = Page(f), isActive = f.IsActive });
        });

        a.MapPost("/", async (RecipeEdit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (Invalid(r) is { } err) return Results.Problem(err, statusCode: 400);
            var (recipe, error, foods) = await MyFoodEndpoints.BuildRecipeAsync(db, null, Input(r));
            if (error is not null) return Results.Problem(error, statusCode: 400);
            Apply(recipe!, r, clock);
            db.Foods.Add(recipe!);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "recipe.create", recipe!.Name);
            return Results.Created($"/api/admin/content/recipes/{recipe.Id}", new { id = recipe.Id });
        });

        a.MapPut("/{id:int}", async (int id, RecipeEdit r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (Invalid(r) is { } err) return Results.Problem(err, statusCode: 400);
            var f = await Shared(db).Include(x => x.Ingredients).FirstOrDefaultAsync(x => x.Id == id);
            if (f is null) return Results.NotFound();
            var (built, error, _) = await MyFoodEndpoints.BuildRecipeAsync(db, null, Input(r));
            if (error is not null) return Results.Problem(error, statusCode: 400);
            var b = built!;
            (f.Name, f.NormalizedName, f.Servings, f.Group, f.Kcal, f.ProteinG, f.CarbG, f.FatG, f.FibreG) = (b.Name, b.NormalizedName, b.Servings, b.Group, b.Kcal, b.ProteinG, b.CarbG, b.FatG, b.FibreG);
            (f.SodiumMg, f.SatFatG, f.SugarG, f.Micros) = (b.SodiumMg, b.SatFatG, b.SugarG, b.Micros);
            db.RemoveRange(f.Ingredients);
            foreach (var i in b.Ingredients) { i.RecipeFoodId = f.Id; db.Add(i); } // new keys: insert, not update
            Apply(f, r, clock);
            await db.SaveChangesAsync();
            await AdminEndpoints.AuditAsync(db, http, "recipe.edit", f.Name, f.IsActive ? null : "non publiée");
            return Results.Ok(new { id = f.Id });
        });

        // Only a recipe nobody logged, copied into a plan or kept as a favourite. Otherwise: back to draft.
        a.MapDelete("/{id:int}", async (int id, HttpContext http, AppDbContext db) =>
        {
            var f = await Shared(db).FirstOrDefaultAsync(x => x.Id == id);
            return f is null ? Results.NotFound() : await ContentEndpoints.DeleteSharedAsync(db, http, f, "recipe.delete", "Cette recette", "Remets-la en brouillon plutôt : les membres ne la verront plus.");
        });
    }

    private static Task<Food?> Load(AppDbContext db, int id, CancellationToken ct) =>
        Shared(db).AsNoTracking().Include(f => f.Ingredients).ThenInclude(i => i.Food).FirstOrDefaultAsync(f => f.Id == id, ct);

    private static RecipeCard Card(Food f) => new(FoodEndpoints.ToDto(f), f.Servings ?? 1, f.PrepMinutes, f.Description, f.Ingredients.Count);

    private static RecipePage Page(Food f) => new(MyFoodEndpoints.ToRecipe(f), f.PrepMinutes, f.Description, f.Instructions);

    private static MyFoodEndpoints.RecipeInput Input(RecipeEdit r) => new(r.Name, r.Servings, r.Ingredients);

    private static string? Clean(string? s) => string.IsNullOrWhiteSpace(s) ? null : s.Trim().Replace("\r\n", "\n");

    private static void Apply(Food f, RecipeEdit r, TimeProvider clock)
    {
        f.Description = Clean(r.Description);
        f.Instructions = Clean(r.Instructions);
        f.PrepMinutes = r.PrepMinutes is > 0 ? r.PrepMinutes : null;
        f.ImageUrl = Clean(r.ImageUrl);
        f.IsActive = r.IsActive;
        f.EditedAt = clock.GetUtcNow();
    }

    private static string? Invalid(RecipeEdit r)
    {
        if (r.Description?.Trim().Length > 300) return "Description : 300 caractères au plus.";
        if (r.Instructions?.Trim().Length > 6000) return "Étapes : 6 000 caractères au plus.";
        if (r.PrepMinutes is < 0 or > 1440) return "Temps de préparation invalide.";
        // Only our own files: the site's Content-Security-Policy blocks images from other domains.
        if (Clean(r.ImageUrl) is { } u && (!u.StartsWith('/') || u.StartsWith("//"))) return "Photo : téléverse-la, ou un chemin du site (/recettes/…).";
        return null;
    }
}
