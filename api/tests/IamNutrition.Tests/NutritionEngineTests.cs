using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;

namespace IamNutrition.Tests;

public sealed class NutritionEngineTests
{
    private static NutritionEngine NewEngine(Action<NutritionSettings>? configure = null)
    {
        var s = new NutritionSettings();
        configure?.Invoke(s);
        return new NutritionEngine(s);
    }

    private static readonly NutritionProfile Man35 = new(35, Sex.M, NutritionEngine.LbToKg(180), NutritionEngine.FeetInchesToCm(5, 10), ActivityLevel.Sedentary);

    [Fact]
    public void Uses_standard_mifflin_multipliers()
    {
        var e = NewEngine();
        Assert.Equal(1.2, e.ActivityFactor(Man35));
        Assert.Equal(1.375, e.ActivityFactor(Man35 with { ActivityLevel = ActivityLevel.LightlyActive }));
        Assert.Equal(1.55, e.ActivityFactor(Man35 with { ActivityLevel = ActivityLevel.Active }));
        Assert.Equal(1.725, e.ActivityFactor(Man35 with { ActivityLevel = ActivityLevel.VeryActive, Sex = Sex.F }));
    }

    [Fact]
    public void Sedentary_man_example_from_message_to_dominic()
    {
        var t = NewEngine().Compute(Man35);
        Assert.Equal(1758, t.BmrKcal, 0);
        Assert.Equal(2109, t.MaintenanceKcal, 0);
    }

    [Fact]
    public void Exercise_is_counted_once()
    {
        var e = NewEngine();
        var without = e.Compute(Man35);
        var with = e.Compute(Man35, [new ExerciseMinutes("weights", 60)]);
        // 3.5 MET × 0.0035 × 81.65 kg × 60 min × 5 kcal/L ≈ 300 kcal
        Assert.Equal(300.05, with.ExerciseKcal, 2);
        Assert.Equal(without.MaintenanceKcal + with.ExerciseKcal, with.MaintenanceKcal, 6);
    }

    [Fact]
    public void Goal_adjustment_and_floor_are_configurable()
    {
        var e = NewEngine(s => { s.GoalAdjustmentPct[Goal.Lose] = -0.20; s.MinKcalMale = 1900; });
        var t = e.Compute(Man35 with { Goal = Goal.Lose });
        Assert.Equal(1900, t.TargetKcal); // 2109 × 0.8 = 1687 → floor 1900
        Assert.Equal(1900 * 0.20 / 9, t.FatG.Min, 6); // fat/carbs follow the target
    }

    [Theory]
    [InlineData(Goal.Maintain, 0.0)]
    [InlineData(Goal.Lose, -0.15)]
    [InlineData(Goal.Gain, 0.10)]
    public void Goal_adjustment_defaults_follow_dominic_document(Goal goal, double pct)
    {
        var t = NewEngine().Compute(Man35 with { Goal = goal });
        Assert.Equal(t.MaintenanceKcal * (1 + pct), t.TargetKcal, 6);
        Assert.Equal(pct, t.GoalAdjustmentPct, 6);
    }

    [Theory]
    [InlineData(Goal.Lose, -0.10, true)]
    [InlineData(Goal.Lose, -0.20, true)]
    [InlineData(Goal.Lose, -0.25, false)]
    [InlineData(Goal.Lose, -0.05, false)]
    [InlineData(Goal.Gain, 0.05, true)]
    [InlineData(Goal.Gain, 0.15, true)]
    [InlineData(Goal.Gain, 0.20, false)]
    [InlineData(Goal.Maintain, -0.10, false)]
    public void Chosen_adjustment_must_stay_within_the_goal_range(Goal goal, double pct, bool ok)
    {
        var e = NewEngine();
        var p = Man35 with { Goal = goal, GoalAdjustmentPct = pct };
        if (ok) Assert.Equal(e.Compute(p).MaintenanceKcal * (1 + pct), e.Compute(p).TargetKcal, 6);
        else Assert.Throws<ArgumentOutOfRangeException>(() => e.Compute(p));
    }

    [Fact]
    public void Extra_active_level_uses_factor_1_9()
        => Assert.Equal(1.9, NewEngine().Compute(Man35 with { ActivityLevel = ActivityLevel.ExtraActive }).ActivityFactor);

    [Theory]
    [InlineData(Sex.F, 1199, true)]
    [InlineData(Sex.F, 1200, false)]
    [InlineData(Sex.M, 1499, true)]
    [InlineData(Sex.M, 1500, false)]
    public void Low_calorie_alert_thresholds_do_not_change_the_target(Sex sex, double target, bool alert)
    {
        // Factor chosen so that maintenance = target exactly (maintenance goal).
        var p = Man35 with { Sex = sex };
        var factor = target / NutritionEngine.Bmr(p);
        var t = NewEngine().Compute(p with { ActivityFactorOverride = factor });
        Assert.Equal(target, t.TargetKcal, 6);
        Assert.Equal(alert, t.LowKcalAlert);
    }

