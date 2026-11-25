namespace IamNutrition.Core.Nutrition;

/// <summary>A vitamin or mineral tracked in the weekly recap. Amounts on foods are for the food's portion.</summary>
public sealed record Micronutrient(string Code, string Name, string Unit);

/// <summary>
/// Vitamins and minerals tracked, and Health Canada's Dietary Reference Intakes for them (decision by Yan,
/// 2026-11-25: Health Canada values, not another reference). RDA, or AI where no RDA exists (potassium).
/// Sources: canada.ca, "Dietary reference intakes tables: reference values for elements" and "for vitamins".
/// Life stages 14–18, 19–30, 31–50, 51–70, 70+ (no pregnancy or lactation values: the app does not ask).
/// </summary>
public static class Micronutrients
{
    public static readonly Micronutrient[] All =
    [
        new("ca", "Calcium", "mg"),
        new("fe", "Fer", "mg"),
        new("mg", "Magnésium", "mg"),
        new("k", "Potassium", "mg"),
        new("zn", "Zinc", "mg"),
        new("se", "Sélénium", "µg"),
        new("vitA", "Vitamine A", "µg"),
        new("vitC", "Vitamine C", "mg"),
        new("vitD", "Vitamine D", "µg"),
        new("vitE", "Vitamine E", "mg"),
        new("b6", "Vitamine B6", "mg"),
        new("folate", "Folate", "µg"),
        new("b12", "Vitamine B12", "µg"),
    ];

    // Per code: values for the 5 life stages above, males then females.
    private static readonly Dictionary<string, (double[] M, double[] F)> Rda = new()
    {
        ["ca"] = ([1300, 1000, 1000, 1000, 1200], [1300, 1000, 1000, 1200, 1200]),
        ["fe"] = ([11, 8, 8, 8, 8], [15, 18, 18, 8, 8]),
        ["mg"] = ([410, 400, 420, 420, 420], [360, 310, 320, 320, 320]),
        ["k"] = ([3000, 3400, 3400, 3400, 3400], [2300, 2600, 2600, 2600, 2600]),
        ["zn"] = ([11, 11, 11, 11, 11], [9, 8, 8, 8, 8]),
        ["se"] = ([55, 55, 55, 55, 55], [55, 55, 55, 55, 55]),
        ["vitA"] = ([900, 900, 900, 900, 900], [700, 700, 700, 700, 700]),
        ["vitC"] = ([75, 90, 90, 90, 90], [65, 75, 75, 75, 75]),
        ["vitD"] = ([15, 15, 15, 15, 20], [15, 15, 15, 15, 20]),
        ["vitE"] = ([15, 15, 15, 15, 15], [15, 15, 15, 15, 15]),
        ["b6"] = ([1.3, 1.3, 1.3, 1.7, 1.7], [1.2, 1.3, 1.3, 1.5, 1.5]),
        ["folate"] = ([400, 400, 400, 400, 400], [400, 400, 400, 400, 400]),
        ["b12"] = ([2.4, 2.4, 2.4, 2.4, 2.4], [2.4, 2.4, 2.4, 2.4, 2.4]),
    };

    private static int Stage(int age) => age switch { < 19 => 0, < 31 => 1, < 51 => 2, < 71 => 3, _ => 4 };

    /// <summary>Recommended daily intake for this sex and age (under 14: the 14–18 values).</summary>
    public static double Target(string code, Sex sex, int age)
    {
        var (m, f) = Rda[code];
        return (sex == Sex.M ? m : f)[Stage(age)];
    }
}
