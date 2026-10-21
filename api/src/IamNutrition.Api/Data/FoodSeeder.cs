using System.Globalization;
using System.Text;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Data;

/// <summary>Loads Dominic's food list (Data/Seed/aliments_dom.csv) if the table is empty.</summary>
public static class FoodSeeder
{
    public const string SeedFile = "Data/Seed/aliments_dom.csv";

    public static async Task<int> SeedAsync(AppDbContext db, string contentRoot, CancellationToken ct = default)
    {
        if (await db.Foods.AnyAsync(ct)) return 0;
        var foods = Load(Path.Combine(contentRoot, SeedFile));
        db.Foods.AddRange(foods);
        await db.SaveChangesAsync(ct);
        return foods.Count;
    }

    public static List<Food> Load(string path)
    {
        var result = new List<Food>();
        using var reader = new StreamReader(path, Encoding.UTF8);
        var header = ParseLine(reader.ReadLine() ?? throw new InvalidDataException("CSV vide"));
        int Col(string name) => header.IndexOf(name) is var i and >= 0 ? i : throw new InvalidDataException($"Colonne manquante : {name}");
        int cGroup = Col("bloc"), cName = Col("aliment"), cUnit = Col("unite"), cPortion = Col("portion"), cKcal = Col("kcal"),
            cProt = Col("proteines_g"), cCarb = Col("glucides_g"), cFib = Col("fibres_g"), cFat = Col("lipides_g");

        string? line;
        var lineNo = 1;
        while ((line = reader.ReadLine()) is not null)
        {
            lineNo++;
            if (string.IsNullOrWhiteSpace(line)) continue;
            var f = ParseLine(line);
            var name = f[cName].Trim();
            result.Add(new Food
            {
                Name = name,
                NormalizedName = TextNormalizer.Normalize(name),
                Group = f[cGroup] switch
                {
                    "liste_A" => FoodGroup.Protein,
                    "liste_I" => FoodGroup.Carb,
                    "liste_Q" => FoodGroup.Fat,
                    var g => throw new InvalidDataException($"Ligne {lineNo} : bloc inconnu « {g} »"),
                },
                Unit = f[cUnit] switch
                {
                    "Gr" => FoodUnit.Gram,
                    "Ml" => FoodUnit.Milliliter,
                    "Un" => FoodUnit.Unit,
                    var u => throw new InvalidDataException($"Ligne {lineNo} : unité inconnue « {u} »"),
                },
                Portion = Num(f[cPortion]) ?? throw new InvalidDataException($"Ligne {lineNo} : portion manquante"),
                // Empty cell = 0, as in the Excel (an empty cell multiplies to 0).
                Kcal = Num(f[cKcal]) ?? 0,
                ProteinG = Num(f[cProt]) ?? 0,
                CarbG = Num(f[cCarb]) ?? 0,
                FatG = Num(f[cFat]) ?? 0,
                FibreG = Num(f[cFib]),
                Source = "dom-excel",
            });
        }
        return result;
    }

    private static double? Num(string s) =>
        string.IsNullOrWhiteSpace(s) ? null : double.Parse(s, NumberStyles.Float, CultureInfo.InvariantCulture);

    /// <summary>Minimal RFC 4180 parser (quoted fields, doubled quotes).</summary>
    internal static List<string> ParseLine(string line)
    {
        var fields = new List<string>();
        var sb = new StringBuilder();
        var quoted = false;
        for (var i = 0; i < line.Length; i++)
        {
            var c = line[i];
            if (quoted)
            {
                if (c == '"')
                {
                    if (i + 1 < line.Length && line[i + 1] == '"') { sb.Append('"'); i++; }
                    else quoted = false;
                }
                else sb.Append(c);
            }
            else if (c == '"') quoted = true;
            else if (c == ',') { fields.Add(sb.ToString()); sb.Clear(); }
            else sb.Append(c);
        }
        fields.Add(sb.ToString());
        return fields;
    }
}
