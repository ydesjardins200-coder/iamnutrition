namespace IamNutrition.Core.Nutrition;

public enum Sex { M, F }

public enum ActivityLevel { Sedentary, LightlyActive, Active, VeryActive }

/// <summary>Weight goal. Calorie adjustment is set in <see cref="NutritionSettings.GoalAdjustmentPct"/> (rule pending with Dominic).</summary>
public enum Goal { Maintain, Lose, Gain }

/// <summary>Food group, matching the three blocks of the Excel "Liste Macro" sheet.</summary>
public enum FoodGroup
{
    /// <summary>Block A: protein (meats, fish, dishes, shakes).</summary>
    Protein,
    /// <summary>Block I: carbs (grains, fruits, vegetables, drinks).</summary>
    Carb,
    /// <summary>Block Q: fat / dairy (cheeses, nuts, oils, dressings).</summary>
    Fat,
}

public enum FoodUnit { Gram, Milliliter, Unit }

public sealed record NutritionProfile(
    int Age,
    Sex Sex,
    double WeightKg,
    double HeightCm,
    ActivityLevel ActivityLevel,
    Goal Goal = Goal.Maintain,
    double? ActivityFactorOverride = null);

/// <summary>Minutes per day for an activity in the exercise catalog.</summary>
public sealed record ExerciseMinutes(string ActivityCode, double MinutesPerDay);

public readonly record struct Range(double Min, double Max)
{
    public double Mid => (Min + Max) / 2;
}

public sealed record NutritionTargets(
    double BmrKcal,
    double ActivityFactor,
    double ExerciseKcal,
    /// <summary>Maintenance expenditure = BMR × factor + exercise ("Calcul Macro" O14/O15).</summary>
    double MaintenanceKcal,
    /// <summary>Target after the goal adjustment (perte/prise) and the calorie floor.</summary>
    double TargetKcal,
    Range ProteinG,
    double ProteinRefG,
    Range FatG,
    Range CarbG,
    double WaterL,
    double WaterCups,
    double FibreG,
    Range SleepHours);

/// <summary>Nutritional values of a food for its reference portion.</summary>
public sealed record FoodNutrients(
    double Portion,
    double Kcal,
    double ProteinG,
    double CarbG,
    double FatG,
    double? FibreG);

public sealed record NutrientTotals(double Kcal, double ProteinG, double CarbG, double FatG, double FibreG)
{
    public static readonly NutrientTotals Zero = new(0, 0, 0, 0, 0);

    public static NutrientTotals operator +(NutrientTotals a, NutrientTotals b) =>
        new(a.Kcal + b.Kcal, a.ProteinG + b.ProteinG, a.CarbG + b.CarbG, a.FatG + b.FatG, a.FibreG + b.FibreG);
}
