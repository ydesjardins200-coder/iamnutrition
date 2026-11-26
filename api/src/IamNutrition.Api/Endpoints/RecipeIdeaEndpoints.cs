using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using IamNutrition.Api.MealPhoto;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// "Que cuisiner ?" (Premium): 3 recipe ideas from what is in "Mon frigo", things expiring first. The AI writes the
/// recipe; each ingredient is matched to our food database, and the nutrition per serving is computed from it
/// (never taken from the AI). Only food names are sent, nothing that identifies the member.
/// </summary>
public static class RecipeIdeaEndpoints
{
    public sealed record IdeasStatus(bool Enabled, int RemainingToday, int DailyLimit, int FridgeItems);
    public sealed record IngredientDto(string Name, double Grams, bool FromFridge, bool Basic, int? FoodId, string? FoodName, FoodUnit? Unit, double? Quantity);
    public sealed record PerServing(double Kcal, double ProteinG, double CarbG, double FatG, bool Complete);
    public sealed record IdeaDto(string Name, int Servings, int Minutes, List<IngredientDto> Ingredients, List<string> Steps, PerServing PerServing);
    public sealed record IdeasDto(List<IdeaDto> Ideas, int RemainingToday);

    /// <summary>Pantry basics: never "to buy", never counted as missing.</summary>
    private static readonly string[] Basics = ["sel", "poivre", "huile", "epice", "ail", "oignon", "eau", "vinaigre", "fines herbes", "herbes", "paprika", "cumin", "origan", "thym", "cannelle", "piment", "moutarde", "bouillon"];

