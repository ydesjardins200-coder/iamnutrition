using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using IamNutrition.Api.Data;
using IamNutrition.Core.Nutrition;

namespace IamNutrition.Api.Foods;

/// <summary>Product found on Open Food Facts, values per 100 g (or 100 ml).</summary>
public sealed record OffProduct(string Code, string Name, bool Liquid, double Kcal, double ProteinG, double CarbG, double FatG, double? FibreG,
    double? ServingQuantity = null, string? ServingLabel = null, double? SodiumMg = null, double? SatFatG = null, double? SugarG = null, double? PackageQuantity = null);

public enum OffResult { Found, NotFound, Incomplete, Unavailable }

/// <summary>Open Food Facts lookup by barcode (free, no key). Only the barcode leaves the server, never user data.</summary>
public interface IOpenFoodFacts
{
    Task<(OffResult Result, OffProduct? Product)> GetAsync(string code, CancellationToken ct = default);
}

public sealed partial class OpenFoodFactsClient(HttpClient http, ILogger<OpenFoodFactsClient> log) : IOpenFoodFacts
{
    private const string Fields = "code,product_name,product_name_fr,brands,quantity,serving_size,serving_quantity,nutriments";

    public async Task<(OffResult, OffProduct?)> GetAsync(string code, CancellationToken ct = default)
    {
        try
        {
            using var res = await http.GetAsync($"api/v2/product/{code}.json?fields={Fields}", ct);
            if (res.StatusCode == System.Net.HttpStatusCode.NotFound) return (OffResult.NotFound, null);
            if (!res.IsSuccessStatusCode) { log.LogWarning("Open Food Facts : statut {Status}", (int)res.StatusCode); return (OffResult.Unavailable, null); }
            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
            return Parse(code, doc.RootElement);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            log.LogWarning("Open Food Facts indisponible : {Error}", e.GetType().Name);
            return (OffResult.Unavailable, null);
        }
    }

    /// <summary>Maps the v2 answer. Incomplete when the name, calories or a macro is missing or out of range.</summary>
    public static (OffResult, OffProduct?) Parse(string code, JsonElement root)
    {
        if (!root.TryGetProperty("product", out var p) || p.ValueKind != JsonValueKind.Object) return (OffResult.NotFound, null);
        var name = Str(p, "product_name_fr") ?? Str(p, "product_name");
        if (name is null) return (OffResult.Incomplete, null);
        var brand = Str(p, "brands")?.Split(',')[0].Trim();
        if (!string.IsNullOrEmpty(brand) && !name.Contains(brand, StringComparison.OrdinalIgnoreCase)) name = $"{name} ({brand})";
        if (name.Length > 200) name = name[..200];

        if (!p.TryGetProperty("nutriments", out var n) || n.ValueKind != JsonValueKind.Object) return (OffResult.Incomplete, null);
        var kcal = Num(n, "energy-kcal_100g") ?? (Num(n, "energy_100g") is { } kj ? kj / 4.184 : null);
        var protein = Num(n, "proteins_100g");
        var carb = Num(n, "carbohydrates_100g");
        var fat = Num(n, "fat_100g");
        if (kcal is not { } k || protein is not { } pr || carb is not { } c || fat is not { } f) return (OffResult.Incomplete, null);
        if (k is < 0 or > 950 || new[] { pr, c, f }.Any(x => x is < 0 or > 100)) return (OffResult.Incomplete, null);

        var liquid = Str(p, "quantity") is { } q && LiquidRx().IsMatch(q);
        var (servingQty, servingLabel) = Serving(p);
        double? Per100(string key, double max) => Num(n, key) is { } v && v >= 0 && v <= max ? v : null;
        return (OffResult.Found, new OffProduct(code, name, liquid, Math.Round(k, 1), Math.Round(pr, 1), Math.Round(c, 1), Math.Round(f, 1),
            Num(n, "fiber_100g") is { } fi && fi is >= 0 and <= 100 ? Math.Round(fi, 1) : null, servingQty, servingLabel,
            // Open Food Facts gives sodium in g per 100 g.
            Per100("sodium_100g", 40) is { } na ? Math.Round(na * 1000) : null,
            Per100("saturated-fat_100g", 100) is { } sf ? Math.Round(sf, 1) : null,
            Per100("sugars_100g", 100) is { } su ? Math.Round(su, 1) : null,
            Package(Str(p, "quantity"))));
    }

