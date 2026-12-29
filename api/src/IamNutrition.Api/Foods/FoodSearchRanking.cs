using System.Globalization;
using IamNutrition.Api.Data;

namespace IamNutrition.Api.Foods;

/// <summary>
/// Order of the food search, and the foods proposed to a member who has not logged anything yet.
/// Display only: nothing here computes a nutrition value. "Everyday" is Dominic's list of usual foods
/// (<c>NutritionSettings.EverydayFoods</c>), already used by "Remplacer" and by the photo and sentence matching.
/// </summary>
public static class FoodSearchRanking
{
    /// <summary>What the ranking needs to know about a food. Extra: restaurant food and treats (USDA), after Dominic's list.</summary>
    public sealed record Candidate(int Id, string NormalizedName, string Name, bool Mine, bool Extra);

    private static readonly StringComparer ByName = StringComparer.Create(CultureInfo.GetCultureInfo("fr-CA"), ignoreCase: true);

    /// <summary>
    /// Ids of the best matches, in order. Four tiers:
    /// 0. the name starts with the query and the food is the member's own or an everyday food
    ///    ("poulet" gives the chicken breast, not the butter chicken);
    /// 1. everyday foods whose defining words (the entry of the everyday list) hold every word of the query
    ///    ("poitrine de poulet" gives "Poulet à griller, poitrine…" before the fried chicken of a restaurant whose
    ///    name starts with those words; "lait" does not bring up a bread "fait avec lait 2%");
    /// 2. other names that start with the query; 3. the rest.
    /// Inside a tier: the member's own foods, the name where a word of the query comes earliest, the query as a
    /// whole word ("lait" before "laitue", "pomme" before "pommes de terre, frites"), Dominic's list before the
    /// extra foods, then the shortest name.
    /// </summary>
    public static List<int> Rank(IEnumerable<Candidate> candidates, string normalizedQuery, IReadOnlyList<string> everydayFoods, int take)
    {
        var words = normalizedQuery.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        int Tier(Candidate c)
        {
            var starts = c.NormalizedName.StartsWith(normalizedQuery, StringComparison.Ordinal);
            var entry = everydayFoods.FirstOrDefault(p => c.NormalizedName.StartsWith(p, StringComparison.Ordinal));
            if (starts && (c.Mine || entry is not null)) return 0;
            if (entry is not null && words.All(w => entry.Contains(w, StringComparison.Ordinal))) return 1;
            return starts ? 2 : 3;
        }
        return candidates
            .OrderBy(Tier)
            .ThenBy(c => c.Mine ? 0 : 1)
            .ThenBy(c => EarliestWord(c.NormalizedName, words))
            .ThenBy(c => StartsWithWord(c.NormalizedName, normalizedQuery) ? 0 : 1)
            .ThenBy(c => c.Extra ? 1 : 0)
            .ThenBy(c => c.Name.Length).ThenBy(c => c.Name, ByName).ThenBy(c => c.Id)
            .Take(take).Select(c => c.Id).ToList();
    }

    /// <summary>
    /// Nothing typed yet (choosing a protein in a meal plan): the member's own foods, then Dominic's everyday foods in the order of his list,
    /// one per entry, then the others. Without this, the shortest names came first: beaver, horse and bear before chicken.
    /// </summary>
    public static List<int> Browse(IEnumerable<Candidate> candidates, IReadOnlyList<string> everydayFoods, int take)
    {
        var list = candidates.OrderBy(c => c.Extra ? 1 : 0).ThenBy(c => c.Name.Length).ThenBy(c => c.Name, ByName).ThenBy(c => c.Id).ToList();
        return list.Where(c => c.Mine)
            .Concat(everydayFoods.Select(e => list.FirstOrDefault(c => !c.Mine && c.NormalizedName.StartsWith(e, StringComparison.Ordinal))).OfType<Candidate>())
            .Concat(list).Select(c => c.Id).Distinct().Take(take).ToList();
    }

    /// <summary>Where the first word of the query found in the name starts (a name without any of them comes last).</summary>
    private static int EarliestWord(string normalizedName, string[] words)
    {
        var best = int.MaxValue;
        foreach (var w in words)
        {
            var i = normalizedName.IndexOf(w, StringComparison.Ordinal);
            if (i >= 0 && i < best) best = i;
        }
        return best;
    }

    /// <summary>The name starts with the query and the query ends on a word boundary there.</summary>
    public static bool StartsWithWord(string normalizedName, string normalizedQuery) =>
        normalizedQuery.Length > 0 && normalizedName.StartsWith(normalizedQuery, StringComparison.Ordinal)
        && (normalizedName.Length == normalizedQuery.Length || !char.IsLetterOrDigit(normalizedName[normalizedQuery.Length]));

    /// <summary>
    /// A first "add a food" sheet is empty for a member with no recent food and no favourite. These are proposed
    /// then, by meal. Every entry is the start of a name taken from Dominic's everyday list, nothing else.
    /// </summary>
    public static readonly IReadOnlyDictionary<MealType, string[]> Starters = new Dictionary<MealType, string[]>
    {
        [MealType.Breakfast] = ["oeufs brouilles", "gruau", "pain de ble entier", "banane", "yogourt grec", "beurre d'arachide naturel", "bleuets", "fromage cottage"],
        [MealType.Lunch] = ["poulet a griller, poitrine, viande, rotie", "thon, chair pale, en conserve dans l'eau", "riz brun", "pain multigrain", "salade jardiniere", "tomate", "avocat", "pomme avec pelure"],
        [MealType.Dinner] = ["poulet a griller, poitrine, viande, rotie", "saumon de l'atlantique d'elevage", "boeuf hache, extra maigre", "riz brun", "pomme de terre", "brocoli", "carottes", "huile olive"],
        [MealType.Snack] = ["pomme avec pelure", "banane", "yogourt grec", "amandes", "oeuf cuit dur", "carottes", "bleuets", "fromage cottage"],
    };
}
