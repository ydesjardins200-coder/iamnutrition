using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

public static class FoodEndpoints
{
    public sealed record FoodDto(int Id, string Name, FoodGroup Group, FoodUnit Unit, double Portion,
        double Kcal, double ProteinG, double CarbG, double FatG, double? FibreG);

    public sealed record ComputeItem(int FoodId, double Quantity);

    internal static FoodDto ToDto(Food f) => new(f.Id, f.Name, f.Group, f.Unit, f.Portion, f.Kcal, f.ProteinG, f.CarbG, f.FatG, f.FibreG);

    public static void MapFoods(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/foods").WithTags("Foods").RequireAuthorization();

        // Accent-insensitive search; every word must appear. Results that start with the query come first.
        g.MapGet("/", async (string? q, FoodGroup? group, int? take, AppDbContext db) =>
        {
            var n = Math.Clamp(take ?? 20, 1, 50);
            var query = db.Foods.AsNoTracking().Where(f => f.IsActive);
            if (group is { } gr) query = query.Where(f => f.Group == gr);
            var norm = TextNormalizer.Normalize(q);
            foreach (var word in norm.Split(' ', StringSplitOptions.RemoveEmptyEntries))
                query = query.Where(f => f.NormalizedName.Contains(word));
            var list = await query
                .OrderBy(f => norm.Length > 0 && f.NormalizedName.StartsWith(norm) ? 0 : 1)
                .ThenBy(f => f.Name.Length).ThenBy(f => f.Name)
                .Take(n)
                .Select(f => new FoodDto(f.Id, f.Name, f.Group, f.Unit, f.Portion, f.Kcal, f.ProteinG, f.CarbG, f.FatG, f.FibreG))
                .ToListAsync();
            return Results.Ok(list);
        });

        g.MapGet("/{id:int}", async (int id, AppDbContext db) =>
            await db.Foods.AsNoTracking().Where(f => f.Id == id)
                .Select(f => new FoodDto(f.Id, f.Name, f.Group, f.Unit, f.Portion, f.Kcal, f.ProteinG, f.CarbG, f.FatG, f.FibreG))
                .FirstOrDefaultAsync() is { } f ? Results.Ok(f) : Results.NotFound());

        // Totals for a list of foods/quantities (meal, day).
        g.MapPost("/compute", async (List<ComputeItem> items, AppDbContext db) =>
        {
            if (items.Count > 200) return Results.Problem("Trop d'éléments.", statusCode: 400);
            var ids = items.Select(i => i.FoodId).Distinct().ToList();
            var foods = await db.Foods.AsNoTracking().Where(f => ids.Contains(f.Id)).ToDictionaryAsync(f => f.Id);
            var missing = ids.Where(id => !foods.ContainsKey(id)).ToList();
            if (missing.Count > 0) return Results.Problem($"Aliment(s) introuvable(s) : {string.Join(", ", missing)}", statusCode: 400);
            return Results.Ok(NutritionEngine.Sum(items.Select(i => (foods[i.FoodId].ToNutrients(), i.Quantity))));
        });
    }
}
