using IamNutrition.Api.Auth;
using IamNutrition.Api.Prompts;

namespace IamNutrition.Tests;

/// <summary>Invitations to Premium (B-26): the right one, rarely, and never after a no.</summary>
public sealed class PromptRulesTests
{
    private static readonly DateOnly Today = new(2027, 1, 20);
    private static readonly PromptSettings On = new() { Enabled = true };
    private static readonly HashSet<string> Locks = [Features.MealPlans, Features.PlanTemplates, Features.TrainingPrograms, Features.Micronutrients];

    private static PromptMember Member(int mealDays = 0, int? firstMeal = null, int activities = 0, int? firstActivity = null, int activeDays = 0, bool paying = false, HashSet<string>? locked = null) =>
        new(paying, locked ?? Locks, mealDays, firstMeal is { } a ? Today.AddDays(-a) : null, activities, firstActivity is { } b ? Today.AddDays(-b) : null, activeDays);
    private static PromptSeen Seen(string key, int daysAgo, int shown = 1, int? dismissed = null, int? clicked = null) =>
        new(key, shown, Today.AddDays(-daysAgo), dismissed is { } d ? Today.AddDays(-d) : null, clicked is { } c ? Today.AddDays(-c) : null);
    private static string? Next(PromptMember m, params PromptSeen[] seen) => PromptRules.Next(m, seen, false, Today, On)?.Key;

    [Fact]
    public void Each_moment_comes_after_what_the_member_did()
    {
        Assert.Null(Next(Member()));
        Assert.Equal(PromptRules.FirstMeal, Next(Member(1, 0, activeDays: 1)));
        Assert.Equal(PromptRules.FirstActivity, Next(Member(activities: 1, firstActivity: 1, activeDays: 1)));
        Assert.Equal(PromptRules.ThreeDays, Next(Member(3, 4, activeDays: 3)));
        Assert.Equal(PromptRules.SevenDays, Next(Member(7, 9, activeDays: 7)));
    }

    [Fact]
    public void A_member_of_long_standing_is_not_told_about_a_first_meal() => Assert.Null(Next(Member(2, 200, 40, 200, 6)));

    [Fact]
    public void Off_by_default_and_nothing_for_whoever_has_premium_or_said_no_to_all()
    {
        var m = Member(7, 9, activeDays: 7);
        Assert.Null(PromptRules.Next(m, [], false, Today, new PromptSettings()));
        Assert.Null(PromptRules.Next(m, [], true, Today, On));
        Assert.Null(Next(m with { Paying = true }));
        Assert.Null(PromptRules.For(PromptRules.MealPlanning, m with { Paying = true }, [], Today, On));
    }

    [Fact]
    public void A_feature_that_is_free_is_never_sold()
    {
        // Own training plans are free today: the invitation written for them stays silent until Yan decides otherwise.
        Assert.Null(PromptRules.For(PromptRules.CreateProgram, Member(), [], Today, On));
        Assert.NotNull(PromptRules.For(PromptRules.CreateProgram, Member(locked: [Features.TrainingPlans]), [], Today, On));
        Assert.Equal(PromptRules.ThreeDays, Next(Member(7, 9, activeDays: 7, locked: [Features.MealPlans])));
        Assert.Null(Next(Member(7, 9, activeDays: 7, locked: [])));
    }

    [Fact]
    public void The_same_one_stays_for_the_day_then_the_next_waits()
    {
        var m = Member(3, 3, 1, 0, 4);
        Assert.Equal(PromptRules.FirstActivity, Next(m, Seen(PromptRules.FirstActivity, 0)));
        Assert.Null(Next(m, Seen(PromptRules.FirstMeal, 1)));
        Assert.Null(Next(m, Seen(PromptRules.FirstMeal, 2)));
        Assert.Equal(PromptRules.ThreeDays, Next(m, Seen(PromptRules.FirstMeal, 3)));
    }

    [Theory]
    [InlineData(2, null, null)] // shown on two days already
    [InlineData(1, 10, null)] // refused
    [InlineData(1, null, 10)] // followed, without buying
    public void An_invitation_answered_or_shown_enough_does_not_come_back(int shown, int? dismissed, int? clicked) =>
        Assert.Null(Next(Member(3, 20, activeDays: 3), Seen(PromptRules.ThreeDays, 10, shown, dismissed, clicked)));

    [Fact]
    public void Refusals_are_respected()
    {
        var m = Member(7, 20, activeDays: 7);
        // Closed today: nothing takes its place.
        Assert.Null(Next(m, Seen(PromptRules.ThreeDays, 0, dismissed: 0)));
        Assert.Equal(PromptRules.SevenDays, Next(m, Seen(PromptRules.ThreeDays, 5, dismissed: 5)));
        // Two refusals in a month: a month of silence.
        Assert.Null(Next(m, Seen(PromptRules.ThreeDays, 5, dismissed: 5), Seen(PromptRules.FirstMeal, 12, dismissed: 12)));
        Assert.Equal(PromptRules.SevenDays, Next(m, Seen(PromptRules.ThreeDays, 5, dismissed: 5), Seen(PromptRules.FirstMeal, 30, dismissed: 30)));
    }

    [Fact]
    public void A_feature_the_member_opens_answers_even_if_another_was_just_shown_but_not_after_its_own_refusal()
    {
        var m = Member();
        Assert.Equal("Génère ta liste d'épicerie.", PromptRules.For(PromptRules.MealPlanning, m, [Seen(PromptRules.ThreeDays, 0)], Today, On)!.Text);
        Assert.Null(PromptRules.For(PromptRules.MealPlanning, m, [Seen(PromptRules.MealPlanning, 5, dismissed: 5)], Today, On));
        Assert.NotNull(PromptRules.For(PromptRules.MealPlanning, m, [Seen(PromptRules.MealPlanning, 30, dismissed: 30)], Today, On));
        Assert.Null(PromptRules.For(PromptRules.ThreeDays, m, [], Today, On)); // comes by itself or not at all
        Assert.Null(PromptRules.For("inconnu", m, [], Today, On));
    }

    [Fact]
    public void Every_moment_names_a_known_feature_and_a_page_of_the_app()
    {
        Assert.All(PromptRules.All, x => { Assert.Contains(Features.All, f => f.Code == x.Feature); Assert.StartsWith("/app/", x.Back); });
        Assert.Equal(PromptRules.All.Length, PromptRules.All.Select(x => x.Key).Distinct().Count());
    }
}
