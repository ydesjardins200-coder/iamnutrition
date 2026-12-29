using IamNutrition.Api.Foods;
using IamNutrition.Core.Nutrition;

namespace IamNutrition.Tests;

/// <summary>Order of the food search and the foods proposed for a first entry (no database needed).</summary>
public class FoodSearchRankingTests
{
    private static readonly string[] Everyday = new NutritionSettings().EverydayFoods;
    private static FoodSearchRanking.Candidate C(int id, string name, bool mine = false, bool extra = false) =>
        new(id, IamNutrition.Api.Data.TextNormalizer.Normalize(name), name, mine, extra);

    private static string[] Search(string query, params FoodSearchRanking.Candidate[] foods)
    {
        var norm = IamNutrition.Api.Data.TextNormalizer.Normalize(query);
        var words = norm.Split(' ');
        var ids = FoodSearchRanking.Rank(foods.Where(f => words.All(f.NormalizedName.Contains)), norm, Everyday, 20);
        return ids.Select(id => foods.Single(f => f.Id == id).Name).ToArray();
    }

    [Fact]
    public void Browsing_a_group_starts_with_own_then_everyday_foods()
    {
        var foods = new[] { C(1, "Ours, mijoté"), C(2, "Castor, rôti"), C(3, "Oeuf poché"), C(4, "Poulet à griller, poitrine, viande, rôtie"), C(5, "Poulet à griller, poitrine, viande, rôtie, sans sel"), C(6, "Mon pâté", mine: true) };
        Assert.Equal([6, 4, 3, 2, 1, 5], FoodSearchRanking.Browse(foods, Everyday, 20));
        Assert.Equal([6, 4], FoodSearchRanking.Browse(foods, Everyday, 2));
    }

    [Fact]
    public void Everyday_foods_come_before_shorter_names()
    {
        var names = Search("poulet",
            C(1, "Poulet au beurre"), C(2, "Poulet Général Tao/Tso"), C(3, "Poulet à griller, aile, viande et peau, rôtie"),
            C(4, "Poulet à griller, poitrine, viande, rôtie"), C(5, "Poulet haché, maigre, cuit"), C(6, "Riz frit au poulet"));
        Assert.Equal(["Poulet haché, maigre, cuit", "Poulet à griller, poitrine, viande, rôtie"], names[..2]);
        Assert.Equal("Riz frit au poulet", names[^1]); // neither everyday nor starting with the query: last
    }

    [Fact]
    public void The_query_as_a_whole_word_comes_before_a_longer_word()
    {
        Assert.Equal(["Lait écrémé", "Lait entier, 3.3% M.G.", "Laitue Boston hachée", "Laitue iceberg hachée"],
            Search("lait", C(1, "Laitue Boston hachée"), C(2, "Lait entier, 3.3% M.G."), C(3, "Laitue iceberg hachée"), C(4, "Lait écrémé")));
        // An everyday bread "fait avec lait" is not what someone typing "lait" is looking for.
        Assert.Equal(["Lait écrémé", "Pain de blé entier maison, fait avec lait 2%"],
            Search("lait", C(1, "Pain de blé entier maison, fait avec lait 2%"), C(2, "Lait écrémé")));
        Assert.Equal("Pomme avec pelure (7 cm diam)",
            Search("pomme", C(1, "Pommes de terre, frites"), C(2, "Pomme avec pelure (7 cm diam)"), C(3, "Pommes de terre, dauphinoise, maison"))[0]);
        Assert.True(FoodSearchRanking.StartsWithWord("lait", "lait"));
        Assert.True(FoodSearchRanking.StartsWithWord("poulet, pane et frit", "poulet"));
        Assert.False(FoodSearchRanking.StartsWithWord("laitue boston", "lait"));
        Assert.False(FoodSearchRanking.StartsWithWord("riz au lait", "lait"));
        Assert.False(FoodSearchRanking.StartsWithWord("lait", ""));
    }

    [Fact]
    public void With_several_words_the_name_that_starts_with_one_of_them_comes_first()
    {
        Assert.Equal(["Poulet à griller, poitrine, viande, rôtie", "Viande froide, poitrine de poulet"],
            Search("poitrine poulet", C(1, "Viande froide, poitrine de poulet"), C(2, "Poulet à griller, poitrine, viande, rôtie")));
        // An everyday food that contains the words comes before a restaurant dish whose name starts with them.
        Assert.Equal(["Poulet à griller, poitrine, viande, rôtie", "Viande froide, poitrine de poulet", "Poitrine de poulet frit (PFK / KFC)"],
            Search("poitrine de poulet", C(1, "Poitrine de poulet frit (PFK / KFC)", extra: true), C(2, "Viande froide, poitrine de poulet"), C(3, "Poulet à griller, poitrine, viande, rôtie")));
    }

    [Fact]
    public void A_members_own_food_stays_first_and_extra_foods_stay_after_dominics()
    {
        Assert.Equal(["Poulet de ma mère", "Poulet haché, maigre, cuit", "Poulet au beurre", "Poulet frit (resto)"],
            Search("poulet", C(1, "Poulet frit (resto)", extra: true), C(2, "Poulet au beurre"), C(3, "Poulet haché, maigre, cuit"), C(4, "Poulet de ma mère", mine: true)));
    }

    [Fact]
    public void The_order_is_total_so_two_searches_give_the_same_list()
    {
        var a = Search("riz", C(2, "Riz brun"), C(1, "Riz brun"), C(3, "Riz blanc"));
        var b = Search("riz", C(3, "Riz blanc"), C(1, "Riz brun"), C(2, "Riz brun"));
        Assert.Equal(a, b);
    }

    [Fact]
    public void Starter_foods_all_come_from_dominics_everyday_list()
    {
        var everyday = new NutritionSettings().EverydayFoods;
        Assert.Equal(4, FoodSearchRanking.Starters.Count);
        foreach (var (meal, prefixes) in FoodSearchRanking.Starters)
        {
            Assert.InRange(prefixes.Length, 6, 8);
            Assert.Equal(prefixes.Length, prefixes.Distinct().Count());
            foreach (var p in prefixes) Assert.True(everyday.Contains(p), $"{meal}: « {p} » is not in NutritionSettings.EverydayFoods");
        }
    }
}