    [Fact]
    public void Minors_are_refused()
        => Assert.Throws<ArgumentOutOfRangeException>(() => NewEngine().Compute(Man35 with { Age = 17 }));

    [Theory]
    [InlineData(Sex.M, 30, 38)]
    [InlineData(Sex.M, 51, 30)]
    [InlineData(Sex.F, 30, 25)]
    [InlineData(Sex.F, 60, 21)]
    public void Fibre_by_age_and_sex(Sex sex, int age, double expected) =>
        Assert.Equal(expected, NutritionEngine.FibreG(Man35 with { Sex = sex, Age = age }));

    [Fact]
    public void Unknown_exercise_is_rejected() =>
        Assert.Throws<ArgumentException>(() => NewEngine().Compute(Man35, [new ExerciseMinutes("yoga", 30)]));

    [Fact]
    public void Out_of_range_profile_is_rejected() =>
        Assert.Throws<ArgumentOutOfRangeException>(() => NewEngine().Compute(Man35 with { Age = 9 }));

    [Fact]
    public void Quantity_scales_from_reference_portion()
    {
        var food = new FoodNutrients(Portion: 75, Kcal: 194, ProteinG: 22, CarbG: 0, FatG: 11, FibreG: null);
        var r = NutritionEngine.ForQuantity(food, 150);
        Assert.Equal(388, r.Kcal);
        Assert.Equal(44, r.ProteinG);
        Assert.Equal(0, r.FibreG);
        Assert.Equal(NutrientTotals.Zero, NutritionEngine.ForQuantity(food, 0));
    }

    [Theory]
    [InlineData("Bœuf haché, maigre", "boeuf hache, maigre")]
    [InlineData("  Crème  sure légère ", "creme sure legere")]
    [InlineData("Pâtes complètes", "pates completes")]
    public void Normalizes_for_accent_insensitive_search(string input, string expected) =>
        Assert.Equal(expected, TextNormalizer.Normalize(input));

    [Fact]
    public void Seed_file_loads_all_foods_cleanly()
    {
        var foods = FoodSeeder.Load(Path.Combine(AppContext.BaseDirectory, FoodSeeder.SeedFile));
        Assert.Equal(1107, foods.Count);
        Assert.Equal(280, foods.Count(f => f.Group == FoodGroup.Protein));
        Assert.Equal(587, foods.Count(f => f.Group == FoodGroup.Carb));
        Assert.Equal(240, foods.Count(f => f.Group == FoodGroup.Fat));
        Assert.All(foods, f => Assert.True(f.Portion > 0, f.Name));
    }

    [Fact]
    public void Railway_database_url_is_converted()
    {
        var cs = DatabaseUrl.FromUrl("postgresql://postgres:p%40ss@postgres.railway.internal:5432/railway");
        Assert.Contains("Host=postgres.railway.internal", cs);
        Assert.Contains("Password=p@ss", cs);
        Assert.Contains("SSL Mode=Disable", cs);
        Assert.Contains("SSL Mode=Require", DatabaseUrl.FromUrl("postgresql://u:p@roundhouse.proxy.rlwy.net:12345/railway"));
        // Spaces / quotes around the value, connection-string format, clear errors without leaking the value.
        Assert.Contains("Host=h", DatabaseUrl.FromUrl("  'postgres://u:secret@h:5432/db'"));
        Assert.Contains("Host=h", DatabaseUrl.FromUrl("Host=h;Username=u;Password=secret;Database=db"));
        Assert.Contains("non résolue", Assert.Throws<InvalidOperationException>(() => DatabaseUrl.FromUrl("${{Postgres.DATABASE_URL}}")).Message);
        Assert.DoesNotContain("secret", Assert.Throws<InvalidOperationException>(() => DatabaseUrl.FromUrl("mysql://u:secret@h/db")).Message);
    }

    [Theory]
    [InlineData("fe", Sex.F, 30, 18)]
    [InlineData("fe", Sex.F, 55, 8)]
    [InlineData("b6", Sex.M, 60, 1.7)]
    [InlineData("k", Sex.M, 16, 3000)]
    [InlineData("vitD", Sex.F, 75, 20)]
    [InlineData("ca", Sex.M, 12, 1300)]
    public void Health_canada_recommended_intakes(string code, Sex sex, int age, double expected) =>
        Assert.Equal(expected, Micronutrients.Target(code, sex, age));
}
