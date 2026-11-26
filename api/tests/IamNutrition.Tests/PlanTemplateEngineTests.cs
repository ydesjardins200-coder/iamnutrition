using System.Text.Json;
using IamNutrition.Core.Nutrition;

namespace IamNutrition.Tests;

public sealed class PlanTemplateEngineTests
{
    private static NutritionEngine NewEngine(Action<NutritionSettings>? configure = null)
    {
        var s = new NutritionSettings();
        configure?.Invoke(s);
        return new NutritionEngine(s);
    }

    // Values per reference portion.
    private static readonly FoodNutrients Chicken = new(100, 165, 31, 0, 3.6, 0);
    private static readonly FoodNutrients Rice = new(100, 130, 2.7, 28, 0.3, 0.4);
    private static readonly FoodNutrients Oil = new(15, 119, 0, 0, 13.5, 0);
    private static readonly FoodNutrients Egg = new(1, 72, 6.3, 0.4, 4.8, 0);

    private static List<TemplateSlot> Day() =>
    [
        new(FoodGroup.Protein, Chicken, FoodUnit.Gram, 100),
        new(FoodGroup.Protein, Egg, FoodUnit.Unit, 2),
        new(FoodGroup.Fat, Oil, FoodUnit.Milliliter, 10),
        new(FoodGroup.Carb, Rice, FoodUnit.Gram, 150),
    ];

    private static NutrientTotals Totals(IReadOnlyList<TemplateSlot> slots, IReadOnlyList<double> q) =>
        slots.Select((s, i) => NutritionEngine.ForQuantity(s.Food, q[i])).Aggregate(NutrientTotals.Zero, (a, b) => a + b);

    [Fact]
    public void Scaling_hits_the_three_macros_exactly_before_rounding()
    {
        var e = NewEngine(s => { s.TemplateRoundStepG = 0; s.TemplateRoundStepUnit = 0; });
        var day = Day();
        var q = e.ScaleDay(day, proteinG: 60, carbG: 70, fatG: 25);
        var t = Totals(day, q);
        Assert.Equal(60, t.ProteinG, 6);
        Assert.Equal(70, t.CarbG, 6);
        Assert.Equal(25, t.FatG, 6);
        // Same factor inside a group: chicken and eggs keep their ratio.
        Assert.Equal(q[0] / 100, q[1] / 2, 6);
    }

    [Fact]
    public void Scaled_portions_are_rounded_to_practical_amounts()
    {
        var e = NewEngine();
        var q = e.ScaleDay(Day(), 60, 70, 25);
        Assert.All(new[] { q[0], q[2], q[3] }, x => Assert.Equal(0, x % 5, 9));
        Assert.Equal(0, q[1] % 0.5, 9);
        Assert.Equal(5, e.RoundPortion(1, FoodUnit.Gram));
        Assert.Equal(0.5, e.RoundPortion(0.1, FoodUnit.Unit));
        Assert.Equal(1.5, e.RoundPortion(1.3, FoodUnit.Unit));
        Assert.Equal(125, e.RoundPortion(122.5, FoodUnit.Gram));
    }

    [Fact]
    public void Missing_group_falls_back_to_one_calorie_factor()
    {
        var e = NewEngine(s => { s.TemplateRoundStepG = 0; s.TemplateRoundStepUnit = 0; });
        List<TemplateSlot> day = [new(FoodGroup.Protein, Chicken, FoodUnit.Gram, 100), new(FoodGroup.Carb, Rice, FoodUnit.Gram, 100)];
        var q = e.ScaleDay(day, 50, 60, 20);
        var targetKcal = 50 * 4 + 60 * 4 + 20 * 9;
        Assert.Equal(targetKcal / (165.0 + 130.0), q[0] / 100, 6);
        Assert.Equal(q[0], q[1], 6);
    }

    [Fact]
    public void Out_of_range_factor_falls_back_and_is_clamped()
    {
        var e = NewEngine(s => { s.TemplateRoundStepG = 0; s.TemplateRoundStepUnit = 0; });
        // Fat target far too high for 10 ml of oil → per-group factor > 4 → one calorie factor, clamped to 4.
        var q = e.ScaleDay(Day(), 400, 900, 300);
        Assert.Equal(400, q[0], 6);
        Assert.Equal(8, q[1], 6);
    }

    [Fact]
    public void Template_targets_use_maintenance_and_the_split()
    {
        var e = NewEngine();
        var user = e.Compute(new NutritionProfile(35, Sex.M, 80, 178, ActivityLevel.Active, Goal.Lose));
        var t = e.ForTemplate(user, Sex.M, -0.15, new MacroSplit(0.35, 0.35, 0.30));
        Assert.Equal(user.MaintenanceKcal * 0.85, t.TargetKcal, 6);
        Assert.Equal(t.TargetKcal * 0.35 / 4, t.ProteinG, 6);
        Assert.Equal(t.TargetKcal * 0.30 / 9, t.FatG, 6);
        Assert.Throws<ArgumentOutOfRangeException>(() => e.ForTemplate(user, Sex.M, -0.30, new MacroSplit(0.35, 0.35, 0.30)));
        Assert.Throws<ArgumentOutOfRangeException>(() => e.ForTemplate(user, Sex.M, 0, new MacroSplit(0.5, 0.5, 0.3)));
        Assert.Equal(new AdjustmentRange(-0.20, 0.15), e.TemplateAdjustmentRange());
    }

