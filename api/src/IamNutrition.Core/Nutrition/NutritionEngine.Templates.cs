namespace IamNutrition.Core.Nutrition;

/// <summary>Share of calories per macro, as fractions (0.35 = 35 %). Must add up to 1.</summary>
public sealed record MacroSplit(double Protein, double Carb, double Fat);

/// <summary>Targets of a plan template for one user: calories from the user's maintenance, macros from the template's split.</summary>
public sealed record TemplateTargets(
    double MaintenanceKcal,
    double TargetKcal,
    double AdjustmentPct,
    double ProteinG,
    double CarbG,
    double FatG,
    bool LowKcalAlert);

/// <summary>Expected weight change per week, in kg (negative = loss). Min ≤ Max. An estimate, never a promise.</summary>
public sealed record WeightProjection(double WeeklyMinKg, double WeeklyMaxKg)
{
    public WeightProjection Over(int weeks) => new(WeeklyMinKg * weeks, WeeklyMaxKg * weeks);
}

/// <summary>One filled slot of a template day: the slot's group, the food and the template quantity (in the food's unit).</summary>
public sealed record TemplateSlot(FoodGroup SlotGroup, FoodNutrients Food, FoodUnit Unit, double Quantity);

public sealed partial class NutritionEngine
{
    /// <summary>Allowed calorie adjustment for a template: the widest range over all goals (−20 % to +15 % by default).</summary>
    public AdjustmentRange TemplateAdjustmentRange()
    {
        var all = Settings.GoalAdjustmentRange.Values.ToList();
        return all.Count == 0 ? new AdjustmentRange(0, 0) : new AdjustmentRange(all.Min(r => r.Min), all.Max(r => r.Max));
    }

    /// <summary>
    /// Targets of a template for a user. Calories = the user's maintenance × (1 + template adjustment), with the same floor
    /// and alert as <see cref="Compute"/>. Macros = template split of those calories.
    /// </summary>
    public TemplateTargets ForTemplate(NutritionTargets user, Sex sex, double adjustmentPct, MacroSplit split)
    {
        var r = TemplateAdjustmentRange();
        const double eps = 1e-9;
        if (adjustmentPct < r.Min - eps || adjustmentPct > r.Max + eps)
            throw new ArgumentOutOfRangeException(nameof(adjustmentPct), $"Ajustement hors de la plage permise ({r.Min:P0} à {r.Max:P0}).");
        if (SplitError(split) is { } err) throw new ArgumentOutOfRangeException(nameof(split), err);

        var target = user.MaintenanceKcal * (1 + adjustmentPct);
        var floor = sex == Sex.M ? Settings.MinKcalMale : Settings.MinKcalFemale;
        if (floor is { } f && target < f) target = f;
        var lowAlert = target < (sex == Sex.M ? Settings.LowKcalAlertMale : Settings.LowKcalAlertFemale);
        return new TemplateTargets(
            user.MaintenanceKcal, target, adjustmentPct,
            target * split.Protein / KcalPerGProtein,
            target * split.Carb / KcalPerGCarb,
            target * split.Fat / KcalPerGFat,
            lowAlert);
    }

    /// <summary>Null when the split is valid: each share between 5 % and 80 %, total 100 %.</summary>
    public static string? SplitError(MacroSplit s)
    {
        if (new[] { s.Protein, s.Carb, s.Fat }.Any(x => x < 0.05 || x > 0.80)) return "Chaque macro doit être entre 5 % et 80 %.";
        if (Math.Abs(s.Protein + s.Carb + s.Fat - 1) > 0.001) return "La répartition doit totaliser 100 %.";
        return null;
    }

