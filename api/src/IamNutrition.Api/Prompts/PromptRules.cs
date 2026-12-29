using IamNutrition.Api.Auth;

namespace IamNutrition.Api.Prompts;

/// <summary>
/// A moment when Premium can be mentioned. Feature: what it is about; it is only shown while that feature is locked for the member, so moving
/// a feature to Free in Admin › Forfaits silences its invitations. Wanted / Back: the lock's name and the page to return to once paid
/// (web/src/lib/carry.ts, upgradeHref). Asked: the member opened the feature themselves; otherwise it comes after something they did.
/// </summary>
public sealed record PromptMoment(string Key, string Text, string Feature, string Wanted, string Back, bool Asked = false);

/// <summary>What the member has done, from their own journal. Days are the member's local days.</summary>
/// <param name="Locked">Features the member cannot use now but would get with Premium. Leave out those this server cannot offer (Features.Off).</param>
/// <param name="Paying">Has Premium in any way (paid, offered, trial, staff), or has a subscription waiting for a payment.</param>
public sealed record PromptMember(bool Paying, IReadOnlySet<string> Locked, int MealDays, DateOnly? FirstMealOn, int Activities, DateOnly? FirstActivityOn, int ActiveDays);

/// <summary>One moment already met by this member. DaysShown counts days, not page views.</summary>
public sealed record PromptSeen(string Key, int DaysShown, DateOnly LastShownOn, DateOnly? DismissedOn = null, DateOnly? ClickedOn = null);

/// <summary>How often. Off until Yan turns it on.</summary>
public sealed record PromptSettings
{
    public bool Enabled { get; init; }
    /// <summary>Days between two different invitations that come by themselves.</summary>
    public int GapDays { get; init; } = 3;
    /// <summary>The same one is offered on this many days at most, then never again.</summary>
    public int MaxDaysShown { get; init; } = 2;
    /// <summary>After this many refusals within PauseDays, nothing comes by itself for PauseDays.</summary>
    public int RefusalsBeforePause { get; init; } = 2;
    public int PauseDays { get; init; } = 30;
    /// <summary>"First meal" and "first activity" are only first for this many days: a member of long standing never gets them.</summary>
    public int FreshDays { get; init; } = 2;
}

/// <summary>Which invitation to Premium, if any, to show a member (B-26). No database, no clock: everything comes in as an argument.</summary>
public static class PromptRules
{
    public const string FirstMeal = "first-meal", ThreeDays = "three-days", FirstActivity = "first-activity", SevenDays = "seven-days";
    public const string CreateProgram = "create-program", Micronutrients = "micronutrients", MealPlanning = "meal-planning";

    /// <summary>Texts from Yan's brief (29 December 2026). In order: the furthest the member has come goes first.</summary>
    public static readonly PromptMoment[] All =
    [
        new(SevenDays, "Découvre les détails de ta progression.", Features.Micronutrients, "vitamines", "/app/progres"),
        new(ThreeDays, "Prépare le reste de ta semaine avec Premium.", Features.MealPlans, "plans", "/app/plans"),
        new(FirstActivity, "Découvre un programme adapté à ton rythme.", Features.TrainingPrograms, "programme", "/app/entrainement"),
        new(FirstMeal, "Et si tes prochains repas étaient déjà planifiés?", Features.MealPlans, "plans", "/app/plans"),
        new(CreateProgram, "Construis ta semaine d'entraînement.", Features.TrainingPlans, "plans-entrainement", "/app/entrainement", Asked: true),
        new(Micronutrients, "Explore tes vitamines et minéraux.", Features.Micronutrients, "vitamines", "/app/progres", Asked: true),
        new(MealPlanning, "Génère ta liste d'épicerie.", Features.MealPlans, "plans", "/app/plans", Asked: true),
    ];

    /// <summary>The one invitation that may come by itself today, or null (most days).</summary>
    public static PromptMoment? Next(PromptMember m, IReadOnlyCollection<PromptSeen> seen, bool optedOut, DateOnly today, PromptSettings s)
    {
        if (!s.Enabled || m.Paying || optedOut) return null;
        if (seen.Count(x => Within(x.DismissedOn, today, s.PauseDays)) >= s.RefusalsBeforePause) return null;

        // Already shown today and neither closed nor followed: the same one stays, it does not change from page to page.
        var byItself = All.Where(x => !x.Asked).ToArray();
        var open = byItself.FirstOrDefault(x => m.Locked.Contains(x.Feature) && seen.Any(y => y.Key == x.Key && y.LastShownOn == today && y.DismissedOn is null && y.ClickedOn is null));
        if (open is not null) return open;

        // A refusal counts as much as a showing: closing one never brings the next one sooner.
        if (seen.Any(x => byItself.Any(y => y.Key == x.Key) && Within(x.LastShownOn, today, s.GapDays)) || seen.Any(x => Within(x.DismissedOn, today, s.GapDays))) return null;
        return byItself.FirstOrDefault(x => m.Locked.Contains(x.Feature) && Reached(x.Key, m, today, s)
            && !seen.Any(y => y.Key == x.Key && (y.DismissedOn is not null || y.ClickedOn is not null || y.DaysShown >= s.MaxDaysShown)));
    }

    /// <summary>The invitation of a feature the member just opened. Not held back by the others, only by its own refusal.</summary>
    public static PromptMoment? For(string key, PromptMember m, IReadOnlyCollection<PromptSeen> seen, DateOnly today, PromptSettings s)
    {
        if (!s.Enabled || m.Paying) return null;
        var moment = All.FirstOrDefault(x => x.Asked && x.Key == key);
        return moment is not null && m.Locked.Contains(moment.Feature) && !seen.Any(x => x.Key == key && Within(x.DismissedOn, today, s.PauseDays)) ? moment : null;
    }

    private static bool Reached(string key, PromptMember m, DateOnly today, PromptSettings s) => key switch
    {
        SevenDays => m.ActiveDays >= 7,
        ThreeDays => m.MealDays >= 3,
        FirstMeal => Within(m.FirstMealOn, today, s.FreshDays),
        FirstActivity => m.Activities > 0 && Within(m.FirstActivityOn, today, s.FreshDays),
        _ => false,
    };

    /// <summary>Less than this many days ago. A date ahead (the member changed time zone) counts as today.</summary>
    private static bool Within(DateOnly? day, DateOnly today, int days) => day is { } d && today.DayNumber - d.DayNumber < days;
}
