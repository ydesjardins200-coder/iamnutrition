using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.MealPhoto;

/// <summary>
/// Config section "MealPhoto". Provider: "Disabled" (default, the feature is hidden), "Fake" (local tests),
/// "Anthropic" (Claude vision, needs ApiKey). The photo is analysed then discarded: never stored, never logged.
/// </summary>
public sealed class MealPhotoOptions
{
    public string Provider { get; set; } = "Disabled";
    public string ApiKey { get; set; } = "";
    public string Model { get; set; } = "claude-haiku-5-5";
    public string BaseUrl { get; set; } = "https://api.anthropic.com/";
    /// <summary>Analyses per member per day (cost control).</summary>
    public int DailyLimit { get; set; } = 20;
    /// <summary>"Que cuisiner ?" requests per member per day (same key and model).</summary>
    public int RecipeDailyLimit { get; set; } = 10;
    /// <summary>"Ajout en une phrase" (text or voice) per member per day: text only, much cheaper than a photo.</summary>
    public int TextDailyLimit { get; set; } = 40;
    /// <summary>Estimated cost of one call, in US dollars (admin dashboard only; the real bill is Anthropic's).</summary>
    public decimal CostPhotoUsd { get; set; } = 0.0006m;
    public decimal CostTextUsd { get; set; } = 0.0003m;
    public decimal CostRecipeUsd { get; set; } = 0.004m;
    /// <summary>Largest accepted upload (the web app resizes to ~1024 px before sending).</summary>
    public int MaxBytes { get; set; } = 5_000_000;
}

/// <summary>One food seen on the photo: plain French name, estimated weight of the portion, confidence 0–1.</summary>
public sealed record DetectedFood(string Name, double Grams, double Confidence);

public enum PhotoResult { Ok, NotFood, Unavailable }

public interface IMealPhotoAnalyzer
{
    bool Enabled { get; }
    Task<(PhotoResult Result, IReadOnlyList<DetectedFood> Items)> AnalyzeAsync(byte[] image, string mediaType, CancellationToken ct = default);
}

public sealed class DisabledMealPhotoAnalyzer : IMealPhotoAnalyzer
{
    public bool Enabled => false;
    public Task<(PhotoResult, IReadOnlyList<DetectedFood>)> AnalyzeAsync(byte[] image, string mediaType, CancellationToken ct = default) =>
        Task.FromResult((PhotoResult.Unavailable, (IReadOnlyList<DetectedFood>)[]));
}

/// <summary>Always "sees" the same plate: to try the whole flow without a key.</summary>
public sealed class FakeMealPhotoAnalyzer : IMealPhotoAnalyzer
{
    public bool Enabled => true;
    public Task<(PhotoResult, IReadOnlyList<DetectedFood>)> AnalyzeAsync(byte[] image, string mediaType, CancellationToken ct = default) =>
        Task.FromResult((PhotoResult.Ok, (IReadOnlyList<DetectedFood>)
        [
            new("poitrine de poulet rôtie", 120, 0.9),
            new("riz brun cuit", 150, 0.8),
            new("brocoli bouilli", 80, 0.85),
            new("huile d'olive", 10, 0.4),
        ]));
}

/// <summary>Claude vision through the Messages API, with a forced tool call so the answer is structured.</summary>
public sealed class AnthropicMealPhotoAnalyzer(HttpClient http, IOptions<MealPhotoOptions> options, ILogger<AnthropicMealPhotoAnalyzer> log) : IMealPhotoAnalyzer
{
    private readonly MealPhotoOptions o = options.Value;
    public bool Enabled => o.ApiKey.Length > 0;

    internal const string System =
        "Tu analyses la photo d'un repas pour une application de nutrition au Québec. " +
        "Liste chaque aliment visible séparément (pas les plats en entier quand les ingrédients se distinguent) " +
        "avec un nom simple en français, sans marque (ex. « poitrine de poulet rôtie », « riz brun cuit », « brocoli bouilli »), " +
        "et estime le poids de la portion en grammes d'après la taille de l'assiette et des ustensiles. " +
        "Pense aux matières grasses visibles (huile, beurre, sauce) avec une confiance plus basse. " +
        "Si la photo ne montre pas de nourriture, réponds avec not_food = true et une liste vide.";

