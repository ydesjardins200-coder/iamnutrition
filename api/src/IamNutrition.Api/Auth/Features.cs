using IamNutrition.Api.Data;
using IamNutrition.Api.MealPhoto;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Options;

namespace IamNutrition.Api.Auth;

/// <summary>A feature the admin can move between Free and Premium, with an optional daily limit.</summary>
public sealed record FeatureDef(string Code, string Label, string Description, bool DefaultPremium, Func<MealPhotoOptions, int?> DefaultLimit);

/// <summary>Free / Premium per feature (Admin › Forfaits). Defaults below; changes are stored in FeatureSettings.</summary>
public static class Features
{
    public const string MealPhoto = "meal-photo";
    public const string Sentence = "sentence";
    public const string RecipeIdeas = "recipe-ideas";
    public const string MealPlans = "meal-plans";
    public const string PlanTemplates = "plan-templates";
    public const string TrainingPlans = "training-plans";
    public const string TrainingPrograms = "training-programs";
    public const string GuidedSession = "guided-session";
    public const string ExerciseProgress = "exercise-progress";
    public const string Micronutrients = "micronutrients";
    public const string ProPlans = "pro-plans";

    public static readonly FeatureDef[] All =
    [
        new(MealPhoto, "Photo du repas", "L'IA reconnaît les aliments sur une photo.", true, o => o.DailyLimit),
        new(Sentence, "Repas en une phrase", "On dicte ou on écrit son repas, l'IA trouve les aliments.", true, o => o.TextDailyLimit),
        new(RecipeIdeas, "Que cuisiner ?", "Idées de recettes avec ce qu'il y a dans le frigo.", true, o => o.RecipeDailyLimit),
        new(PlanTemplates, "Suivre un plan type", "Commencer ou copier un plan type, avec l'épicerie et le suivi.", true, _ => null),
        new(MealPlans, "Mes plans de repas", "Créer et modifier ses propres plans, liste d'épicerie.", true, _ => null),
        new(TrainingPlans, "Mes plans d'entraînement", "Créer et suivre son propre plan d'entraînement de la semaine.", false, _ => null),
        new(GuidedSession, "Séance guidée", "Faire la séance du jour une série à la fois : minuterie de repos, dernière fois, records. Noter ses séances reste gratuit.", true, _ => null),
        new(ExerciseProgress, "Progression par exercice", "Record, gain depuis la première fois et courbe pour chaque exercice. Les séances notées restent visibles jour par jour, gratuitement.", true, _ => null),
        new(ProPlans, "Plan préparé par un professionnel", "Suivre le plan d'un pro lié au compte. Voir qu'un plan est prêt reste gratuit.", true, _ => null),
        new(Micronutrients, "Vitamines et minéraux", "Bilan de la semaine : vitamines et minéraux comparés aux apports recommandés, avec les aliments à ajouter.", true, _ => null),
        new(TrainingPrograms, "Programmes d'entraînement", "Commencer un programme publié par l'équipe ou un entraîneur (les programmes marqués gratuits restent ouverts à tous).", true, _ => null),
    ];

    public static string Policy(string code) => $"feature:{code}";

    /// <summary>The label photo shares the meal photo's setting but has its own reader: its own code here.</summary>
    public const string Label = "label";

    /// <summary>
    /// Features this server cannot offer right now because their provider is switched off (no key configured).
    /// The app hides them instead of showing a lock: a lock sends a free member to pay for something that would not work.
    /// </summary>
    public static string[] Off(bool mealPhoto, bool label, bool sentence, bool recipeIdeas)
    {
        var off = new List<string>(4);
        if (!mealPhoto) off.Add(MealPhoto);
        if (!label) off.Add(Label);
        if (!sentence) off.Add(Sentence);
        if (!recipeIdeas) off.Add(RecipeIdeas);
        return [.. off];
    }
}

public sealed record FeatureState(string Code, bool Premium, int? DailyLimit);

/// <summary>Current settings (defaults + admin changes), cached one minute.</summary>
public sealed class FeatureStore(AppDbContext db, IMemoryCache cache, IOptions<MealPhotoOptions> options)
{
    private const string Key = "feature-settings";

    public async Task<Dictionary<string, FeatureState>> AllAsync()
    {
        if (cache.TryGetValue(Key, out Dictionary<string, FeatureState>? hit) && hit is not null) return hit;
        var rows = await db.FeatureSettings.AsNoTracking().ToDictionaryAsync(x => x.Code);
        var o = options.Value;
        var map = Features.All.ToDictionary(f => f.Code, f =>
        {
            var row = rows.GetValueOrDefault(f.Code);
            var def = f.DefaultLimit(o);
            return new FeatureState(f.Code, row?.Premium ?? f.DefaultPremium, def is null ? null : row?.DailyLimit ?? def);
        });
        cache.Set(Key, map, TimeSpan.FromMinutes(1));
        return map;
    }

    public async Task<int> LimitAsync(string code, int fallback) => (await AllAsync()).GetValueOrDefault(code)?.DailyLimit ?? fallback;

    public void Invalidate() => cache.Remove(Key);

    /// <summary>May this member use the feature now? Free, or Premium.</summary>
    public async Task<bool> CanAsync(System.Security.Claims.ClaimsPrincipal user, string code, TimeProvider clock) =>
        (await AllAsync()).GetValueOrDefault(code) is { Premium: false } || await PremiumHandler.IsPremiumAsync(user, db, clock);
}

/// <summary>Access to a feature: everyone signed in when it is Free, Premium members otherwise.</summary>
public sealed class FeatureRequirement(string code) : IAuthorizationRequirement
{
    public string Code { get; } = code;
}

public sealed class FeatureHandler(FeatureStore store, AppDbContext db, TimeProvider clock) : AuthorizationHandler<FeatureRequirement>
{
    protected override async Task HandleRequirementAsync(AuthorizationHandlerContext context, FeatureRequirement requirement)
    {
        if (context.User.Identity?.IsAuthenticated != true) return;
        var state = (await store.AllAsync()).GetValueOrDefault(requirement.Code);
        if (state is { Premium: false } || await PremiumHandler.IsPremiumAsync(context.User, db, clock)) context.Succeed(requirement);
    }
}
