using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.MealPhoto;

/// <summary>An ingredient of a suggested recipe: plain French name, grams for the whole recipe, from the fridge or not.</summary>
public sealed record IdeaIngredient(string Name, double Grams, bool FromFridge);

/// <summary>A recipe idea from the AI: no nutrition values (they are computed from our food database).</summary>
public sealed record RecipeIdea(string Name, int Servings, int Minutes, List<IdeaIngredient> Ingredients, List<string> Steps);

/// <summary>What the member has, the items to use first, and the rough target per serving.</summary>
public sealed record IdeaRequest(List<string> Fridge, List<string> UseFirst, double? KcalPerServing, double? ProteinPerServing);

public interface IRecipeIdeas
{
    bool Enabled { get; }
    Task<IReadOnlyList<RecipeIdea>?> SuggestAsync(IdeaRequest request, CancellationToken ct = default);
}

public sealed class DisabledRecipeIdeas : IRecipeIdeas
{
    public bool Enabled => false;
    public Task<IReadOnlyList<RecipeIdea>?> SuggestAsync(IdeaRequest request, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<RecipeIdea>?>(null);
}

/// <summary>Same idea every time, built from the first fridge item: to try the flow without a key.</summary>
public sealed class FakeRecipeIdeas : IRecipeIdeas
{
    public bool Enabled => true;
    public Task<IReadOnlyList<RecipeIdea>?> SuggestAsync(IdeaRequest r, CancellationToken ct = default)
    {
        var main = r.UseFirst.FirstOrDefault() ?? r.Fridge.FirstOrDefault() ?? "poulet";
        return Task.FromResult<IReadOnlyList<RecipeIdea>?>(
        [
            new($"Sauté de {main.ToLowerInvariant()} et riz", 2, 25,
                [new(main, 300, true), new("riz brun cuit", 300, false), new("brocoli bouilli", 200, false), new("huile d'olive", 10, false)],
                ["Coupe les ingrédients en morceaux.", "Fais sauter dans l'huile 8 minutes.", "Sers sur le riz."]),
            new("Omelette aux légumes", 1, 10,
                [new("oeuf", 100, false), new(main, 80, true)],
                ["Bats les œufs.", "Cuis à feu moyen avec les légumes."]),
        ]);
    }
}

/// <summary>Claude (Messages API) with a forced tool call; the key and model come from the "MealPhoto" section.</summary>
public sealed class AnthropicRecipeIdeas(HttpClient http, IOptions<MealPhotoOptions> options, ILogger<AnthropicRecipeIdeas> log) : IRecipeIdeas
{
    private readonly MealPhotoOptions o = options.Value;
    public bool Enabled => o.ApiKey.Length > 0;

    internal const string System =
        "Tu proposes des idées de recettes simples pour une application de nutrition au Québec, en français du Québec. " +
        "Utilise surtout les aliments que la personne a à la maison, en priorité ceux à utiliser bientôt. " +
        "Tu peux ajouter des ingrédients de base du garde-manger (huile, sel, poivre, épices, ail, oignon) et au plus 2 autres ingrédients à acheter. " +
        "Pour chaque ingrédient : un nom simple d'aliment sans marque (ex. « poitrine de poulet », « riz brun cuit », « épinards crus »), " +
        "le poids en grammes pour toute la recette, et from_fridge = true s'il vient de la liste de la personne. " +
        "Des étapes courtes (4 à 8). Ne donne aucune valeur nutritive ni aucun conseil de santé.";