    /// <summary>
    /// Package size in g or ml (1 ml ≈ 1 g): "4 L" → 4000, "500 g" → 500, "6 x 100 g" → 600, "1,5 kg" → 1500.
    /// 0 when it cannot be read.
    /// </summary>
    public static double Package(string? quantity)
    {
        if (quantity is null || PackageRx().Match(quantity) is not { Success: true } m) return 0;
        static double N(string s) => double.Parse(s.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture);
        var count = m.Groups[1].Success ? N(m.Groups[1].Value) : 1;
        var v = N(m.Groups[2].Value) * m.Groups[3].Value.ToLowerInvariant() switch
        {
            "kg" => 1000, "l" or "litre" or "litres" => 1000, "cl" => 10, "dl" => 100, "mg" => 0.001, _ => 1,
        };
        var total = count * v;
        return total is > 0 and <= 50000 ? Math.Round(total) : 0;
    }

    /// <summary>
    /// Serving printed on the package: quantity in g/ml (serving_quantity) and its name taken from serving_size,
    /// e.g. "1 gomme (1,5 g)" → (1.5, "1 gomme"); "30 g" → (30, null). (0, null) when the package gives none.
    /// </summary>
    public static (double Quantity, string? Label) Serving(JsonElement p)
    {
        var qty = Num(p, "serving_quantity");
        var size = Str(p, "serving_size");
        if (qty is null && size is not null && AmountRx().Match(size) is { Success: true } m
            && double.TryParse(m.Groups[1].Value.Replace(',', '.'), NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed))
            qty = parsed;
        if (qty is not { } q || q is <= 0 or > 2000) return (0, null);

        string? label = null;
        if (size is not null)
        {
            var text = ParenRx().Replace(size.Split('=')[0], "").Trim().TrimEnd(',', ';', ':').Trim();
            // Keep a name only when it is more than the amount itself ("30 g", "250ml").
            if (text.Length is > 0 and <= 40 && !OnlyAmountRx().IsMatch(text)) label = text;
        }
        return (Math.Round(q, 1), label);
    }

    /// <summary>Food for the database: per 100 g/ml, group = the macro bringing the most calories.</summary>
    public static Food ToFood(OffProduct o)
    {
        var group = new[] { (FoodGroup.Protein, o.ProteinG * 4), (FoodGroup.Carb, o.CarbG * 4), (FoodGroup.Fat, o.FatG * 9) }.MaxBy(x => x.Item2).Item1;
        return new Food
        {
            Name = o.Name, NormalizedName = TextNormalizer.Normalize(o.Name), Group = group, Unit = o.Liquid ? FoodUnit.Milliliter : FoodUnit.Gram,
            Portion = 100, Kcal = o.Kcal, ProteinG = o.ProteinG, CarbG = o.CarbG, FatG = o.FatG, FibreG = o.FibreG,
            Barcode = o.Code, Source = "off", IsActive = true,
            ServingQuantity = o.ServingQuantity ?? 0, ServingLabel = o.ServingLabel,
            SodiumMg = o.SodiumMg, SatFatG = o.SatFatG, SugarG = o.SugarG, PackageQuantity = o.PackageQuantity ?? 0,
        };
    }

    private static string? Str(JsonElement e, string name) =>
        e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String && !string.IsNullOrWhiteSpace(v.GetString()) ? v.GetString()!.Trim() : null;

    private static double? Num(JsonElement e, string name)
    {
        if (!e.TryGetProperty(name, out var v)) return null;
        if (v.ValueKind == JsonValueKind.Number) return v.GetDouble();
        if (v.ValueKind == JsonValueKind.String && double.TryParse(v.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var d)) return d;
        return null;
    }

    [GeneratedRegex(@"\d\s*(ml|cl|dl|l|litres?|liters?)\b", RegexOptions.IgnoreCase)]
    private static partial Regex LiquidRx();

    [GeneratedRegex(@"(\d+(?:[.,]\d+)?)\s*(g|ml)\b", RegexOptions.IgnoreCase)]
    private static partial Regex AmountRx();

    [GeneratedRegex(@"(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|mg|g|ml|cl|dl|litres?|l)\b", RegexOptions.IgnoreCase)]
    private static partial Regex PackageRx();

    [GeneratedRegex(@"\([^)]*\)")]
    private static partial Regex ParenRx();

    [GeneratedRegex(@"^[\d.,\s]*(g|gr|grammes?|ml|oz|cl|l)?\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex OnlyAmountRx();
}
