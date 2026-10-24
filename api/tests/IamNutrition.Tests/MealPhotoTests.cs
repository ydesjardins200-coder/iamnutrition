using System.Text.Json;
using IamNutrition.Api.MealPhoto;

namespace IamNutrition.Tests;

public sealed class MealPhotoTests
{
    private static (PhotoResult, IReadOnlyList<DetectedFood>) Parse(string json) => AnthropicMealPhotoAnalyzer.Parse(JsonDocument.Parse(json).RootElement);

    [Fact]
    public void Reads_the_forced_tool_call_and_cleans_values()
    {
        var (r, items) = Parse("""
        {"content":[{"type":"tool_use","name":"report_foods","input":{"items":[
          {"name":"poitrine de poulet rôtie","grams":121.6,"confidence":0.9},
          {"name":"riz brun cuit","grams":5000,"confidence":1.4},
          {"name":"","grams":10,"confidence":0.5},
          {"name":"huile","grams":0,"confidence":0.3}]}}]}
        """);
        Assert.Equal(PhotoResult.Ok, r);
        Assert.Equal(2, items.Count);
        Assert.Equal(122, items[0].Grams);
        Assert.Equal(2000, items[1].Grams);
        Assert.Equal(1, items[1].Confidence);
    }

    [Fact]
    public void Not_food_and_unexpected_answers()
    {
        Assert.Equal(PhotoResult.NotFood, Parse("""{"content":[{"type":"tool_use","input":{"not_food":true,"items":[]}}]}""").Item1);
        Assert.Equal(PhotoResult.NotFood, Parse("""{"content":[{"type":"tool_use","input":{"items":[]}}]}""").Item1);
        Assert.Equal(PhotoResult.Unavailable, Parse("""{"content":[{"type":"text","text":"désolé"}]}""").Item1);
        Assert.Equal(PhotoResult.Unavailable, Parse("""{"error":{"type":"overloaded_error"}}""").Item1);
    }
}
