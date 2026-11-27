using System.Globalization;
using System.Text;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Data;

/// <summary>
/// Restaurant food, treats, snacks and drinks (USDA values via Pat's database, names cleaned up in Quebec French):
/// so members can log what they really eat and see the sodium and saturated fat it adds.
/// Values per 100 g (per 100 ml for drinks). Adds the foods missing from the database (by name), so the file can grow.
/// </summary>
public static class ExtraFoodSeeder
{
    public const string SeedFile = "Data/Seed/aliments_usda_malbouffe.csv";
    public const string Source = "usda";

    public static async Task<int> SeedAsync(AppDbContext db, string contentRoot, CancellationToken ct = default)
    {
        var path = Path.Combine(contentRoot, SeedFile);
        if (!File.Exists(path)) return 0;
        // Once: after that the list belongs to the admin (a food renamed or deleted there must not come back).
        if (await db.Foods.AnyAsync(f => f.Source == Source, ct)) return 0;
        var foods = Load(path);
        if (foods.Count == 0) return 0;
        db.Foods.AddRange(foods);
        await db.SaveChangesAsync(ct);
        return foods.Count;
    }

    public static List<Food> Load(string path)
    {
        var result = new List<Food>();
        var names = new HashSet<string>();
        using var reader = new StreamReader(path, Encoding.UTF8);
        var header = FoodSeeder.ParseLine(reader.ReadLine() ?? throw new InvalidDataException("CSV vide"));
        int Col(string name) => header.IndexOf(name) is var i and >= 0 ? i : throw new InvalidDataException($"Colonne manquante : {name}");
        int cName = Col("aliment"), cUnit = Col("unite"), cKcal = Col("kcal"), cProt = Col("proteines_g"), cCarb = Col("glucides_g"), cFat = Col("lipides_g"),
            cFib = Col("fibres_g"), cNa = Col("sodium_mg"), cSat = Col("gras_satures_g"), cSug = Col("sucres_g"), cServ = Col("portion_g"), cServName = Col("portion_nom");

        string? line;
        var lineNo = 1;
        while ((line = reader.ReadLine()) is not null)
        {
            lineNo++;
            if (string.IsNullOrWhiteSpace(line)) continue;
            var f = FoodSeeder.ParseLine(line);
            var name = f[cName].Trim();
            if (name.Length == 0 || !names.Add(name)) throw new InvalidDataException($"Ligne {lineNo} : nom vide ou en double « {name} »");
            double Req(int c) => Num(f[c]) ?? throw new InvalidDataException($"Ligne {lineNo} : valeur manquante ({header[c]})");
            var (kcal, prot, carb, fat) = (Req(cKcal), Req(cProt), Req(cCarb), Req(cFat));
            var serving = Num(f[cServ]);
            result.Add(new Food
            {
                Name = name,
                NormalizedName = TextNormalizer.Normalize(name),
                // Same rule as scanned products: the macro bringing the most calories.
                Group = new[] { (FoodGroup.Protein, prot * 4), (FoodGroup.Carb, carb * 4), (FoodGroup.Fat, fat * 9) }.MaxBy(x => x.Item2).Item1,
                Unit = f[cUnit] == "Ml" ? FoodUnit.Milliliter : FoodUnit.Gram,
                Portion = 100,
                Kcal = kcal, ProteinG = prot, CarbG = carb, FatG = fat,
                FibreG = Num(f[cFib]), SodiumMg = Num(f[cNa]), SatFatG = Num(f[cSat]), SugarG = Num(f[cSug]),
                ServingQuantity = serving is > 0 and <= 2000 ? serving : 0,
                ServingLabel = serving is > 0 and <= 2000 && f[cServName].Trim() is { Length: > 0 } s ? s : null,
                Source = Source,
                IsActive = true,
            });
        }
        return result;
    }

    private static double? Num(string s) =>
        string.IsNullOrWhiteSpace(s) ? null : double.Parse(s, NumberStyles.Float, CultureInfo.InvariantCulture);
}
