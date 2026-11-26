using System.Text.Json;
using IamNutrition.Api.Foods;
using IamNutrition.Core.Nutrition;

namespace IamNutrition.Tests;

public sealed class OpenFoodFactsTests
{
    private static (OffResult, OffProduct?) Parse(string json) => OpenFoodFactsClient.Parse("123", JsonDocument.Parse(json).RootElement);

    [Fact]
    public void Maps_french_name_brand_and_values_per_100()
    {
        var (r, p) = Parse("""{"product":{"product_name":"Greek yogurt","product_name_fr":"Yogourt grec","brands":"Oikos, Danone","quantity":"650 g","nutriments":{"energy-kcal_100g":97,"proteins_100g":9.2,"carbohydrates_100g":"4","fat_100g":5,"fiber_100g":0}}}""");
        Assert.Equal(OffResult.Found, r);
        Assert.Equal("Yogourt grec (Oikos)", p!.Name);
        Assert.False(p.Liquid);
        Assert.Equal(4, p.CarbG);
        var food = OpenFoodFactsClient.ToFood(p);
        Assert.Equal(FoodGroup.Fat, food.Group); // dairy: fat brings the most calories (same as Dom's "Q" group)
        Assert.Equal(FoodUnit.Gram, food.Unit);
        Assert.Equal("off", food.Source);
    }

    [Fact]
    public void Liquids_kilojoules_and_incomplete_products()
    {
        var (r, p) = Parse("""{"product":{"product_name":"Jus d'orange","quantity":"1,75 L","nutriments":{"energy_100g":188,"proteins_100g":0.7,"carbohydrates_100g":10,"fat_100g":0}}}""");
        Assert.Equal(OffResult.Found, r);
        Assert.True(p!.Liquid);
        Assert.Equal(44.9, p.Kcal);
        Assert.Equal(FoodGroup.Carb, OpenFoodFactsClient.ToFood(p).Group);
        Assert.Equal(OffResult.Incomplete, Parse("""{"product":{"product_name":"X","nutriments":{"energy-kcal_100g":100}}}""").Item1);
        Assert.Equal(OffResult.Incomplete, Parse("""{"product":{"nutriments":{}}}""").Item1);
        Assert.Equal(OffResult.NotFound, Parse("""{"status":0}""").Item1);
    }

    private const string Nutri = "\"nutriments\":{\"energy-kcal_100g\":375,\"proteins_100g\":0,\"carbohydrates_100g\":95,\"fat_100g\":1}";

    [Fact]
    public void Restaurant_food_and_treats_file_loads_with_sodium_and_servings()
    {
        var foods = IamNutrition.Api.Data.ExtraFoodSeeder.Load(Path.Combine(AppContext.BaseDirectory, IamNutrition.Api.Data.ExtraFoodSeeder.SeedFile));
        Assert.True(foods.Count > 2000);
        Assert.All(foods, f => { Assert.Equal(100, f.Portion); Assert.Equal("usda", f.Source); Assert.True(f.Kcal >= 0); });
        Assert.True(foods.Count(f => f.SodiumMg is not null) > foods.Count * 0.95);
        Assert.Contains(foods, f => f.Name.Contains("(PFK / KFC)"));
        Assert.Contains(foods, f => f.Name.Contains("(Monster)") && f.Unit == IamNutrition.Core.Nutrition.FoodUnit.Milliliter);
        Assert.All(foods.Where(f => f.ServingLabel is not null), f => Assert.True(f.ServingQuantity > 0));
        Assert.Equal(foods.Count, foods.Select(f => f.Name).Distinct().Count());
    }

    [Fact]
    public void Keeps_sodium_in_mg_saturated_fat_and_sugars()
    {
        var (_, p) = Parse("{\"product\":{\"product_name\":\"Croustilles\",\"nutriments\":{\"energy-kcal_100g\":536,\"proteins_100g\":6.5,\"carbohydrates_100g\":53,\"fat_100g\":34,\"sodium_100g\":0.52,\"saturated-fat_100g\":3.1,\"sugars_100g\":0.4}}}");
        Assert.Equal(520, p!.SodiumMg);
        Assert.Equal(3.1, p.SatFatG);
        Assert.Equal(0.4, p.SugarG);
        var f = OpenFoodFactsClient.ToFood(p);
        Assert.Equal((520.0, 3.1, 0.4), (f.SodiumMg!.Value, f.SatFatG!.Value, f.SugarG!.Value));

        var (_, none) = Parse("{\"product\":{\"product_name\":\"Eau\",\"nutriments\":{\"energy-kcal_100g\":0,\"proteins_100g\":0,\"carbohydrates_100g\":0,\"fat_100g\":0,\"sodium_100g\":-1}}}");
        Assert.Null(none!.SodiumMg);
    }