    public async Task<IReadOnlyList<RecipeIdea>?> SuggestAsync(IdeaRequest r, CancellationToken ct = default)
    {
        if (!Enabled) return null;
        var target = r.KcalPerServing is { } k
            ? $"Vise environ {Math.Round(k / 50) * 50} kcal et {Math.Round(r.ProteinPerServing ?? 25)} g de protéines par portion."
            : "";
        var prompt = $"Aliments à la maison : {string.Join(", ", r.Fridge)}.\n" +
                     (r.UseFirst.Count > 0 ? $"À utiliser bientôt : {string.Join(", ", r.UseFirst)}.\n" : "") +
                     $"Propose 3 recettes différentes. {target}";
        var body = new JsonObject
        {
            ["model"] = o.Model,
            ["max_tokens"] = 2500,
            ["system"] = System,
            ["tools"] = new JsonArray(new JsonObject
            {
                ["name"] = "propose_recipes",
                ["description"] = "Trois idées de recettes avec leurs ingrédients et leurs étapes.",
                ["input_schema"] = JsonNode.Parse("""
                {"type":"object","properties":{"recipes":{"type":"array","maxItems":3,"items":{"type":"object","properties":{
                  "name":{"type":"string"},"servings":{"type":"integer"},"minutes":{"type":"integer"},
                  "ingredients":{"type":"array","maxItems":15,"items":{"type":"object","properties":{
                    "name":{"type":"string"},"grams":{"type":"number"},"from_fridge":{"type":"boolean"}},"required":["name","grams","from_fridge"]}},
                  "steps":{"type":"array","maxItems":10,"items":{"type":"string"}}},
                  "required":["name","servings","minutes","ingredients","steps"]}}},"required":["recipes"]}
                """),
            }),
            ["tool_choice"] = new JsonObject { ["type"] = "tool", ["name"] = "propose_recipes" },
            ["messages"] = new JsonArray(new JsonObject { ["role"] = "user", ["content"] = prompt }),
        };
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "v1/messages") { Content = JsonContent.Create(body) };
            req.Headers.Add("x-api-key", o.ApiKey);
            req.Headers.Add("anthropic-version", "2023-06-01");
            using var res = await http.SendAsync(req, ct);
            if (!res.IsSuccessStatusCode) { log.LogWarning("Idées de recettes : statut {Status}", (int)res.StatusCode); return null; }
            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(ct));
            return Parse(doc.RootElement);
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            log.LogWarning("Idées de recettes indisponibles : {Error}", e.GetType().Name);
            return null;
        }
    }

    /// <summary>Reads the forced tool call; drops empty or oversized parts, clamps servings (1–8), minutes, grams (1–3,000).</summary>
    public static IReadOnlyList<RecipeIdea>? Parse(JsonElement root)
    {
        if (!root.TryGetProperty("content", out var content) || content.ValueKind != JsonValueKind.Array) return null;
        foreach (var block in content.EnumerateArray())
        {
            if (block.GetProperty("type").GetString() != "tool_use" || !block.TryGetProperty("input", out var input)) continue;
            if (!input.TryGetProperty("recipes", out var recipes) || recipes.ValueKind != JsonValueKind.Array) return null;
            var list = new List<RecipeIdea>();
            foreach (var r in recipes.EnumerateArray().Take(3))
            {
                string Str(JsonElement e, string k) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()!.Trim() : "";
                int Int(JsonElement e, string k, int def) => e.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var i) ? i : def;
                var name = Str(r, "name");
                if (name.Length is 0 or > 120) continue;
                var ingredients = new List<IdeaIngredient>();
                if (r.TryGetProperty("ingredients", out var ings) && ings.ValueKind == JsonValueKind.Array)
                    foreach (var i in ings.EnumerateArray().Take(15))
                    {
                        var n = Str(i, "name");
                        var g = i.TryGetProperty("grams", out var gv) && gv.ValueKind == JsonValueKind.Number ? gv.GetDouble() : 0;
                        if (n.Length is 0 or > 120 || g <= 0) continue;
                        ingredients.Add(new IdeaIngredient(n, Math.Clamp(Math.Round(g), 1, 3000), i.TryGetProperty("from_fridge", out var ff) && ff.ValueKind == JsonValueKind.True));
                    }
                var steps = r.TryGetProperty("steps", out var st) && st.ValueKind == JsonValueKind.Array
                    ? st.EnumerateArray().Where(s => s.ValueKind == JsonValueKind.String).Select(s => s.GetString()!.Trim()).Where(s => s.Length is > 0 and <= 400).Take(10).ToList()
                    : [];
                if (ingredients.Count == 0 || steps.Count == 0) continue;
                list.Add(new RecipeIdea(name, Math.Clamp(Int(r, "servings", 2), 1, 8), Math.Clamp(Int(r, "minutes", 30), 5, 240), ingredients, steps));
            }
            return list.Count == 0 ? null : list;
        }
        return null;
    }
}
