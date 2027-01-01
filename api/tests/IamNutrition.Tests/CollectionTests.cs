using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace IamNutrition.Tests;

public sealed class CollectionTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Existing_catalogue_gets_complete_examples_once_and_keeps_editor_changes()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var settings = scope.ServiceProvider.GetRequiredService<NutritionEngine>().Settings;
        var old = new MealPlan { Name = "Plan maison" };
        db.MealPlanTemplates.Add(new MealPlanTemplate { Id = old.Id, Plan = old });
        await db.SaveChangesAsync();
        Assert.Equal(15, await TemplateSeeder.SeedAsync(db, settings, NullLogger.Instance));
        Assert.Equal(22, await TrainingSeeder.SeedProgramsAsync(db));
        db.ChangeTracker.Clear();
        var menus = await db.MealPlanTemplates.Include(t => t.Plan).ThenInclude(p => p!.Items)
            .Where(t => t.Id != old.Id).ToListAsync();
        Assert.Equal(15, menus.Count);
        Assert.All(menus, t =>
        {
            Assert.True(t.IsPublished);
            Assert.NotNull(t.ImageUrl);
            Assert.Equal(100, t.ProteinPct + t.CarbPct + t.FatPct);
            Assert.Equal(4, t.Plan!.Items.Select(i => (i.Meal, i.IsSnack)).Distinct().Count());
            Assert.Null(t.Plan.ProfileId);
        });
        var programs = await db.WorkoutTemplates.Include(t => t.Plan).ThenInclude(p => p!.Items)
            .Where(t => t.ImageUrl != null).ToListAsync();
        Assert.Equal(19, programs.Count);
        Assert.All(programs, t =>
        {
            Assert.True(t.IsPublished);
            Assert.Equal(2, t.Weeks);
            Assert.Equal(2, t.Plan!.Items.Select(i => i.DayIndex).Distinct().Count());
            Assert.Null(t.Plan.ProfileId);
        });
        menus[0].Plan!.Name = "Mon édition";
        menus[0].IsPublished = false;
        programs[0].Plan!.Name = "Mon entraînement";
        programs[0].IsPublished = false;
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        Assert.Equal(0, await TemplateSeeder.SeedAsync(db, settings, NullLogger.Instance));
        Assert.Equal(0, await TrainingSeeder.SeedProgramsAsync(db));
        Assert.Equal(14, await db.MealPlanTemplates.CountAsync(t => t.IsPublished));
        Assert.Equal(21, await db.WorkoutTemplates.CountAsync(t => t.IsPublished));
    }
}
