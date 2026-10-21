namespace IamNutrition.Core.Nutrition;

/// <summary>
/// Nutrition calculations, a faithful reproduction of Dominic's Excel.
/// Reference cells are given in each method's comment. See docs/specs/excel-dom-logique.md.
/// </summary>
public sealed class NutritionEngine(NutritionSettings settings)
{
    public const double KgPerLb = 0.45359237;
    public const double CmPerFoot = 30.48;
    public const double CmPerInch = 2.54;
    public const double LitersPerOz = 0.0295735;
    public const double KcalPerGProtein = 4;
    public const double KcalPerGCarb = 4;
    public const double KcalPerGFat = 9;

    /// <summary>O2 consumed per MET in L/kg/min (3.5 ml).</summary>
    private const double O2LitersPerMetKgMin = 0.0035;
    /// <summary>Energy per liter of O2.</summary>
    private const double KcalPerLiterO2 = 5;

    public NutritionSettings Settings => settings;

    public static double LbToKg(double lb) => lb * KgPerLb;
    public static double KgToLb(double kg) => kg / KgPerLb;
    public static double FeetInchesToCm(double feet, double inches) => feet * CmPerFoot + inches * CmPerInch;

    /// <summary>Mifflin-St Jeor. "Calcul Macro" O14 (F) / O15 (H), without factor or exercise.</summary>
    public static double Bmr(NutritionProfile p) =>
        10 * p.WeightKg + 6.25 * p.HeightCm - 5 * p.Age + (p.Sex == Sex.M ? 5 : -161);

    public double ActivityFactor(NutritionProfile p)
    {
        if (p.ActivityFactorOverride is { } f) return f;
        var table = p.Sex == Sex.M ? settings.ActivityFactorsMale : settings.ActivityFactorsFemale;
        return table[p.ActivityLevel];
    }

    /// <summary>"Kcal exercice" G8: Σ MET × 0.0035 × kg × min × 5.</summary>
    public double ExerciseKcal(double weightKg, IEnumerable<ExerciseMinutes> exercises)
    {
        double total = 0;
        foreach (var e in exercises)
        {
            if (e.MinutesPerDay <= 0) continue;
            if (!settings.Exercises.TryGetValue(e.ActivityCode, out var activity))
                throw new ArgumentException($"Activité inconnue : {e.ActivityCode}", nameof(exercises));
            total += activity.Met * O2LitersPerMetKgMin * weightKg * e.MinutesPerDay * KcalPerLiterO2;
        }
        return total;
    }

    public NutritionTargets Compute(NutritionProfile p, IEnumerable<ExerciseMinutes>? exercises = null)
    {
        if (p.Age is < 14 or > 100) throw new ArgumentOutOfRangeException(nameof(p), "Âge hors limites (14 à 100 ans).");
        if (p.WeightKg is < 25 or > 350) throw new ArgumentOutOfRangeException(nameof(p), "Poids hors limites.");
        if (p.HeightCm is < 100 or > 250) throw new ArgumentOutOfRangeException(nameof(p), "Taille hors limites.");

        var bmr = Bmr(p);
        var factor = ActivityFactor(p);
        var exerciseKcal = ExerciseKcal(p.WeightKg, exercises ?? []);

        // O14/O15: (BMR × factor) + exercise. Exercise is counted ONCE.
        // Note: the Excel dashboard (U40/U56) and the plan's "Rec" column add it a second time. That bug is not reproduced.
        var maintenance = bmr * factor + exerciseKcal;

        var target = maintenance * (1 + settings.GoalAdjustmentPct.GetValueOrDefault(p.Goal));
        var floor = p.Sex == Sex.M ? settings.MinKcalMale : settings.MinKcalFemale;
        if (floor is { } f && target < f) target = f;

        // Protein: g/kg ("Calcul Macro" F10/F13, average J19/N19).
        var protein = new Range(p.WeightKg * settings.ProteinMinGPerKg, p.WeightKg * settings.ProteinMaxGPerKg);

        // Fat / carbs: % of calories ("Calcul Macro" I7:I15, L7:L15).
        var fat = new Range(target * settings.FatMinPct / KcalPerGFat, target * settings.FatMaxPct / KcalPerGFat);
        var carb = new Range(target * settings.CarbMinPct / KcalPerGCarb, target * settings.CarbMaxPct / KcalPerGCarb);

        // Water ("Calcul Eau"): 0.5 oz/lb → L → 250 ml cups.
        var waterL = KgToLb(p.WeightKg) * settings.WaterOzPerLb * LitersPerOz;

        return new NutritionTargets(
            BmrKcal: bmr,
            ActivityFactor: factor,
            ExerciseKcal: exerciseKcal,
            MaintenanceKcal: maintenance,
            TargetKcal: target,
            ProteinG: protein,
            ProteinRefG: protein.Mid,
            FatG: fat,
            CarbG: carb,
            WaterL: waterL,
            WaterCups: waterL * 1000 / 250,
            FibreG: FibreG(p),
            SleepHours: new Range(settings.SleepMinHours, settings.SleepMaxHours));
    }

    /// <summary>Fibre by age and sex ("SUPPLÉMENT RECOMMANDÉ" K31:K43; dashboard = 38/25 for ages 19–50).</summary>
    public static double FibreG(NutritionProfile p) => (p.Sex, p.Age >= 51) switch
    {
        (Sex.M, false) => 38,
        (Sex.M, true) => 30,
        (Sex.F, false) => 25,
        (Sex.F, true) => 21,
        _ => 0,
    };

    /// <summary>Values for an entered quantity: per-portion value × (quantity ÷ reference portion). "PLAN ALIMENTAIRE" B16:E16.</summary>
    public static NutrientTotals ForQuantity(FoodNutrients food, double quantity)
    {
        if (food.Portion <= 0 || quantity <= 0) return NutrientTotals.Zero;
        var ratio = quantity / food.Portion;
        return new NutrientTotals(
            food.Kcal * ratio,
            food.ProteinG * ratio,
            food.CarbG * ratio,
            food.FatG * ratio,
            (food.FibreG ?? 0) * ratio);
    }

    public static NutrientTotals Sum(IEnumerable<(FoodNutrients Food, double Quantity)> items) =>
        items.Aggregate(NutrientTotals.Zero, (acc, i) => acc + ForQuantity(i.Food, i.Quantity));
}
