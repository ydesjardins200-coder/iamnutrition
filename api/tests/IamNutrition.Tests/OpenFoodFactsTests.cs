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
}
