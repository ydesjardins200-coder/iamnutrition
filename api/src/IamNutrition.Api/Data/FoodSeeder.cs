using System.Globalization;
using System.Text;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Data;

/// <summary>
/// Loads Dominic's food list (Data/Seed/aliments_dom.csv) if the table is empty. Optional columns: sodium_mg,
/// gras_satures_g, sucres_g (for the portion, from the Canadian Nutrient File) and cnf_id (its CNF FoodID).
/// </summary>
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

    /// <summary>
    /// For a database seeded before those columns existed: fills sodium, saturated fat, sugars and the CNF id
    /// of Dominic's foods that do not have them yet, matched by name, unit and portion. Idempotent.
    /// </summary>
    public static async Task<int> BackfillAsync(AppDbContext db, string contentRoot, CancellationToken ct = default)
    {
        // Same name can appear twice in the list (other unit or portion): match on all three.
        var byKey = Load(Path.Combine(contentRoot, SeedFile)).Where(f => f.CnfFoodId is not null)
            .GroupBy(f => (f.Name, f.Unit, f.Portion)).ToDictionary(g => g.Key, g => g.First());
        if (byKey.Count == 0) return 0;
        var todo = await db.Foods.Where(f => f.Source == "dom-excel" && f.CnfFoodId == null).ToListAsync(ct);
        var n = 0;
        foreach (var f in todo)
        {
            if (!byKey.TryGetValue((f.Name, f.Unit, f.Portion), out var s)) continue;
            (f.SodiumMg, f.SatFatG, f.SugarG, f.CnfFoodId) = (s.SodiumMg, s.SatFatG, s.SugarG, s.CnfFoodId);
            n++;
        }
        if (n > 0) await db.SaveChangesAsync(ct);
        return n;
    }

    public static List<Food> Load(string path)
    {
        var result = new List<Food>();
        using var reader = new StreamReader(path, Encoding.UTF8);
        var header = ParseLine(reader.ReadLine() ?? throw new InvalidDataException("CSV vide"));
        int Col(string name) => header.IndexOf(name) is var i and >= 0 ? i : throw new InvalidDataException($"Colonne manquante : {name}");
        int cGroup = Col("bloc"), cName = Col("aliment"), cUnit = Col("unite"), cPortion = Col("portion"), cKcal = Col("kcal"),
            cProt = Col("proteines_g"), cCarb = Col("glucides_g"), cFib = Col("fibres_g"), cFat = Col("lipides_g");
        int Opt(string name) => header.IndexOf(name);
        int cNa = Opt("sodium_mg"), cSat = Opt("gras_satures_g"), cSug = Opt("sucres_g"), cCnf = Opt("cnf_id");
        double? OptNum(List<string> f, int c) => c >= 0 && c < f.Count ? Num(f[c]) : null;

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
                SodiumMg = OptNum(f, cNa), SatFatG = OptNum(f, cSat), SugarG = OptNum(f, cSug),
                CnfFoodId = OptNum(f, cCnf) is { } cnf ? (int)cnf : null,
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
