namespace IamNutrition.Core.Nutrition;

/// <summary>
/// Adjustable values for the engine. Defaults = Dominic's Excel (PLAN_ALIMENTAIRE_VRAI.xlsm).
/// Bound to the "Nutrition" section of the configuration: changeable without touching the code.
/// </summary>
public sealed class NutritionSettings
{
    /// <summary>
    /// Activity factors multiplying the BMR: standard Mifflin multipliers (decision by Dominic, 2026-10-21).
    /// The Excel used 1.0 / 1.11 / 1.25 / 1.48 (IOM coefficients), which have been replaced.
    /// </summary>
    public Dictionary<ActivityLevel, double> ActivityFactorsMale { get; set; } = new()
    {
        [ActivityLevel.Sedentary] = 1.2,
        [ActivityLevel.LightlyActive] = 1.375,
        [ActivityLevel.Active] = 1.55,
        [ActivityLevel.VeryActive] = 1.725,
    };

    public Dictionary<ActivityLevel, double> ActivityFactorsFemale { get; set; } = new()
    {
        [ActivityLevel.Sedentary] = 1.2,
        [ActivityLevel.LightlyActive] = 1.375,
        [ActivityLevel.Active] = 1.55,
        [ActivityLevel.VeryActive] = 1.725,
    };

    /// <summary>Exercise catalog (METs). Excel: "Kcal exercice".</summary>
    public Dictionary<string, ExerciseActivity> Exercises { get; set; } = new()
    {
        ["walk_5kmh"] = new("Marche 5 km/h", 4.5),
        ["jog_moderate"] = new("Jogging modéré", 7),
        ["run_10_12kmh"] = new("Course 10-12 km/h", 10.4),
        ["weights"] = new("Musculation", 3.5),
        ["stair_sim"] = new("Simulateur d'escalier", 6),
        ["bike_moderate"] = new("Vélo modéré", 6.8),
        ["bike_intense"] = new("Vélo intense", 8),
        ["step"] = new("Step", 5.5),
        ["elliptical_light"] = new("Elliptique léger", 3),
        ["elliptical_medium"] = new("Elliptique moyen", 5),
        ["elliptical_vigorous"] = new("Elliptique vigoureux", 8),
        ["weights_circuit"] = new("Musculation en circuit", 8),
    };

    /// <summary>Protein in g/kg (Excel dashboard: min F10 = 1.2, max F13 = 1.8). Same for men and women (confirmed).</summary>
    public double ProteinMinGPerKg { get; set; } = 1.2;
    public double ProteinMaxGPerKg { get; set; } = 1.8;

    /// <summary>Share of calories from fat (20–35%) and carbs (45–65%).</summary>
    public double FatMinPct { get; set; } = 0.20;
    public double FatMaxPct { get; set; } = 0.35;
    public double CarbMinPct { get; set; } = 0.45;
    public double CarbMaxPct { get; set; } = 0.65;

    /// <summary>Water: ounces per pound of body weight ("Calcul Eau" E10).</summary>
    public double WaterOzPerLb { get; set; } = 0.5;

    /// <summary>
    /// Calorie adjustment by goal, as a fraction of maintenance (e.g. -0.20).
    /// 0 for now: Dominic is sending the exact calculation.
    /// </summary>
    public Dictionary<Goal, double> GoalAdjustmentPct { get; set; } = new()
    {
        [Goal.Maintain] = 0,
        [Goal.Lose] = 0,
        [Goal.Gain] = 0,
    };

    /// <summary>Minimum calories (null = no floor). Pending with Dominic.</summary>
    public double? MinKcalMale { get; set; }
    public double? MinKcalFemale { get; set; }

    public double SleepMinHours { get; set; } = 7;
    public double SleepMaxHours { get; set; } = 9;
}

public sealed record ExerciseActivity(string Label, double Met);
