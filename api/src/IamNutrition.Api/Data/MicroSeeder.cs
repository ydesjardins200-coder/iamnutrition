using System.Globalization;
using System.Text;
using IamNutrition.Core.Nutrition;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Data;

/// <summary>
/// Vitamins and minerals of the shared foods (Data/Seed/micronutriments.csv): Canadian Nutrient File values for
/// Dominic's list, USDA values (Pat's database) for restaurant food and treats; amounts for each food's portion.
/// Fills the foods that have none yet, matched by source, name, unit and portion. Idempotent.
/// </summary>
public static class MicroSeeder
{
    public const string SeedFile = "Data/Seed/micronutriments.csv";

    public static async Task<int> SeedAsync(AppDbContext db, string contentRoot, CancellationToken ct = default)
    {
        var path = Path.Combine(contentRoot, SeedFile);
        if (!File.Exists(path)) return 0;
        var rows = Load(path);
        var todo = await db.Foods.Where(f => f.OwnerProfileId == null && f.Micros == null && (f.Source == "dom-excel" || f.Source == ExtraFoodSeeder.Source)).ToListAsync(ct);
        var n = 0;
        foreach (var f in todo)
        {
            if (!rows.TryGetValue((f.Source, f.Name, f.Unit, f.Portion), out var m)) continue;
            f.Micros = m;
            n++;
        }
        if (n > 0) await db.SaveChangesAsync(ct);
        return n;
    }

    public const string GiFile = "Data/Seed/indice_glycemique.csv";

    /// <summary>Glycemic index of the shared foods (Data/Seed/indice_glycemique.csv), same matching. Idempotent.</summary>
    public static async Task<int> SeedGlycemicAsync(AppDbContext db, string contentRoot, CancellationToken ct = default)
    {
        var path = Path.Combine(contentRoot, GiFile);
        if (!File.Exists(path)) return 0;
        var rows = new Dictionary<(string, string, FoodUnit, double), int>();
        using (var reader = new StreamReader(path, Encoding.UTF8))
        {
            var header = FoodSeeder.ParseLine(reader.ReadLine() ?? throw new InvalidDataException("CSV vide"));
            int Col(string name) => header.IndexOf(name) is var i and >= 0 ? i : throw new InvalidDataException($"Colonne manquante : {name}");
            int cSrc = Col("source"), cName = Col("aliment"), cUnit = Col("unite"), cPortion = Col("portion"), cIg = Col("ig");
            string? line;
            while ((line = reader.ReadLine()) is not null)
            {
                if (string.IsNullOrWhiteSpace(line)) continue;
                var f = FoodSeeder.ParseLine(line);
                var unit = f[cUnit] switch { "Ml" => FoodUnit.Milliliter, "Un" => FoodUnit.Unit, _ => FoodUnit.Gram };
                rows.TryAdd((f[cSrc], f[cName], unit, double.Parse(f[cPortion], CultureInfo.InvariantCulture)), int.Parse(f[cIg], CultureInfo.InvariantCulture));
            }
        }
        var todo = await db.Foods.Where(f => f.OwnerProfileId == null && f.GlycemicIndex == null && (f.Source == "dom-excel" || f.Source == ExtraFoodSeeder.Source)).ToListAsync(ct);
        var n = 0;
        foreach (var f in todo)
            if (rows.TryGetValue((f.Source, f.Name, f.Unit, f.Portion), out var ig)) { f.GlycemicIndex = ig; n++; }
        if (n > 0) await db.SaveChangesAsync(ct);
        return n;
    }

    public static Dictionary<(string Source, string Name, FoodUnit Unit, double Portion), Dictionary<string, double>> Load(string path)
    {
        var result = new Dictionary<(string, string, FoodUnit, double), Dictionary<string, double>>();
        using var reader = new StreamReader(path, Encoding.UTF8);
        var header = FoodSeeder.ParseLine(reader.ReadLine() ?? throw new InvalidDataException("CSV vide"));
        int Col(string name) => header.IndexOf(name) is var i and >= 0 ? i : throw new InvalidDataException($"Colonne manquante : {name}");
        int cSrc = Col("source"), cName = Col("aliment"), cUnit = Col("unite"), cPortion = Col("portion");
        var codes = Micronutrients.All.Select(m => (m.Code, Col(m.Code))).ToList();
        string? line;
        while ((line = reader.ReadLine()) is not null)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            var f = FoodSeeder.ParseLine(line);
            var unit = f[cUnit] switch { "Ml" => FoodUnit.Milliliter, "Un" => FoodUnit.Unit, _ => FoodUnit.Gram };
            var values = new Dictionary<string, double>();
            foreach (var (code, c) in codes)
                if (!string.IsNullOrWhiteSpace(f[c])) values[code] = double.Parse(f[c], NumberStyles.Float, CultureInfo.InvariantCulture);
            result.TryAdd((f[cSrc], f[cName], unit, double.Parse(f[cPortion], CultureInfo.InvariantCulture)), values);
        }
        return result;
    }
}
