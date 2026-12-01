using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IamNutrition.Api.Data;
using IamNutrition.Api.MealPhoto;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IamNutrition.Tests;

/// <summary>Plan du revamp, phase 1: nutrition for the general public (label photo, …).</summary>
public sealed class NutritionPhase1Tests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<(HttpClient Client, string Email)> PremiumMemberAsync()
    {
        var email = $"n{Guid.NewGuid():N}@test.local";
        var c = factory.NewClient();
        (await c.PostAsJsonAsync("/api/auth/register", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Users.Where(u => u.Email == email).ExecuteUpdateAsync(x => x.SetProperty(u => u.EmailConfirmed, true));
            var user = await db.Users.SingleAsync(u => u.Email == email);
            db.Subscriptions.Add(new Subscription { UserId = user.Id, StripeCustomerId = $"cus_{Guid.NewGuid():N}", Status = "active", CurrentPeriodEnd = DateTimeOffset.UtcNow.AddDays(30) });
            await db.SaveChangesAsync();
        }
        (await c.PostAsJsonAsync("/api/auth/login?useCookies=true", new { email, password = "Password123" })).EnsureSuccessStatusCode();
        (await c.PutAsJsonAsync("/api/profile", new { firstName = "N", birthDate = "1990-01-01", sex = "F", heightCm = 165, weightKg = 60, activityLevel = "Active", goal = "Maintain", exercises = Array.Empty<object>() })).EnsureSuccessStatusCode();
        return (c, email);
    }

    private static MultipartFormDataContent Photo(string type = "image/jpeg")
    {
        var f = new ByteArrayContent([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]);
        f.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue(type);
        return new MultipartFormDataContent { { f, "photo", "etiquette.jpg" } };
    }

    [Fact]
    public async Task Label_photo_reads_the_table_and_saves_a_food_with_its_sodium()
    {
        var (c, _) = await PremiumMemberAsync();
        Assert.Equal(HttpStatusCode.Conflict, (await c.PostAsync("/api/journal/photo/label", Photo())).StatusCode); // consent first
        (await c.PutAsJsonAsync("/api/journal/photo/consent", new { consent = true })).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsync("/api/journal/photo/label", Photo("image/gif"))).StatusCode);

        var res = await c.PostAsync("/api/journal/photo/label", Photo());
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var reading = await res.Content.ReadFromJsonAsync<JsonElement>();
        var v = reading.GetProperty("values");
        Assert.Equal(35, v.GetProperty("portion").GetDouble());
        Assert.Equal("Gram", v.GetProperty("unit").GetString());
        Assert.Equal(150, v.GetProperty("kcal").GetDouble());
        // Counted like a meal photo.
        var status = await c.GetFromJsonAsync<JsonElement>("/api/journal/photo/status");
        Assert.Equal(status.GetProperty("dailyLimit").GetInt32() - 1, status.GetProperty("remainingToday").GetInt32());

        // The member checks the values and saves the food (sodium, saturated fat and sugars kept).
        var created = await c.PostAsJsonAsync("/api/my-foods/foods", new
        {
            name = v.GetProperty("name").GetString(), unit = "Gram", portion = 35, kcal = 150, proteinG = 3, carbG = 24, fatG = 5, fibreG = 2,
            sodiumMg = 95, satFatG = 0.5, sugarG = 9,
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var id = (await created.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("id").GetInt32();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var food = await db.Foods.AsNoTracking().SingleAsync(f => f.Id == id);
        Assert.Equal((95d, 0.5d, 9d), (food.SodiumMg!.Value, food.SatFatG!.Value, food.SugarG!.Value));
        Assert.Equal(HttpStatusCode.BadRequest, (await c.PostAsJsonAsync("/api/my-foods/foods", new { name = "X", unit = "Gram", portion = 35, kcal = 150, proteinG = 3, carbG = 24, fatG = 5, sodiumMg = -1 })).StatusCode);
    }

    [Fact]
    public void Label_reader_parses_the_tool_call_and_refuses_an_unreadable_table()
    {
        using var ok = JsonDocument.Parse("""
        {"content":[{"type":"tool_use","input":{"not_label":false,"name":"Lait 2 %","serving_label":"250 ml","serving_amount":250,"serving_unit":"ml",
          "calories":130,"fat_g":5,"saturated_fat_g":3,"carbohydrate_g":12,"fibre_g":0,"sugars_g":12,"protein_g":9,"sodium_mg":120}}]}
        """);
        var (r, v) = AnthropicNutritionLabelReader.Parse(ok.RootElement);
        Assert.Equal(PhotoResult.Ok, r);
        Assert.Equal(IamNutrition.Core.Nutrition.FoodUnit.Milliliter, v!.Unit);
        Assert.Equal((250d, 130d, 9d, 120d), (v.Portion, v.Kcal, v.ProteinG, v.SodiumMg!.Value));

        using var missing = JsonDocument.Parse("""{"content":[{"type":"tool_use","input":{"not_label":false,"calories":130}}]}""");
        Assert.Equal(PhotoResult.NotFood, AnthropicNutritionLabelReader.Parse(missing.RootElement).Item1);
        using var not = JsonDocument.Parse("""{"content":[{"type":"tool_use","input":{"not_label":true}}]}""");
        Assert.Equal(PhotoResult.NotFood, AnthropicNutritionLabelReader.Parse(not.RootElement).Item1);
    }
}
