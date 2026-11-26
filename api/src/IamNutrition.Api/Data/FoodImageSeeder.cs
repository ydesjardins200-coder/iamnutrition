using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Data;

/// <summary>
/// Photos of the shared foods (Data/Seed/photos_aliments.csv: aliment,photo). Several foods share one photo (same visual
/// subject). Files are served by the web app from /aliments/{photo}.webp (and /aliments/s/ for thumbnails).
/// Idempotent: only foods whose path differs are updated; foods with another photo (e.g. Open Food Facts) are left alone.
/// </summary>
public static class FoodImageSeeder
{
    public const string SeedFile = "Data/Seed/photos_aliments.csv";
    public const string Prefix = "/aliments/";

    public static async Task<int> SeedAsync(AppDbContext db, string contentRoot, CancellationToken ct = default)
    {
        var path = Path.Combine(contentRoot, SeedFile);
        if (!File.Exists(path)) return 0;
        var map = Load(path);
        var foods = await db.Foods.Where(f => f.OwnerProfileId == null && (f.Source == "dom-excel" || f.Source == ExtraFoodSeeder.Source)
                                              && f.EditedAt == null && (f.ImageUrl == null || f.ImageUrl.StartsWith(Prefix))).ToListAsync(ct);
        var n = 0;
        foreach (var f in foods)
        {
            if (!map.TryGetValue(f.Name, out var slug)) continue;
            var url = $"{Prefix}{slug}.webp";
            if (f.ImageUrl == url) continue;
            f.ImageUrl = url;
            n++;
        }
        if (n > 0) await db.SaveChangesAsync(ct);
        return n;
    }

    public static Dictionary<string, string> Load(string path)
    {
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        using var reader = new StreamReader(path);
        reader.ReadLine();
        while (reader.ReadLine() is { } line)
        {
            if (string.IsNullOrWhiteSpace(line)) continue;
            var f = FoodSeeder.ParseLine(line);
            if (f.Count < 2 || f[1].Length == 0) continue;
            // Slugs are ascii kebab-case only (they become file names).
            if (!f[1].All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9' or '-')) continue;
            map[f[0]] = f[1];
        }
        return map;
    }
}