    [Theory]
    [InlineData("\"serving_size\":\"1 gomme (1,5 g)\",\"serving_quantity\":1.5", 1.5, "1 gomme")]
    [InlineData("\"serving_size\":\"2 pastilles = 3 g\",\"serving_quantity\":\"3\"", 3.0, "2 pastilles")]
    [InlineData("\"serving_size\":\"30 g\",\"serving_quantity\":30", 30.0, null)]
    [InlineData("\"serving_size\":\"250ml\"", 250.0, null)]
    [InlineData("\"serving_size\":\"1 portion\"", 0.0, null)]
    [InlineData("\"serving_quantity\":0", 0.0, null)]
    [InlineData("\"serving_quantity\":5000", 0.0, null)]
    [InlineData("\"quantity\":\"90 g\"", 0.0, null)]
    public void Keeps_the_package_serving(string fields, double qty, string? label)
    {
        var (r, p) = Parse("{\"product\":{\"product_name\":\"Mentos Pure Fresh\"," + fields + "," + Nutri + "}}");
        Assert.Equal(OffResult.Found, r);
        Assert.Equal(qty, p!.ServingQuantity);
        Assert.Equal(label, p.ServingLabel);
        var food = OpenFoodFactsClient.ToFood(p);
        Assert.Equal(100, food.Portion); // values stay per 100 g; the serving is only the default quantity
        Assert.Equal(qty, food.ServingQuantity);
    }

    [Fact]
    public void Recipe_ideas_tool_call_is_parsed_and_cleaned()
    {
        using var doc = System.Text.Json.JsonDocument.Parse("""
        {"content":[{"type":"tool_use","input":{"recipes":[
          {"name":"Poulet aux épinards","servings":20,"minutes":2,"ingredients":[{"name":"poitrine de poulet","grams":400,"from_fridge":true},{"name":"","grams":5,"from_fridge":false},{"name":"sel","grams":0,"from_fridge":false}],"steps":["Cuire.",""]},
          {"name":"Sans étapes","servings":2,"minutes":10,"ingredients":[{"name":"riz","grams":100,"from_fridge":false}],"steps":[]}]}}]}
        """);
        var ideas = IamNutrition.Api.MealPhoto.AnthropicRecipeIdeas.Parse(doc.RootElement)!;
        var r = Assert.Single(ideas);
        Assert.Equal(8, r.Servings);
        Assert.Equal(5, r.Minutes);
        Assert.Equal("poitrine de poulet", Assert.Single(r.Ingredients).Name);
        Assert.Equal(["Cuire."], r.Steps);
    }

    [Theory]
    [InlineData("4 L", 4000)]
    [InlineData("500 g", 500)]
    [InlineData("6 x 100 g", 600)]
    [InlineData("1,5 kg", 1500)]
    [InlineData("355 ml", 355)]
    [InlineData("75 cl", 750)]
    [InlineData("12 gommes", 0)]
    [InlineData(null, 0)]
    public void Package_size_is_read_in_grams_or_ml(string? quantity, double expected) =>
        Assert.Equal(expected, IamNutrition.Api.Foods.OpenFoodFactsClient.Package(quantity));

    [Theory]
    [InlineData("Petits pois surgelés (Green Giant)", "Freezer")]
    [InlineData("Lait 2 % (Natrel)", "Fridge")]
    [InlineData("Yogourt grec nature", "Fridge")]
    [InlineData("Beurre d'arachide crémeux", "Pantry")]
    [InlineData("Spaghetti (Catelli)", "Pantry")]
    public void Scanned_products_get_a_likely_location(string name, string expected) =>
        Assert.Equal(expected, IamNutrition.Api.Endpoints.FridgeEndpoints.GuessLocation(name).ToString());
}
