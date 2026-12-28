namespace IamNutrition.Api.Endpoints;

/// <summary>
/// Journal streak with a "freeze": one missed day per week (Monday to Sunday) is forgiven when the day before it was
/// logged. The frozen day keeps the streak alive but does not add to it. Nothing is stored: computed from the dates.
/// </summary>
public static class Streaks
{
    /// <param name="Count">Logged days in the streak (frozen days not counted).</param>
    /// <param name="FrozenYesterday">Yesterday was missed and forgiven: log today to keep the streak.</param>
    /// <param name="FreezeUsedThisWeek">The freeze of the current week is spent.</param>
    /// <param name="DaysSinceActive">Days since the last active day: 0 today, 1 yesterday; null when nothing was ever logged.</param>
    public sealed record Info(int Count, bool FrozenYesterday, bool FreezeUsedThisWeek, int? DaysSinceActive = null);

    /// <summary>Monday of the date's week.</summary>
    public static DateOnly WeekOf(DateOnly d) => d.AddDays(-(((int)d.DayOfWeek + 6) % 7));

    /// <summary>Streak ending on <paramref name="day"/>, or the day before when nothing is logged yet today.</summary>
    public static Info Current(IEnumerable<DateOnly> logged, DateOnly day)
    {
        var (_, run, last, weeks) = Walk(logged.Where(d => d <= day), freeze: true);
        if (last is not { } l) return new Info(0, false, false);
        var missed = day.DayNumber - l.DayNumber - 1; // full days without an entry before today
        var frozenYesterday = missed == 1 && weeks.Add(WeekOf(day.AddDays(-1)));
        var alive = missed <= 0 || frozenYesterday;
        return new Info(alive ? run : 0, frozenYesterday, weeks.Contains(WeekOf(day)), day.DayNumber - l.DayNumber);
    }

    /// <summary>Longest streak ever, same rule (one forgiven gap of a single day per week).</summary>
    public static int Longest(IEnumerable<DateOnly> dates, bool freeze = true) => Walk(dates, freeze).Best;

    /// <summary>
    /// Goes through the dates in order. The first missed day after a logged day takes its week's freeze (once per week):
    /// if it was the only missed day, the run goes on; otherwise the run starts again.
    /// </summary>
    private static (int Best, int Run, DateOnly? Last, HashSet<DateOnly> FrozenWeeks) Walk(IEnumerable<DateOnly> dates, bool freeze)
    {
        var sorted = dates.Distinct().OrderBy(d => d).ToList();
        int best = 0, run = 0;
        var weeks = new HashSet<DateOnly>();
        for (var i = 0; i < sorted.Count; i++)
        {
            var gap = i == 0 ? 0 : sorted[i].DayNumber - sorted[i - 1].DayNumber;
            if (gap == 1) run++;
            else if (gap >= 2 && freeze && weeks.Add(WeekOf(sorted[i - 1].AddDays(1))) && gap == 2) run++;
            else run = 1;
            best = Math.Max(best, run);
        }
        return (best, run, sorted.Count > 0 ? sorted[^1] : null, weeks);
    }
}
