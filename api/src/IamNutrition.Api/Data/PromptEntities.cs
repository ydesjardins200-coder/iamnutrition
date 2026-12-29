namespace IamNutrition.Api.Data;

/// <summary>An invitation to Premium met by a member (see <see cref="IamNutrition.Api.Prompts.PromptRules"/>). One row per member and moment; gone with the account.</summary>
public sealed class PremiumPrompt
{
    public Guid UserId { get; set; }
    public string Key { get; set; } = "";
    /// <summary>Days it was on screen, not page views.</summary>
    public int DaysShown { get; set; }
    public DateOnly LastShownOn { get; set; }
    public DateOnly? DismissedOn { get; set; }
    public DateOnly? ClickedOn { get; set; }
}

/// <summary>How the invitations behave (Admin › Forfaits). One row; none = off, default rhythm.</summary>
public sealed class PromptSettingsRow
{
    public int Id { get; set; } = 1;
    public bool Enabled { get; set; }
    public int GapDays { get; set; }
    public int PauseDays { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}
