using IamNutrition.Api.Auth;
using IamNutrition.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace IamNutrition.Api.Endpoints;

/// <summary>What the member has done since they joined, read from their own journal. Day 1 = the day they joined.</summary>
/// <param name="Repeats">Has a favorite food, or logged the same food on two days: knows how to go faster.</param>
/// <param name="CanPlan">Can compose meal plans now. Without it that step is left out: this card never sells Premium (Prompts does, B-26).</param>
public sealed record FirstWeekFacts(int Day, int MealDays, int MoveDays, int ActiveDays, bool ActiveToday, bool Repeats, bool Habits, bool CanPlan, bool HasPlan);

/// <summary>
/// The first seven days (B-27): one suggestion at a time, the first useful thing this member has not done yet. A step already done is never
/// asked for, whatever the day; a step has a day before which it stays quiet, so that everything does not come at once. No database, no clock.
/// </summary>
public static class FirstWeek
{
    public const int Days = 7;
    /// <summary>The first recap stays offered this long after day 7, for a member who does not open the app that day.</summary>
    public const int LastDay = 9;
    public const string Start = "start", Meal = "meal", Again = "again", Plan = "plan", Move = "move", Habits = "habits", Eve = "eve", Keep = "keep", DoneToday = "done-today", Recap = "recap";

    public static string? Next(FirstWeekFacts f)
    {
        if (f.Day is < 1 or > LastDay) return null;
        // Nothing noted yet: the first step stays the first step, with no recap of an empty week.
        if (f.ActiveDays == 0) return Start;
        // The recap is about meals: without any, it would say "0 / 7".
        if (f.Day >= 2 && f.MealDays == 0) return Meal;
        if (f.Day >= Days) return Recap;
        if (f.Day >= 2 && f.MealDays > 0 && !f.Repeats) return Again;
        if (f.Day >= 3 && f.CanPlan && !f.HasPlan) return Plan;
        if (f.Day >= 4 && f.MoveDays == 0) return Move;
        if (f.Day >= 5 && !f.Habits) return Habits;
        if (f.Day == Days - 1) return Eve;
        return f.ActiveToday ? DoneToday : Keep;
    }
}

public static class FirstWeekEndpoints
{
    /// <summary>From: day 1. Active: the days of the first week with a meal or an activity. MealDays: those with a meal, as the weekly recap counts them.</summary>
    public sealed record FirstWeekDto(int Day, DateOnly From, List<DateOnly> Active, int MealDays, string Step);

    public static void MapFirstWeek(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/first-week").WithTags("FirstWeek").RequireAuthorization();

        // 204 for everyone past their first days, before anything else is read.
        g.MapGet("/", async (DateOnly? today, HttpContext http, AppDbContext db, FeatureStore features, TimeProvider clock, CancellationToken ct) =>
        {
            var id = http.User.UserId();
            var user = await db.Users.AsNoTracking().Where(u => u.Id == id).Select(u => new { u.CreatedAt, u.FirstWeekHidden }).FirstOrDefaultAsync(ct);
            var day = PromptEndpoints.Today(today, clock);
            if (user is null || user.FirstWeekHidden) return Results.NoContent();
            var from = RecapEndpoints.FirstDay(user.CreatedAt);
            // A member west of Quebec can still be on the day before.
            if (day < from) from = day;
            var n = day.DayNumber - from.DayNumber + 1;
            if (n > FirstWeek.LastDay) return Results.NoContent();
            var profile = await db.Profiles.Where(p => p.UserId == id).Select(p => (Guid?)p.Id).FirstOrDefaultAsync(ct);
            if (profile is not { } pid) return Results.NoContent();

            var foods = await db.FoodLog.AsNoTracking().Where(e => e.ProfileId == pid && e.Date >= from && e.Date <= day).Select(e => new { e.Date, e.FoodId }).Distinct().ToListAsync(ct);
            var meals = foods.Select(e => e.Date).ToHashSet();
            var moves = (await db.WorkoutLog.AsNoTracking().Where(e => e.ProfileId == pid && e.Date >= from && e.Date <= day).Select(e => e.Date).Distinct().ToListAsync(ct)).ToHashSet();
            var active = meals.Union(moves).Order().ToList();
            var step = FirstWeek.Next(new(n, meals.Count, moves.Count, active.Count, active.Contains(day),
                foods.GroupBy(e => e.FoodId).Any(x => x.Count() > 1) || await db.FavoriteFoods.AnyAsync(f => f.ProfileId == pid, ct),
                await db.HabitLogs.AnyAsync(h => h.ProfileId == pid && (h.WaterCups > 0 || h.HabitsMask != 0), ct),
                (await features.AllAsync()).GetValueOrDefault(Features.MealPlans) is { Premium: false } || await PremiumHandler.IsPremiumAsync(http.User, db, clock),
                await db.MealPlans.AnyAsync(m => m.ProfileId == pid, ct)));
            bool InWeek(DateOnly d) => d.DayNumber - from.DayNumber < FirstWeek.Days;
            return step is null ? Results.NoContent() : Results.Ok(new FirstWeekDto(n, from, [.. active.Where(InWeek)], meals.Count(InWeek), step));
        });

        g.MapPost("/hide", async (HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var id = http.User.UserId();
            await db.Users.Where(u => u.Id == id).ExecuteUpdateAsync(x => x.SetProperty(u => u.FirstWeekHidden, true), ct);
            return Results.NoContent();
        });
    }
}
