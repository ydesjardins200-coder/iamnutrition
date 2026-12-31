using System.Text.Json;
using System.Text.Json.Serialization;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>
/// What a member likes: where and how they move, the cooking styles they want to explore. Optional, theirs alone, erasable at any time,
/// exported and erased with the account. It only sorts ideas on screen: never read by the nutrition engine, the targets, the access
/// rights, the pro portal or the admin. No free text: every value comes from a closed list.
/// </summary>
public static class PreferenceEndpoints
{
    /// <summary>Stable keys, the same as web/src/lib/topics.ts (labels live there). A key is never renamed: add a new one.</summary>
    public static readonly string[] MovementTopics =
    [
        "cardio", "musculation", "yoga", "hiit", "pilates", "mobilite", "etirements", "circuit", "fonctionnel", "poids-du-corps", "faible-impact",
        "marche", "course", "velo", "natation", "soccer", "randonnee", "danse", "boxe",
    ];
    public static readonly string[] FoodTopics =
    [
        "keto", "vegan", "vegetarien", "flexitarien", "pescetarien", "mediterraneen", "paleo",
        "riche-en-proteines", "riche-en-fibres", "faible-en-glucides", "sans-gluten", "sans-lactose", "repas-rapides", "petit-budget", "preparation-des-repas",
    ];
    /// <summary>Minutes available per session; 60 means an hour or more.</summary>
    public static readonly int[] SessionMinutes = [10, 20, 30, 45, 60];

    /// <param name="Gear">Equipment by place. A place with an empty list has none.</param>
    /// <param name="Days">0 = Monday to 6 = Sunday, like the days of a plan. Empty = it varies.</param>
    public sealed record SportDto(List<TrainingPlace>? Places, Dictionary<TrainingPlace, List<Equipment>>? Gear, TrainingLevel Level, TrainingGoal Goal,
        int Minutes, List<int>? Days, List<string>? Interests);
    public sealed record PreferencesDto(SportDto? Sport, List<string> FoodTopics);
    public sealed record FoodTopicsRequest(List<string>? Topics);

    private static readonly JsonSerializerOptions Stored = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter(allowIntegerValues: false) } };

    /// <summary>The answers, in the order of our lists and without repeats. Null when one of them is not ours.</summary>
    internal static SportDto? Clean(SportDto s)
    {
        List<TrainingPlace> places = (s.Places ?? []).Distinct().Order().ToList();
        var gear = s.Gear ?? [];
        List<int> days = (s.Days ?? []).Distinct().Order().ToList();
        List<string> interests = s.Interests ?? [];
        if (places.Count == 0 || gear.Keys.Except(places).Any() || gear.Values.Any(x => x is null || x.Contains(Equipment.None))
            || !SessionMinutes.Contains(s.Minutes) || days.Any(d => d is < 0 or > 6) || interests.Except(MovementTopics).Any()) return null;
        return s with
        {
            Places = places, Days = days, Interests = MovementTopics.Where(interests.Contains).ToList(),
            Gear = places.ToDictionary(p => p, p => (gear.GetValueOrDefault(p) ?? []).Distinct().Order().ToList()),
        };
    }

    /// <summary>An answer saved under an older version of the lists is worth less than a page that opens.</summary>
    private static SportDto? Read(string? json)
    {
        if (json is null) return null;
        try { return JsonSerializer.Deserialize<SportDto>(json, Stored); } catch (JsonException) { return null; }
    }

    internal static async Task<PreferencesDto> OfAsync(AppDbContext db, Guid profileId)
    {
        var row = await db.MemberPreferences.AsNoTracking().FirstOrDefaultAsync(x => x.ProfileId == profileId);
        return new(Read(row?.Sport), row?.FoodTopics ?? []);
    }

    /// <summary>The two halves are written apart: saving one never brings back an older version of the other. A row with nothing left goes.</summary>
    private static Task<PreferencesDto> SaveAsync(AppDbContext db, Guid profileId, TimeProvider clock, Action<MemberPreferences> change) =>
        Simultaneous.AgainIfTakenAsync(db, async () =>
        {
            var row = await db.MemberPreferences.FirstOrDefaultAsync(x => x.ProfileId == profileId);
            if (row is null) db.MemberPreferences.Add(row = new MemberPreferences { ProfileId = profileId });
            change(row);
            row.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync();
            // The database decides, on what it holds now: another device may have just saved the other half.
            await db.MemberPreferences.Where(x => x.ProfileId == profileId && x.Sport == null && x.FoodTopics.Count == 0).ExecuteDeleteAsync();
            return new PreferencesDto(Read(row.Sport), row.FoodTopics);
        });

    public static void MapPreferences(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/preferences").WithTags("Preferences").RequireAuthorization();

        g.MapGet("/", async (HttpContext http, AppDbContext db) =>
            await TrackingEndpoints.ProfileAsync(db, http) is { } p ? Results.Ok(await OfAsync(db, p.Id)) : NoProfile());

        g.MapPut("/sport", async (SportDto r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (await TrackingEndpoints.ProfileAsync(db, http) is not { } p) return NoProfile();
            if (Clean(r) is not { } sport) return Results.Problem("Ces préférences ne sont pas valides.", statusCode: 400);
            return Results.Ok(await SaveAsync(db, p.Id, clock, x => x.Sport = JsonSerializer.Serialize(sport, Stored)));
        });

        g.MapDelete("/sport", async (HttpContext http, AppDbContext db, TimeProvider clock) =>
            await TrackingEndpoints.ProfileAsync(db, http) is { } p ? Results.Ok(await SaveAsync(db, p.Id, clock, x => x.Sport = null)) : NoProfile());

        // An empty list erases them.
        g.MapPut("/food", async (FoodTopicsRequest r, HttpContext http, AppDbContext db, TimeProvider clock) =>
        {
            if (await TrackingEndpoints.ProfileAsync(db, http) is not { } p) return NoProfile();
            var topics = r.Topics ?? [];
            if (topics.Except(FoodTopics).Any()) return Results.Problem("Ces préférences ne sont pas valides.", statusCode: 400);
            return Results.Ok(await SaveAsync(db, p.Id, clock, x => x.FoodTopics = FoodTopics.Where(topics.Contains).ToList()));
        });
    }

    private static IResult NoProfile() => Results.Problem("Complète ton profil d'abord.", statusCode: 409);
}
