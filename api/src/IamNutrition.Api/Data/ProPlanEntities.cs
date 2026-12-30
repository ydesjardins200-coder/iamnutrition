namespace IamNutrition.Api.Data;

/// <summary>
/// A plan a pro writes once and shares with the clients they want (B-41, "Mes plans"): nutrition, training or both. Its content is a
/// <see cref="MealPlan"/> and/or a <see cref="WorkoutPlan"/> without a profile, that point here (ProPlanId).
/// Sharing copies the content into the client's file (FromProPlanId): each copy is then adjusted on its own.
/// </summary>
public sealed class ProPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProUserId { get; set; }
    public string Name { get; set; } = "";
    /// <summary>The pro's word, copied with the plan.</summary>
    public string? Notes { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}