    public async Task<(PhotoResult, IReadOnlyList<DetectedFood>)> AnalyzeAsync(byte[] image, string mediaType, CancellationToken ct = default)
    {
        if (!Enabled) return (PhotoResult.Unavailable, []);
        var body = new JsonObject
        {
            ["model"] = o.Model,
            ["max_tokens"] = 1024,
            ["system"] = System,
            ["tools"] = new JsonArray(new JsonObject
            {
                ["name"] = "report_foods",
                ["description"] = "Aliments visibles sur la photo et poids estimé de chaque portion.",
                ["input_schema"] = JsonNode.Parse("""
                {"type":"object","properties":{
                  "not_food":{"type":"boolean"},
                  "items":{"type":"array","maxItems":15,"items":{"type":"object","properties":{
                    "name":{"type":"string"},
                    "grams":{"type":"number"},
                    "confidence":{"type":"number"}},
                    "required":["name","grams","confidence"]}}},
                 "required":["items"]}
                """),
            }),
            ["tool_choice"] = new JsonObject { ["type"] = "tool", ["name"] = "report_foods" },
            ["messages"] = new JsonArray(new JsonObject
            {
                ["role"] = "user",
                ["content"] = new JsonArray(
                    new JsonObject { ["type"] = "image", ["source"] = new JsonObject { ["type"] = "base64", ["media_type"] = mediaType, ["data"] = Convert.ToBase64String(image) } },
                    new JsonObject { ["type"] = "text", ["text"] = "Liste les aliments de ce repas avec le poids estimé de chaque portion." }),
            }),
        };

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "v1/messages") { Content = JsonContent.Create(body) };
            req.Headers.Add("x-api-key", o.ApiKey);
            req.Headers.Add("anthropic-version", "2023-06-01");
            using var res = await http.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) { log.LogWarning("Analyse de photo : statut {Status}", (int)res.StatusCode); return (PhotoResult.Unavailable, []); }
            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
            return Parse(doc.RootElement);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            log.LogWarning("Analyse de photo indisponible : {Error}", e.GetType().Name);
            return (PhotoResult.Unavailable, []);
        }
    }

    /// <summary>Reads the forced tool call; cleans names, clamps weights (1–2,000 g) and confidence (0–1).</summary>
    public static (PhotoResult, IReadOnlyList<DetectedFood>) Parse(JsonElement root)
    {
        if (!root.TryGetProperty("content", out var content) || content.ValueKind != JsonValueKind.Array) return (PhotoResult.Unavailable, []);
        foreach (var block in content.EnumerateArray())
        {
            if (block.GetProperty("type").GetString() != "tool_use" || !block.TryGetProperty("input", out var input)) continue;
            if (input.TryGetProperty("not_food", out var nf) && nf.ValueKind == JsonValueKind.True) return (PhotoResult.NotFood, []);
            if (!input.TryGetProperty("items", out var items) || items.ValueKind != JsonValueKind.Array) return (PhotoResult.NotFood, []);
            var list = new List<DetectedFood>();
            foreach (var it in items.EnumerateArray().Take(15))
            {
                var name = it.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String ? n.GetString()!.Trim() : "";
                if (name.Length is 0 or > 120) continue;
                var grams = it.TryGetProperty("grams", out var g) && g.ValueKind == JsonValueKind.Number ? g.GetDouble() : 0;
                var conf = it.TryGetProperty("confidence", out var c) && c.ValueKind == JsonValueKind.Number ? c.GetDouble() : 0.5;
                if (grams <= 0) continue;
                list.Add(new DetectedFood(name, Math.Clamp(Math.Round(grams), 1, 2000), Math.Clamp(conf, 0, 1)));
            }
            return list.Count == 0 ? (PhotoResult.NotFood, []) : (PhotoResult.Ok, list);
        }
        return (PhotoResult.Unavailable, []);
    }
}