    public static void MapRecipeIdeas(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/fridge/ideas").WithTags("Fridge").RequireAuthorization(Features.Policy(Features.RecipeIdeas));

        g.MapGet("/status", async (HttpContext http, AppDbContext db, IRecipeIdeas ideas, IOptions<MealPhotoOptions> o, FeatureStore features, TimeProvider clock) =>
        {
            var limit = await features.LimitAsync(Features.RecipeIdeas, o.Value.RecipeDailyLimit);
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Ok(new IdeasStatus(false, 0, limit, 0));
            return Results.Ok(new IdeasStatus(ideas.Enabled, await RemainingAsync(db, p.Id, limit, clock), limit,
                await db.FridgeItems.CountAsync(x => x.ProfileId == p.Id && !x.Out)));
        });

        g.MapPost("/", async (DateOnly? today, HttpContext http, AppDbContext db, IRecipeIdeas ideas, IOptions<MealPhotoOptions> opt, FeatureStore features, NutritionEngine engine, TimeProvider clock, CancellationToken ct) =>
        {
            var limit = await features.LimitAsync(Features.RecipeIdeas, opt.Value.RecipeDailyLimit);
            if (!ideas.Enabled) return Results.Problem("Les idées de recettes ne sont pas encore offertes.", statusCode: 404);
            var p = await TrackingEndpoints.ProfileAsync(db, http);
            if (p is null) return Results.Problem("Complète ton profil d'abord.", statusCode: 409);
            var remaining = await RemainingAsync(db, p.Id, limit, clock);
            if (remaining <= 0) return Results.Problem($"Tu as atteint la limite de {limit} demandes aujourd'hui.", statusCode: 429);

            var day = today is { } d && Math.Abs(d.DayNumber - DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime).DayNumber) <= 1 ? d : DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
            var fridge = await db.FridgeItems.AsNoTracking().Include(x => x.Food).Where(x => x.ProfileId == p.Id && !x.Out).ToListAsync(ct);
            if (fridge.Count < 2) return Results.Problem("Ajoute au moins 2 aliments à ton frigo pour recevoir des idées.", statusCode: 400);
            var useFirst = fridge.Where(x => x.ExpiresOn is { } e && e.DayNumber - day.DayNumber <= 3).OrderBy(x => x.ExpiresOn).Select(x => x.Name).Take(10).ToList();
            var names = fridge.OrderBy(x => x.ExpiresOn ?? DateOnly.MaxValue).Select(x => x.Name).Distinct().Take(60).ToList();

            var t = NutritionEndpoints.TargetsFor(p, engine, clock);
            // One meal ≈ a third of the day's target.
            var request = new IdeaRequest(names, useFirst, t is null ? null : t.TargetKcal / 3, t is null ? null : t.ProteinRefG / 3);
            var result = await ideas.SuggestAsync(request, ct);
            db.RecipeIdeaUsages.Add(new RecipeIdeaUsage { ProfileId = p.Id, CreatedAt = clock.GetUtcNow() });
            await db.SaveChangesAsync(ct);
            if (result is null) return Results.Problem("Les idées ne répondent pas pour le moment. Réessaie dans un instant.", statusCode: 503);

            var list = new List<IdeaDto>();
            foreach (var idea in result) list.Add(await BuildAsync(db, p.Id, idea, fridge, engine, ct));
            return Results.Ok(new IdeasDto(list, remaining - 1));
        }).RequireRateLimiting("public");
    }

    private static async Task<int> RemainingAsync(AppDbContext db, Guid profileId, int limit, TimeProvider clock)
    {
        var since = clock.GetUtcNow().AddDays(-1);
        var used = await db.RecipeIdeaUsages.CountAsync(x => x.ProfileId == profileId && x.CreatedAt >= since);
        return Math.Max(0, limit - used);
    }

    public static bool IsBasic(string name)
    {
        var n = TextNormalizer.Normalize(name);
        return Basics.Any(b => n == b || n.StartsWith(b + " ") || n.StartsWith(b + "s ") || n == b + "s");
    }

    /// <summary>
    /// Matches each ingredient (the fridge item's food first when it comes from the fridge, else the database),
    /// converts grams to the food's unit and sums nutrition per serving. Ingredients in "units" or not found are
    /// left out of the totals (Complete = false).
    /// </summary>
    private static async Task<IdeaDto> BuildAsync(AppDbContext db, Guid profileId, RecipeIdea idea, List<FridgeItem> fridge, NutritionEngine engine, CancellationToken ct)
    {
        var ings = new List<IngredientDto>();
        double kcal = 0, prot = 0, carb = 0, fat = 0;
        var complete = true;
        foreach (var i in idea.Ingredients)
        {
            var basic = IsBasic(i.Name);
            Food? food = null;
            if (i.FromFridge)
            {
                var norm = TextNormalizer.Normalize(i.Name);
                food = fridge.Where(x => x.Food is not null && x.Food.Unit != FoodUnit.Unit)
                    .FirstOrDefault(x => TextNormalizer.Normalize(x.Name).Contains(norm) || norm.Contains(TextNormalizer.Normalize(x.Name)))?.Food;
            }
            if (food is null)
            {
                var candidates = await MealPhotoEndpoints.MatchAsync(db, i.Name, 4, profileId, ct, engine);
                food = candidates.FirstOrDefault(f => f.Unit != FoodUnit.Unit) ?? candidates.FirstOrDefault();
            }
            double? qty = null;
            if (food is not null && food.Unit != FoodUnit.Unit)
            {
                qty = engine.RoundPortion(i.Grams, food.Unit);
                var r = i.Grams / food.Portion;
                (kcal, prot, carb, fat) = (kcal + food.Kcal * r, prot + food.ProteinG * r, carb + food.CarbG * r, fat + food.FatG * r);
            }
            else if (!basic) complete = false;
            ings.Add(new IngredientDto(i.Name, i.Grams, i.FromFridge, basic, food?.Id, food?.Name, food?.Unit, qty));
        }
        var s = idea.Servings;
        return new IdeaDto(idea.Name, s, idea.Minutes, ings, idea.Steps,
            new PerServing(Math.Round(kcal / s), Math.Round(prot / s), Math.Round(carb / s), Math.Round(fat / s), complete));
    }
}