    /// <summary>
    /// Expected weekly change. Theoretical = (target − maintenance) × 7 ÷ kcal per kg; the other bound = theoretical × low factor.
    /// Null at maintenance (no calorie gap): show "stable" instead.
    /// </summary>
    public WeightProjection? Projection(double maintenanceKcal, double targetKcal)
    {
        var gap = targetKcal - maintenanceKcal;
        if (Math.Abs(gap) < 1 || Settings.ProjectionKcalPerKg <= 0) return null;
        var full = gap * 7 / Settings.ProjectionKcalPerKg;
        var low = full * Settings.ProjectionLowFactor;
        return new WeightProjection(Math.Min(low, full), Math.Max(low, full));
    }

    /// <summary>
    /// Scales one template day to the target macros. Three factors, one per slot group (protein, fat, carbs), solved so the
    /// day hits the protein, carb and fat targets exactly. If the system has no solution within the allowed factors
    /// (e.g. a group is missing that day), every portion gets one calorie factor instead. Portions are then rounded.
    /// Returns the new quantities, in the same order as <paramref name="slots"/>.
    /// </summary>
    public IReadOnlyList<double> ScaleDay(IReadOnlyList<TemplateSlot> slots, double proteinG, double carbG, double fatG)
    {
        if (slots.Count == 0) return [];
        FoodGroup[] groups = [FoodGroup.Protein, FoodGroup.Fat, FoodGroup.Carb];

        // m[macro, group] = grams of the macro brought by the group's slots at template quantities.
        var m = new double[3, 3];
        foreach (var s in slots)
        {
            var g = Array.IndexOf(groups, s.SlotGroup);
            if (g < 0) continue;
            var n = ForQuantity(s.Food, s.Quantity);
            m[0, g] += n.ProteinG;
            m[1, g] += n.CarbG;
            m[2, g] += n.FatG;
        }

        var factors = Solve3(m, [proteinG, carbG, fatG]);
        double[] perGroup;
        if (factors is not null && factors.All(f => f >= Settings.TemplateScaleMinFactor && f <= Settings.TemplateScaleMaxFactor))
            perGroup = factors;
        else
        {
            var dayKcal = slots.Sum(s => ForQuantity(s.Food, s.Quantity).Kcal);
            var targetKcal = proteinG * KcalPerGProtein + carbG * KcalPerGCarb + fatG * KcalPerGFat;
            var f = dayKcal > 0 ? Math.Clamp(targetKcal / dayKcal, Settings.TemplateScaleMinFactor, Settings.TemplateScaleMaxFactor) : 1;
            perGroup = [f, f, f];
        }

        return slots.Select(s =>
        {
            var g = Array.IndexOf(groups, s.SlotGroup);
            var f = g < 0 ? 1 : perGroup[g];
            return RoundPortion(s.Quantity * f, s.Unit);
        }).ToList();
    }

    /// <summary>Grams/ml to the nearest step (minimum one step); units to the nearest half (minimum a half).</summary>
    public double RoundPortion(double quantity, FoodUnit unit)
    {
        var step = unit == FoodUnit.Unit ? Settings.TemplateRoundStepUnit : Settings.TemplateRoundStepG;
        if (step <= 0) return quantity;
        return Math.Max(step, Math.Round(quantity / step, MidpointRounding.AwayFromZero) * step);
    }

    /// <summary>Solves m·x = b by Cramer's rule; null when the system is (nearly) singular.</summary>
    private static double[]? Solve3(double[,] m, double[] b)
    {
        static double Det(double[,] a) =>
            a[0, 0] * (a[1, 1] * a[2, 2] - a[1, 2] * a[2, 1])
            - a[0, 1] * (a[1, 0] * a[2, 2] - a[1, 2] * a[2, 0])
            + a[0, 2] * (a[1, 0] * a[2, 1] - a[1, 1] * a[2, 0]);

        var det = Det(m);
        if (Math.Abs(det) < 1e-6) return null;
        var x = new double[3];
        for (var c = 0; c < 3; c++)
        {
            var a = (double[,])m.Clone();
            for (var r = 0; r < 3; r++) a[r, c] = b[r];
            x[c] = Det(a) / det;
        }
        return x;
    }
}
