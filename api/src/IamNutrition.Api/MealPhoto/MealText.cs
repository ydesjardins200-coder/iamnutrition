using System.Globalization;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.MealPhoto;

/// <summary>One food named in a sentence: plain French name, estimated grams of the portion, count when the member gave one ("2 œufs").</summary>
public sealed record SpokenFood(string Name, double Grams, double? Count);

/// <summary>"J'ai mangé 2 œufs, une toast et un café au lait": the sentence becomes a list of foods. Nothing is stored.</summary>
public interface IMealTextParser
{
    bool Enabled { get; }
    /// <summary>Null when the service does not answer; an empty list when no food was recognised.</summary>
    Task<IReadOnlyList<SpokenFood>?> ParseAsync(string text, CancellationToken ct = default);
}

public sealed class DisabledMealTextParser : IMealTextParser
{
    public bool Enabled => false;
    public Task<IReadOnlyList<SpokenFood>?> ParseAsync(string text, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<SpokenFood>?>(null);
}

/// <summary>
/// Local tests without a key: splits on commas, "et", "avec"; a leading number is a count ("2 oeufs") unless followed
/// by g/ml ("150 g riz"). 100 g per food otherwise.
/// </summary>
public sealed partial class FakeMealTextParser : IMealTextParser
{
    public bool Enabled => true;

    [GeneratedRegex(@",|\bet\b|\bavec\b|\+", RegexOptions.IgnoreCase)]
    private static partial Regex Separators();
    [GeneratedRegex(@"^(?:j'ai mangé|j'ai bu|j'ai pris)\s+", RegexOptions.IgnoreCase)]
    private static partial Regex Lead();
    [GeneratedRegex(@"^(\d+(?:[.,]\d+)?)\s*(g|gr|grammes|ml)?\s+(?:de\s+|d')?(.+)$", RegexOptions.IgnoreCase)]
    private static partial Regex Amount();
    [GeneratedRegex(@"^(?:un|une|des|du|de la|de l'|le|la|les)\s+", RegexOptions.IgnoreCase)]
    private static partial Regex Article();

    public Task<IReadOnlyList<SpokenFood>?> ParseAsync(string text, CancellationToken ct = default)
    {
        var list = new List<SpokenFood>();
        foreach (var raw in Separators().Split(Lead().Replace(text.Trim(), "")))
        {
            var part = raw.Trim().TrimEnd('.');
            if (part.Length == 0) continue;
            var m = Amount().Match(part);
            if (m.Success)
            {
                var n = double.Parse(m.Groups[1].Value.Replace(',', '.'), CultureInfo.InvariantCulture);
                var name = m.Groups[3].Value.Trim();
                list.Add(m.Groups[2].Success ? new SpokenFood(name, n, null) : new SpokenFood(name, 50 * n, n));
                continue;
            }
            var article = Article().Match(part);
            var clean = Article().Replace(part, "").Trim();
            if (clean.Length == 0) continue;
            var one = article.Success && article.Value.Trim().ToLowerInvariant() is "un" or "une";
            list.Add(new SpokenFood(clean, 100, one ? 1 : null));
        }
        return Task.FromResult<IReadOnlyList<SpokenFood>?>(list);
    }
}

/// <summary>Claude (Messages API, text only) with a forced tool call; key and model from the "MealPhoto" section.</summary>
public sealed class AnthropicMealTextParser(HttpClient http, IOptions<MealPhotoOptions> options, ILogger<AnthropicMealTextParser> log) : IMealTextParser
{
    private readonly MealPhotoOptions o = options.Value;
    public bool Enabled => o.ApiKey.Length > 0;

    internal const string System =
        "Tu lis la phrase d'une personne qui décrit ce qu'elle a mangé ou bu, pour une application de nutrition au Québec. " +
        "Liste chaque aliment séparément avec un nom simple en français, sans marque (ex. « oeuf brouillé », « pain de blé entier », « café avec lait 2 % »). " +
        "Décompose les plats quand les ingrédients sont nommés. Estime le poids de chaque portion en grammes (ml pour les boissons) d'après une portion habituelle. " +
        "Si la personne donne un nombre d'unités (« 2 oeufs », « une toast », « une banane »), mets-le dans count. " +
        "Comprends le français québécois parlé (toast, liqueur, déjeuner = repas du matin). " +
        "Si la phrase ne parle pas de nourriture, réponds avec une liste vide.";

    public async Task<IReadOnlyList<SpokenFood>?> ParseAsync(string text, CancellationToken ct = default)
    {
        if (!Enabled) return null;
        var body = new JsonObject
        {
            ["model"] = o.Model,
            ["max_tokens"] = 800,
            ["system"] = System,
            ["tools"] = new JsonArray(new JsonObject
            {
                ["name"] = "log_foods",
                ["description"] = "Aliments nommés dans la phrase, avec le poids estimé de chaque portion.",
                ["input_schema"] = JsonNode.Parse("""
                {"type":"object","properties":{
                  "items":{"type":"array","maxItems":15,"items":{"type":"object","properties":{
                    "name":{"type":"string"},
                    "grams":{"type":"number"},
                    "count":{"type":"number"}},
                    "required":["name","grams"]}}},
                 "required":["items"]}
                """),
            }),
            ["tool_choice"] = new JsonObject { ["type"] = "tool", ["name"] = "log_foods" },
            ["messages"] = new JsonArray(new JsonObject { ["role"] = "user", ["content"] = text }),
        };
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "v1/messages") { Content = JsonContent.Create(body) };
            req.Headers.Add("x-api-key", o.ApiKey);
            req.Headers.Add("anthropic-version", "2023-06-01");
            using var res = await http.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) { log.LogWarning("Ajout en une phrase : statut {Status}", (int)res.StatusCode); return null; }
            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
            return Parse(doc.RootElement);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            log.LogWarning("Ajout en une phrase indisponible : {Error}", e.GetType().Name);
            return null;
        }
    }

    /// <summary>Reads the forced tool call; clamps grams (1–2,000) and counts (0.5–20).</summary>
    public static IReadOnlyList<SpokenFood>? Parse(JsonElement root)
    {
        if (!root.TryGetProperty("content", out var content) || content.ValueKind != JsonValueKind.Array) return null;
        foreach (var block in content.EnumerateArray())
        {
            if (block.GetProperty("type").GetString() != "tool_use" || !block.TryGetProperty("input", out var input)) continue;
            if (!input.TryGetProperty("items", out var items) || items.ValueKind != JsonValueKind.Array) return [];
            var list = new List<SpokenFood>();
            foreach (var it in items.EnumerateArray().Take(15))
            {
                var name = it.TryGetProperty("name", out var n) && n.ValueKind == JsonValueKind.String ? n.GetString()!.Trim() : "";
                if (name.Length is 0 or > 120) continue;
                var grams = it.TryGetProperty("grams", out var g) && g.ValueKind == JsonValueKind.Number ? g.GetDouble() : 0;
                if (grams <= 0) continue;
                double? count = it.TryGetProperty("count", out var c) && c.ValueKind == JsonValueKind.Number && c.GetDouble() > 0 ? Math.Clamp(c.GetDouble(), 0.5, 20) : null;
                list.Add(new SpokenFood(name, Math.Clamp(Math.Round(grams), 1, 2000), count));
            }
            return list;
        }
        return null;
    }
}
