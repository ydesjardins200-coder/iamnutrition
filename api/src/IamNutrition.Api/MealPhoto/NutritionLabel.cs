using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using IamNutrition.Core.Nutrition;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.MealPhoto;

/// <summary>
/// Values read on a Canadian "Valeur nutritive / Nutrition Facts" table, for the serving printed on it.
/// Unit = Gram or Milliliter (the serving's metric amount). Null = not printed or unreadable.
/// </summary>
public sealed record LabelValues(
    string? Name, string? ServingLabel, double Portion, FoodUnit Unit, double Kcal, double ProteinG, double CarbG, double FatG,
    double? FibreG, double? SugarG, double? SatFatG, double? SodiumMg);

public interface INutritionLabelReader
{
    bool Enabled { get; }
    Task<(PhotoResult Result, LabelValues? Values)> ReadAsync(byte[] image, string mediaType, CancellationToken ct = default);
}

public sealed class DisabledNutritionLabelReader : INutritionLabelReader
{
    public bool Enabled => false;
    public Task<(PhotoResult, LabelValues?)> ReadAsync(byte[] image, string mediaType, CancellationToken ct = default) =>
        Task.FromResult((PhotoResult.Unavailable, (LabelValues?)null));
}

/// <summary>Always reads the same granola bar label: to try the whole flow without a key.</summary>
public sealed class FakeNutritionLabelReader : INutritionLabelReader
{
    public bool Enabled => true;
    public Task<(PhotoResult, LabelValues?)> ReadAsync(byte[] image, string mediaType, CancellationToken ct = default) =>
        Task.FromResult((PhotoResult.Ok, (LabelValues?)new LabelValues("Barre tendre avoine et miel", "1 barre (35 g)", 35, FoodUnit.Gram,
            150, 3, 24, 5, 2, 9, 0.5, 95)));
}

/// <summary>Claude vision reads the table (forced tool call). The photo is analysed then discarded: never stored, never logged.</summary>
public sealed class AnthropicNutritionLabelReader(HttpClient http, IOptions<MealPhotoOptions> options, ILogger<AnthropicNutritionLabelReader> log) : INutritionLabelReader
{
    private readonly MealPhotoOptions o = options.Value;
    public bool Enabled => o.ApiKey.Length > 0;

    internal const string System =
        "Tu lis le tableau de la valeur nutritive (Valeur nutritive / Nutrition Facts, format canadien) sur la photo d'un emballage. " +
        "Recopie exactement les valeurs imprimées pour la portion indiquée en haut du tableau (pas pour 100 g, sauf si c'est la portion). " +
        "La portion : sa description telle qu'imprimée (ex. « 1 barre (35 g) », « 250 ml ») et sa quantité métrique en grammes ou en millilitres. " +
        "Sodium en milligrammes. N'invente rien : laisse de côté une valeur illisible. Nom du produit si visible, sinon vide. " +
        "Si la photo ne montre pas de tableau de valeur nutritive lisible, réponds avec not_label = true.";

    public async Task<(PhotoResult, LabelValues?)> ReadAsync(byte[] image, string mediaType, CancellationToken ct = default)
    {
        if (!Enabled) return (PhotoResult.Unavailable, null);
        var body = new JsonObject
        {
            ["model"] = o.Model,
            ["max_tokens"] = 512,
            ["system"] = System,
            ["tools"] = new JsonArray(new JsonObject
            {
                ["name"] = "report_label",
                ["description"] = "Valeurs du tableau de la valeur nutritive, pour la portion imprimée.",
                ["input_schema"] = JsonNode.Parse("""
                {"type":"object","properties":{
                  "not_label":{"type":"boolean"},
                  "name":{"type":"string"},
                  "serving_label":{"type":"string"},
                  "serving_amount":{"type":"number"},
                  "serving_unit":{"type":"string","enum":["g","ml"]},
                  "calories":{"type":"number"},
                  "fat_g":{"type":"number"},
                  "saturated_fat_g":{"type":"number"},
                  "carbohydrate_g":{"type":"number"},
                  "fibre_g":{"type":"number"},
                  "sugars_g":{"type":"number"},
                  "protein_g":{"type":"number"},
                  "sodium_mg":{"type":"number"}},
                 "required":["not_label"]}
                """),
            }),
            ["tool_choice"] = new JsonObject { ["type"] = "tool", ["name"] = "report_label" },
            ["messages"] = new JsonArray(new JsonObject
            {
                ["role"] = "user",
                ["content"] = new JsonArray(
                    new JsonObject { ["type"] = "image", ["source"] = new JsonObject { ["type"] = "base64", ["media_type"] = mediaType, ["data"] = Convert.ToBase64String(image) } },
                    new JsonObject { ["type"] = "text", ["text"] = "Lis ce tableau de la valeur nutritive." }),
            }),
        };
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "v1/messages") { Content = JsonContent.Create(body) };
            req.Headers.Add("x-api-key", o.ApiKey);
            req.Headers.Add("anthropic-version", "2023-06-01");
            using var res = await http.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) { log.LogWarning("Lecture d'étiquette : statut {Status}", (int)res.StatusCode); return (PhotoResult.Unavailable, null); }
            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
            return Parse(doc.RootElement);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            log.LogWarning("Lecture d'étiquette indisponible : {Error}", e.GetType().Name);
            return (PhotoResult.Unavailable, null);
        }
    }

    /// <summary>Reads the forced tool call. A table without serving amount or calories is treated as unreadable.</summary>
    public static (PhotoResult, LabelValues?) Parse(JsonElement root)
    {
        if (!root.TryGetProperty("content", out var content) || content.ValueKind != JsonValueKind.Array) return (PhotoResult.Unavailable, null);
        foreach (var block in content.EnumerateArray())
        {
            if (block.GetProperty("type").GetString() != "tool_use" || !block.TryGetProperty("input", out var i)) continue;
            if (i.TryGetProperty("not_label", out var nl) && nl.ValueKind == JsonValueKind.True) return (PhotoResult.NotFood, null);
            double? Num(string k, double max) => i.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Number && v.GetDouble() is >= 0 and var d && d <= max ? Math.Round(d, 1) : null;
            string? Str(string k) => i.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String && v.GetString()!.Trim() is { Length: > 0 and <= 120 } s ? s : null;
            var amount = Num("serving_amount", 5000);
            var kcal = Num("calories", 10000);
            if (amount is null or 0 || kcal is null) return (PhotoResult.NotFood, null);
            var unit = Str("serving_unit") == "ml" ? FoodUnit.Milliliter : FoodUnit.Gram;
            return (PhotoResult.Ok, new LabelValues(Str("name"), Str("serving_label"), amount.Value, unit, kcal.Value,
                Num("protein_g", 1000) ?? 0, Num("carbohydrate_g", 1000) ?? 0, Num("fat_g", 1000) ?? 0,
                Num("fibre_g", 1000), Num("sugars_g", 1000), Num("saturated_fat_g", 1000), Num("sodium_mg", 50000)));
        }
        return (PhotoResult.Unavailable, null);
    }
}
