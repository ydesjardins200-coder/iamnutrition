namespace IamNutrition.Core.Nutrition;

public sealed partial class NutritionEngine
{
    /// <summary>True when a normalized food name starts with one of <see cref="NutritionSettings.EverydayFoods"/>.</summary>
    public bool IsEveryday(string normalizedName) =>
        Settings.EverydayFoods.Any(prefix => normalizedName.StartsWith(prefix, StringComparison.Ordinal));

    /// <summary>Grams of the group's key macro (protein, carbs or fat) in a quantity of a food.</summary>
    public static double KeyMacro(FoodGroup group, FoodNutrients food, double quantity)
    {
        var n = ForQuantity(food, quantity);
        return group switch { FoodGroup.Protein => n.ProteinG, FoodGroup.Carb => n.CarbG, _ => n.FatG };
    }

    /// <summary>
    /// Quantity of <paramref name="to"/> that brings as much of the group's key macro as <paramref name="fromQuantity"/> of
    /// <paramref name="from"/>, rounded like plan portions. Null when the candidate is not a real equivalent: no key macro,
    /// more than <see cref="NutritionSettings.SwapMaxPortions"/> portions, or calories off by more than
    /// <see cref="NutritionSettings.SwapMaxKcalGap"/>.
    /// </summary>
    public double? EquivalentQuantity(FoodGroup group, FoodNutrients from, double fromQuantity, FoodNutrients to, FoodUnit toUnit)
    {
        var need = KeyMacro(group, from, fromQuantity);
        var perPortion = KeyMacro(group, to, to.Portion);
        if (need <= 0 || perPortion <= 0 || to.Portion <= 0) return null;
        var raw = need / perPortion * to.Portion;
        if (raw > to.Portion * Settings.SwapMaxPortions) return null;
        var q = RoundPortion(raw, toUnit);
        if (toUnit == FoodUnit.Unit && q > Settings.SuggestMaxUnits) return null;
        var kcalFrom = ForQuantity(from, fromQuantity).Kcal;
        var kcalTo = ForQuantity(to, q).Kcal;
        if (kcalFrom > 0 && Math.Abs(kcalTo - kcalFrom) / kcalFrom > Settings.SwapMaxKcalGap) return null;
        return q;
    }

    /// <summary>
    /// "Il te reste…": quantity of a protein food that brings what is left of the protein target (at most
    /// <see cref="NutritionSettings.FillMaxProteinG"/>), rounded like plan portions. Null when nothing is left, the food has
    /// no protein, or the portion does not fit in the calories left (+ <see cref="NutritionSettings.FillKcalMargin"/>).
    /// </summary>
    public double? FillQuantity(double proteinLeftG, double kcalLeft, FoodNutrients food, FoodUnit unit)
    {
        if (proteinLeftG < 1 || food.Portion <= 0 || food.ProteinG <= 0) return null;
        var want = Math.Min(proteinLeftG, Settings.FillMaxProteinG);
        var raw = want / food.ProteinG * food.Portion;
        var q = RoundPortion(raw, unit);
        // Rounding up a unit food can overshoot: step back while it does and a smaller step still exists.
        var step = unit == FoodUnit.Unit ? Settings.TemplateRoundStepUnit : Settings.TemplateRoundStepG;
        while (q - step >= step && ForQuantity(food, q).ProteinG > proteinLeftG + 5) q -= step;
        if (unit == FoodUnit.Unit && q > Settings.SuggestMaxUnits) return null;
        if (ForQuantity(food, q).Kcal > kcalLeft + Settings.FillKcalMargin) return null;
        return q;
    }
}
