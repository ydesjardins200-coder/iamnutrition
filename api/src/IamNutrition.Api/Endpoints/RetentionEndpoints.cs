using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>Admin › dashboard: do members come back, 1 day to 3 months after they signed up (B-23). Counts only, never who (Law 25).</summary>
public static class RetentionEndpoints
{
    /// <summary>
    /// Day 1 is the day after signing up. The others are the week that starts that day (day 7: days 7 to 13), because few people open a
    /// nutrition journal on one exact day. Every group is given the same time, so an old one is not flattered. Day 7 is the
    /// "second week" of the new members' journey.
    /// </summary>
    public static readonly int[] Days = [1, 7, 14, 30, 60, 90];
    private const int MaxSpan = 731;
    /// <summary>Up to this many days, one row per week; beyond, one per month.</summary>
    private const int WeeklySpan = 98;

    /// <summary>Of the <c>Eligible</c> accounts old enough for the whole window to be over, <c>Back</c> noted a food or an exercise in it.</summary>
    public sealed record Mark(int Day, int Eligible, int Back);
    public sealed record Cohort(DateOnly Start, int Size, List<Mark> Marks);
    public sealed record Retention(DateOnly From, DateOnly To, string By, int Size, List<Mark> Marks, List<Cohort> Cohorts);

    public sealed record Account(DateOnly First, HashSet<DateOnly> Active);

    public static void MapRetention(this IEndpointRouteBuilder app) =>
        app.MapGet("/api/admin/retention", async (DateOnly? from, DateOnly? to, AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            var today = RecapEndpoints.FirstDay(clock.GetUtcNow());
            var end = to is { } t && t < today ? t : today;
            var start = from ?? end.AddDays(-179);
            if (start > end) return Results.Problem("La date de début est après la date de fin.", statusCode: 400);
            if (end.DayNumber - start.DayNumber >= MaxSpan) return Results.Problem("Choisis une période de deux ans au plus.", statusCode: 400);

            // A day more on each side in UTC, then the exact day in Quebec below.
            var after = new DateTimeOffset(start.AddDays(-1).ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
            var before = new DateTimeOffset(end.AddDays(2).ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);
            // Testers, the team and the pros are not members.
            var members = db.Users.AsNoTracking().Where(u => !u.IsTester && u.CreatedAt >= after && u.CreatedAt < before && !db.UserRoles.Any(r => r.UserId == u.Id));
            var created = await members.Select(u => new { u.Id, u.CreatedAt }).ToListAsync(ct);
            var profiles = db.Profiles.Where(p => p.UserId != null && members.Any(u => u.Id == p.UserId));
            // Active: a food noted or an exercise done, the same rule as the streak.
            var food = await (from e in db.FoodLog join p in profiles on e.ProfileId equals p.Id select new { UserId = p.UserId!.Value, e.Date }).Distinct().ToListAsync(ct);
            var move = await (from e in db.WorkoutLog join p in profiles on e.ProfileId equals p.Id select new { UserId = p.UserId!.Value, e.Date }).Distinct().ToListAsync(ct);
            var active = food.Concat(move).GroupBy(x => x.UserId).ToDictionary(x => x.Key, x => x.Select(d => d.Date).ToHashSet());

            var accounts = created.Select(u => new Account(RecapEndpoints.FirstDay(u.CreatedAt), active.GetValueOrDefault(u.Id) ?? []))
                .Where(a => a.First >= start && a.First <= end).ToList();
            return Results.Ok(Build(accounts, start, end, today));
        }).WithTags("Admin").RequireAuthorization(Policies.Admin);

    public static Retention Build(IReadOnlyCollection<Account> accounts, DateOnly from, DateOnly to, DateOnly today)
    {
        var weekly = to.DayNumber - from.DayNumber < WeeklySpan;
        DateOnly Group(DateOnly d) => weekly ? d.AddDays(-(((int)d.DayOfWeek + 6) % 7)) : new DateOnly(d.Year, d.Month, 1); // weeks start on Monday
        var cohorts = accounts.GroupBy(a => Group(a.First)).OrderByDescending(x => x.Key)
            .Select(x => new Cohort(x.Key, x.Count(), Marks(x.ToList(), today))).ToList();
        return new(from, to, weekly ? "week" : "month", accounts.Count, Marks(accounts, today), cohorts);
    }

    private static List<Mark> Marks(IReadOnlyCollection<Account> accounts, DateOnly today) => Days.Select(day =>
    {
        var last = day == 1 ? 1 : day + 6;
        // The window's last day must be over: a day still running would count as an absence.
        var old = accounts.Where(a => a.First.AddDays(last) < today).ToList();
        return new Mark(day, old.Count, old.Count(a => a.Active.Any(d => d >= a.First.AddDays(day) && d <= a.First.AddDays(last))));
    }).ToList();
}