    [Fact]
    public void Projection_is_a_range_from_the_calorie_gap()
    {
        var e = NewEngine();
        var p = e.Projection(2200, 2200 * 0.85)!;
        var full = -330.0 * 7 / 7700;
        Assert.Equal(full, p.WeeklyMinKg, 6);
        Assert.Equal(full / 2, p.WeeklyMaxKg, 6);
        Assert.Equal(full * 4, p.Over(4).WeeklyMinKg, 6);
        var gain = e.Projection(2200, 2420)!;
        Assert.True(gain.WeeklyMinKg > 0 && gain.WeeklyMinKg < gain.WeeklyMaxKg);
        Assert.Null(e.Projection(2200, 2200));
    }

    /// <summary>Shared with web/src/lib/engine.test.ts so the backup engine scales templates the same way.</summary>
    [Fact]
    public void Template_fixture_parity()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "Fixtures", "template-scaling-cases.json");
        using var doc = JsonDocument.Parse(File.ReadAllText(path));
        var e = NewEngine();
        foreach (var c in doc.RootElement.EnumerateArray())
        {
            var slots = c.GetProperty("slots").EnumerateArray().Select(s => new TemplateSlot(
                Enum.Parse<FoodGroup>(s.GetProperty("group").GetString()!),
                new FoodNutrients(s.GetProperty("portion").GetDouble(), s.GetProperty("kcal").GetDouble(), s.GetProperty("protein").GetDouble(),
                    s.GetProperty("carb").GetDouble(), s.GetProperty("fat").GetDouble(), 0),
                Enum.Parse<FoodUnit>(s.GetProperty("unit").GetString()!),
                s.GetProperty("quantity").GetDouble())).ToList();
            var t = c.GetProperty("targets");
            var q = e.ScaleDay(slots, t.GetProperty("protein").GetDouble(), t.GetProperty("carb").GetDouble(), t.GetProperty("fat").GetDouble());
            var expected = c.GetProperty("expected").EnumerateArray().Select(x => x.GetDouble()).ToList();
            Assert.Equal(expected, q);
        }
    }

    private static readonly FoodNutrients Tuna = new(85, 99, 22, 0, 0.7, 0);
    private static readonly FoodNutrients Quinoa = new(100, 120, 4.4, 21, 1.9, 2.8);
    private static readonly FoodNutrients Lettuce = new(100, 15, 1.4, 2.9, 0.2, 1.3);
    private static readonly FoodNutrients Bacon = new(100, 540, 37, 1.4, 42, 0);

    [Fact]
    public void Equivalent_keeps_the_key_macro_and_rounds()
    {
        var e = NewEngine();
        // 100 g chicken = 31 g protein → tuna: 31 / 22 × 85 ≈ 119.8 → 120 g.
        Assert.Equal(120, e.EquivalentQuantity(FoodGroup.Protein, Chicken, 100, Tuna, FoodUnit.Gram));
        // 150 g rice = 42 g carbs → quinoa: 200 g.
        Assert.Equal(200, e.EquivalentQuantity(FoodGroup.Carb, Rice, 150, Quinoa, FoodUnit.Gram));
        // Units to the half: 2 eggs (12.6 g protein) → the same food stays 2.
        Assert.Equal(2, e.EquivalentQuantity(FoodGroup.Protein, Egg, 2, Egg, FoodUnit.Unit));
    }

    [Fact]
    public void Equivalent_rejects_far_off_foods()
    {
        var e = NewEngine();
        Assert.Null(e.EquivalentQuantity(FoodGroup.Carb, Rice, 150, Lettuce, FoodUnit.Gram)); // too many portions
        Assert.Null(e.EquivalentQuantity(FoodGroup.Protein, Chicken, 100, Bacon, FoodUnit.Gram)); // far more calories
        Assert.Null(e.EquivalentQuantity(FoodGroup.Protein, Chicken, 100, Egg, FoodUnit.Unit)); // 5 eggs: twice the calories
        Assert.Null(e.EquivalentQuantity(FoodGroup.Carb, Chicken, 100, Rice, FoodUnit.Gram));
    }

    [Fact]
    public void Fill_covers_what_is_left_within_the_calories()
    {
        var e = NewEngine();
        // 20 g left → 65 g chicken (20.2 g protein).
        Assert.Equal(65, e.FillQuantity(20, 800, Chicken, FoodUnit.Gram));
        // 80 g left: capped at 35 g → 115 g.
        Assert.Equal(115, e.FillQuantity(80, 800, Chicken, FoodUnit.Gram));
        // Not enough calories left.
        Assert.Null(e.FillQuantity(30, 50, Chicken, FoodUnit.Gram));
        // Nothing left.
        Assert.Null(e.FillQuantity(0.5, 800, Chicken, FoodUnit.Gram));
        // Units: at most 4 (35 g of protein from eggs would be 5.5 eggs).
        Assert.Null(e.FillQuantity(35, 2000, Egg, FoodUnit.Unit));
        Assert.Equal(2, e.FillQuantity(12, 800, Egg, FoodUnit.Unit));
    }
}
