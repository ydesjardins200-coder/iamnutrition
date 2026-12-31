using IamNutrition.Core.Nutrition;
using Microsoft.AspNetCore.Identity;

namespace IamNutrition.Api.Data;

public sealed class AppUser : IdentityUser<Guid>
{
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    /// <summary>Name shown to clients, copied from the access request when the admin grants the pro role.</summary>
    public string? ProDisplayName { get; set; }
    /// <summary>Premium offered by an admin (testers, partners), without Stripe, until this date. Null = none.</summary>
    public DateTimeOffset? OfferedPremiumUntil { get; set; }
    /// <summary>Why it was offered (shown in the admin only).</summary>
    public string? OfferedPremiumNote { get; set; }
    /// <summary>Tester account (created or marked by an admin): labelled in the admin and left out of the dashboard counts.</summary>
    public bool IsTester { get; set; }
    /// <summary>
    /// Reminder emails about something the member started and left (a payment, a cart): on until they say no
    /// (Compte, or the link at the bottom of each of these emails). Account emails (password, receipts) are not concerned.
    /// </summary>
    public bool EmailReminders { get; set; } = true;
    /// <summary>Invitations to Premium in the app: on until the member says "Ne plus me proposer" (Compte brings them back).</summary>
    public bool PremiumPrompts { get; set; } = true;
    /// <summary>A pro who may not receive commissions, for example because their professional order forbids it (B-41): nothing is credited to them.</summary>
    public bool NoCommission { get; set; }
    /// <summary>The member closed the first-week card (B-27): it does not come back.</summary>
    public bool FirstWeekHidden { get; set; }
    /// <summary>When the last reminder email was sent: at most one a week.</summary>
    public DateTimeOffset? LastReminderEmailAt { get; set; }
}

/// <summary>
/// Nutrition profile. Either belongs to a user (UserId) or is a pro's client without an account (ProUserId).
/// Units are always metric.
/// </summary>
public sealed class Profile
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? UserId { get; set; }
    public Guid? ProUserId { get; set; }
    public string FirstName { get; set; } = "";
    /// <summary>The member added "Fasting" to their habits (opt-in: not everyone fasts).</summary>
    public bool FastingHabit { get; set; }
    public string? LastName { get; set; }
    public DateOnly BirthDate { get; set; }
    public Sex Sex { get; set; }
    public double HeightCm { get; set; }
    public double WeightKg { get; set; }
    public ActivityLevel ActivityLevel { get; set; }
    public Goal Goal { get; set; }
    /// <summary>Display preference only (storage is always metric).</summary>
    public UnitSystem UnitSystem { get; set; } = UnitSystem.Imperial;
    /// <summary>Pro's client only: contact email (optional, the client has no account).</summary>
    public string? ContactEmail { get; set; }
    /// <summary>Consent to send meal photos for analysis (Law 25). Null = not given or withdrawn.</summary>
    public DateTimeOffset? PhotoConsentAt { get; set; }
    /// <summary>Plan shown in the journal as "prévu" rows (set when a template is started, or by "Suivre ce plan"). Null = none.</summary>
    public Guid? FollowedPlanId { get; set; }
    /// <summary>Training plan whose sessions show as "prévu" in the training journal. Null = none.</summary>
    public Guid? FollowedWorkoutPlanId { get; set; }
    /// <summary>Dom's legal notice ("Avis légal") accepted by the member. Null = not yet.</summary>
    public DateTimeOffset? DisclaimerAcceptedAt { get; set; }
    /// <summary>Health check (yes/no), by question code (<see cref="IamNutrition.Api.Endpoints.HealthCheckEndpoints"/>). Null = never answered.</summary>
    public Dictionary<string, bool>? HealthAnswers { get; set; }
    /// <summary>When the health check was last answered, with the member's consent (dated trace).</summary>
    public DateTimeOffset? HealthCheckedAt { get; set; }
    public List<ProfileExercise> Exercises { get; set; } = [];
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public int AgeOn(DateOnly date)
    {
        var age = date.Year - BirthDate.Year;
        if (BirthDate > date.AddYears(-age)) age--;
        return age;
    }
}

public sealed class ProfileExercise
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public string ActivityCode { get; set; } = "";
    public double MinutesPerDay { get; set; }
}

public sealed class Food
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    /// <summary>Lowercase name without accents (œ → oe), used for search.</summary>
    public string NormalizedName { get; set; } = "";
    public FoodGroup Group { get; set; }
    public FoodUnit Unit { get; set; }
    /// <summary>Reference portion, in <see cref="Unit"/>.</summary>
    public double Portion { get; set; }
    public double Kcal { get; set; }
    public double ProteinG { get; set; }
    public double CarbG { get; set; }
    public double FatG { get; set; }
    public double? FibreG { get; set; }
    /// <summary>Sodium (mg), saturated fat (g) and sugars (g) for <see cref="Portion"/>; null = unknown for this food.</summary>
    public double? SodiumMg { get; set; }
    public double? SatFatG { get; set; }
    public double? SugarG { get; set; }
    /// <summary>Canadian Nutrient File FoodID this food comes from (Dominic's list), for its micronutrients.</summary>
    public int? CnfFoodId { get; set; }
    /// <summary>Vitamins and minerals for <see cref="Portion"/>, by code (Micronutrients.All); null = unknown.</summary>
    public Dictionary<string, double>? Micros { get; set; }
    /// <summary>Glycemic index (Pat's guide, LeNaturoPat.com); null = unknown or not meaningful (meat, fish, cheese…).</summary>
    public int? GlycemicIndex { get; set; }
    public string? Barcode { get; set; }
    /// <summary>
    /// Serving printed on the package (Open Food Facts), in <see cref="Unit"/>: proposed by default instead of
    /// the 100 g reference (e.g. 1.5 g for one gum). 0 = looked up, none given; null = never looked up.
    /// </summary>
    public double? ServingQuantity { get; set; }
    /// <summary>How the package names that serving ("1 gomme"); null = "1 portion".</summary>
    public string? ServingLabel { get; set; }
    /// <summary>Photo (web path or URL), e.g. generated for the food's visual subject; null = icon tile.</summary>
    public string? ImageUrl { get; set; }
    /// <summary>Package size in the food's unit (g or ml) from Open Food Facts; 0 = unknown, null = not looked up yet.</summary>
    public double? PackageQuantity { get; set; }
    /// <summary>Last change by the team (Admin › Aliments). Seeders never overwrite an edited food.</summary>
    public DateTimeOffset? EditedAt { get; set; }
    /// <summary>Source of the values (e.g. "dom-excel", "cnf", "off").</summary>
    public string Source { get; set; } = "dom-excel";
    public bool IsActive { get; set; } = true;
    /// <summary>Member's own food or recipe (visible to them only). Null = shared database.</summary>
    public Guid? OwnerProfileId { get; set; }
    /// <summary>Recipe: number of portions the ingredients make (values are per portion).</summary>
    public double? Servings { get; set; }
    public List<RecipeIngredient> Ingredients { get; set; } = [];
    /// <summary>Recipe published by I AM NUTRITION (shared recipe): short pitch, steps (one per line), preparation time.</summary>
    public string? Description { get; set; }
    public string? Instructions { get; set; }
    public int? PrepMinutes { get; set; }
    public bool IsRecipe => Source == "recipe";

    public FoodNutrients ToNutrients() => new(Portion, Kcal, ProteinG, CarbG, FatG, FibreG);
}

/// <summary>Ingredient of a member's recipe (a food of the shared database or one of their own foods).</summary>
public sealed class RecipeIngredient
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public int RecipeFoodId { get; set; }
    public int FoodId { get; set; }
    public Food? Food { get; set; }
    public double Quantity { get; set; }
    public int Position { get; set; }
}

public enum MealType { Breakfast, Lunch, Dinner, Snack }

public enum UnitSystem { Imperial, Metric }

/// <summary>Daily habits: water glasses + checked habits (bitmask of <see cref="HabitCodes"/>).</summary>
public sealed class HabitLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public DateOnly Date { get; set; }
    public int WaterCups { get; set; }
    public int HabitsMask { get; set; }
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>
/// Fixed habits (mockups). "water" is derived from WaterCups vs the target, not stored in the mask.
/// The bit index is the position in <see cref="Checkable"/>: only append, never reorder.
/// </summary>
public static class HabitCodes
{
    public static readonly (string Code, string Label)[] Checkable =
    [
        ("steps", "8 000 pas"),
        ("protein", "Protéines à chaque repas"),
        ("veggies", "Légumes au souper"),
        ("sleep", "Coucher avant 23 h"),
        ("fasting", "Jeûne respecté"),
    ];

    /// <summary>Index of the opt-in fasting habit (shown only when <see cref="Profile.FastingHabit"/> is on).</summary>
    public const int FastingIndex = 4;

    /// <summary>Habits shown to this member, with their bit index.</summary>
    public static IEnumerable<(int Index, string Code, string Label)> For(bool fasting) =>
        Checkable.Select((h, i) => (i, h.Code, h.Label)).Where(h => fasting || h.i != FastingIndex);

    /// <summary>Bits that count for this member (a habit removed later no longer counts).</summary>
    public static int Allowed(bool fasting) => For(fasting).Aggregate(0, (m, h) => m | 1 << h.Index);

    public static int Mask(IEnumerable<string> codes)
    {
        var set = codes.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var m = 0;
        for (var i = 0; i < Checkable.Length; i++) if (set.Contains(Checkable[i].Code)) m |= 1 << i;
        return m;
    }

    public static bool Has(int mask, int index) => (mask & (1 << index)) != 0;
}

public sealed class FoodLogEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public DateOnly Date { get; set; }
    public MealType Meal { get; set; }
    public int FoodId { get; set; }
    public Food? Food { get; set; }
    public double Quantity { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    /// <summary>Id chosen by the app for this add (offline queue): sending the same add twice creates one entry.</summary>
    public Guid? ClientId { get; set; }
}

public enum FridgeLocation { Fridge, Freezer, Pantry }

/// <summary>
/// "Mon frigo": what the member has at home. Out = finished, waiting to be bought again (shown in "À racheter").
/// LastUsedAt is set by the member or when the linked food is logged in the journal.
/// </summary>
public sealed class FridgeItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public int? FoodId { get; set; }
    public Food? Food { get; set; }
    public string Name { get; set; } = "";
    public double? Quantity { get; set; }
    /// <summary>Free unit typed or picked by the member ("g", "ml", "unité(s)", "pot"…).</summary>
    public string? Unit { get; set; }
    public FridgeLocation Location { get; set; }
    public DateOnly AddedOn { get; set; }
    public DateOnly? ExpiresOn { get; set; }
    public DateOnly? LastUsedOn { get; set; }
    public bool Out { get; set; }
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>Food the member starred: shown first in search and in My foods.</summary>
public sealed class FavoriteFood
{
    public Guid ProfileId { get; set; }
    public int FoodId { get; set; }
    public Food? Food { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WeightLogEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public DateOnly Date { get; set; }
    public double WeightKg { get; set; }
    public double? BodyFatPct { get; set; }
}

public enum MealPlanKind { Weekly, SingleDay }

public sealed class MealPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    /// <summary>Owner. Null = the content of a plan template (<see cref="MealPlanTemplate"/>, same Id), or of a pro's plan.</summary>
    public Guid? ProfileId { get; set; }
    /// <summary>The content of a pro's own plan (<see cref="ProPlan"/>): no profile then.</summary>
    public Guid? ProPlanId { get; set; }
    /// <summary>In a client's file: the pro's plan it was copied from.</summary>
    public Guid? FromProPlanId { get; set; }
    public string Name { get; set; } = "";
    public MealPlanKind Kind { get; set; }
    public string? Notes { get; set; }
    /// <summary>Targets of the plan template it was started from (shown instead of the profile's targets). Null = profile targets.</summary>
    public double? TargetKcal { get; set; }
    public double? TargetProteinG { get; set; }
    public double? TargetCarbG { get; set; }
    public double? TargetFatG { get; set; }
    public List<MealPlanItem> Items { get; set; } = [];
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>
/// A ready-made plan written by Dom (weight loss, muscle, cardio, maintenance, energy). Its content is a <see cref="MealPlan"/>
/// without owner, same Id. Portions are scaled to each user's macros when shown or started.
/// </summary>
public sealed class MealPlanTemplate
{
    public Guid Id { get; set; }
    public MealPlan? Plan { get; set; }
    public TemplateGoal Goal { get; set; }
    public string Summary { get; set; } = "";
    public string? Description { get; set; }
    /// <summary>Calories vs. the user's maintenance (e.g. -0.15).</summary>
    public double KcalAdjustmentPct { get; set; }
    public int ProteinPct { get; set; }
    public int CarbPct { get; set; }
    public int FatPct { get; set; }
    public bool IsPublished { get; set; }
    public int SortOrder { get; set; }
    public Guid? CreatedByUserId { get; set; }
    /// <summary>Cover photo (web path or URL); null = colored card.</summary>
    public string? ImageUrl { get; set; }
}

/// <summary>One meal photo analysis (for the daily limit). The photo itself is never stored.</summary>
/// <summary>One "Que cuisiner ?" request (daily limit; nothing about the fridge is kept).</summary>
public sealed class RecipeIdeaUsage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class MealPhotoUsage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public int Items { get; set; }
    /// <summary>"Ajout en une phrase" (text or voice), counted apart from photos.</summary>
    public bool FromText { get; set; }
}

/// <summary>A browser/phone that accepted notifications (Web Push subscription). Deleted when the push service says it is gone.</summary>
public sealed class PushDevice
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string Endpoint { get; set; } = "";
    public string P256dh { get; set; } = "";
    public string Auth { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? LastSuccessAt { get; set; }
}

/// <summary>What a member likes (sport, cooking styles). Optional; see <see cref="Endpoints.PreferenceEndpoints"/>. No row = nothing said.</summary>
public sealed class MemberPreferences
{
    public Guid ProfileId { get; set; }
    /// <summary>jsonb: places, equipment by place, level, goal, minutes, days, interests.</summary>
    public string? Sport { get; set; }
    public List<string> FoodTopics { get; set; } = [];
    public DateTimeOffset UpdatedAt { get; set; }
}

/// <summary>Reminder preferences of a member (local times in <see cref="TimeZone"/>).</summary>
public sealed class NotificationSettings
{
    public Guid ProfileId { get; set; }
    public string TimeZone { get; set; } = "America/Toronto";
    public bool MealsEnabled { get; set; } = true;
    public TimeOnly BreakfastAt { get; set; } = new(9, 30);
    public TimeOnly LunchAt { get; set; } = new(13, 30);
    public TimeOnly DinnerAt { get; set; } = new(19, 30);
    public bool WeighInEnabled { get; set; } = true;
    public DayOfWeek WeighInDay { get; set; } = DayOfWeek.Monday;
    public TimeOnly WeighInAt { get; set; } = new(7, 30);
    public bool WaterEnabled { get; set; } = true;
    public bool ProgramEnabled { get; set; } = true;
    public bool ProEnabled { get; set; } = true;
    /// <summary>Sunday evening: "your weekly recap is ready".</summary>
    public bool WeeklyRecapEnabled { get; set; } = true;
    /// <summary>"Mon frigo": what expires within 2 days (daily, 17 h) and what has not been used for 14 days (Saturday, 10 h).</summary>
    public bool FridgeEnabled { get; set; } = true;
    /// <summary>News sent by the team to all members (Admin › Notifications).</summary>
    public bool NewsEnabled { get; set; } = true;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>One reminder sent (avoids sending the same one twice the same local day).</summary>
public sealed class NotificationLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public string Kind { get; set; } = "";
    public DateOnly LocalDate { get; set; }
    public DateTimeOffset SentAt { get; set; } = DateTimeOffset.UtcNow;
}

public enum ProgramDuration { Day, Week, Month }

/// <summary>A template started by a user: the copied plan + a snapshot of the expected results, for "prévu vs réel".</summary>
public sealed class PlanProgram
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public Guid? TemplateId { get; set; }
    public Guid? MealPlanId { get; set; }
    public string TemplateName { get; set; } = "";
    public TemplateGoal Goal { get; set; }
    public ProgramDuration Duration { get; set; }
    public DateOnly StartDate { get; set; }
    public DateOnly EndDate { get; set; }
    public double StartWeightKg { get; set; }
    public double MaintenanceKcal { get; set; }
    public double TargetKcal { get; set; }
    /// <summary>Expected weekly change (kg), null at maintenance.</summary>
    public double? WeeklyMinKg { get; set; }
    public double? WeeklyMaxKg { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? EndedAt { get; set; }
}

/// <summary>A slot in the plan. Same structure as the Excel: per meal, typed slots (A, A, Q, I, I, I) + snacks (A, Q, I).</summary>
public sealed class MealPlanItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid MealPlanId { get; set; }
    /// <summary>0 = Monday … 6 = Sunday (always 0 for a single-day plan).</summary>
    public int DayIndex { get; set; }
    public MealType Meal { get; set; }
    public int Slot { get; set; }
    public FoodGroup SlotGroup { get; set; }
    public bool IsSnack { get; set; }
    public int FoodId { get; set; }
    public Food? Food { get; set; }
    public double Quantity { get; set; }
}

public sealed class Subscription
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string StripeCustomerId { get; set; } = "";
    public string? StripeSubscriptionId { get; set; }
    public string? StripePriceId { get; set; }
    /// <summary>Stripe status: active, trialing, past_due, canceled, incomplete…</summary>
    public string Status { get; set; } = "none";
    public DateTimeOffset? CurrentPeriodEnd { get; set; }
    /// <summary>From a live Stripe key (true) or the sandbox (false, the default: every row before the launch).</summary>
    public bool LiveMode { get; set; }
    public bool CancelAtPeriodEnd { get; set; }
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public bool IsPremium(DateTimeOffset now) =>
        Status is "active" or "trialing" && (CurrentPeriodEnd is null || CurrentPeriodEnd > now);

    /// <summary>The last payment did not go through: Stripe still holds the subscription and tries the card again.</summary>
    public bool NeedsPayment => IsUnpaid(Status);
    /// <summary>Stripe can still charge for it. While this is true, no second subscription, and no silent account deletion.</summary>
    public bool IsOngoing => IsOngoingStatus(Status);

    public static bool IsUnpaid(string status) => status is "past_due" or "unpaid";
    public static bool IsOngoingStatus(string status) => status is "active" or "trialing" or "paused" || IsUnpaid(status);
}

/// <summary>Pro portal access request (/professionnels form). Personal data: never logged (Law 25).</summary>
public sealed class ProAccessRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string Email { get; set; } = "";
    /// <summary>Practice type code (see ProAccessEndpoints.PracticeTypes).</summary>
    public string PracticeType { get; set; } = "";
    /// <summary>Consent date (contact for portal opening only).</summary>
    public DateTimeOffset ConsentAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
    /// <summary>Date the pro role was granted (admin).</summary>
    public DateTimeOffset? GrantedAt { get; set; }
}

/// <summary>Pro's note in a client file.</summary>
public sealed class ProNote
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public string Text { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public enum QuestionnaireKind { Evaluation, Review }

/// <summary>Filled questionnaire. AnswersJson: JSON object { questionId: text }.</summary>
public sealed class QuestionnaireResponse
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public QuestionnaireKind Kind { get; set; }
    public string AnswersJson { get; set; } = "{}";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>Invitation from a pro to link a client file to the client's own account (link sent by email or copied).</summary>
public sealed class ProInvitation
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ClientProfileId { get; set; }
    public Guid ProUserId { get; set; }
    /// <summary>SHA-256 of the token (the token itself is only in the link).</summary>
    public string TokenHash { get; set; } = "";
    /// <summary>What the pro follows this client for (B-41): nutrition, training, or both.</summary>
    public bool Nutrition { get; set; } = true;
    public bool Training { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset ExpiresAt { get; set; }
    public DateTimeOffset? AcceptedAt { get; set; }
    public DateTimeOffset? ClosedAt { get; set; }
}

/// <summary>
/// The client's account linked to the pro's file. The client sees the plans (of the scope) and recommendations of the file.
/// What the pro sees is two separate consents (Law 25), each dated and withdrawable on its own: the journal (with the
/// weigh-ins and habits) and the training sessions. Null = not shared. The whole link can be ended at any time by either side.
/// </summary>
public sealed class ProClientLink
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ClientProfileId { get; set; }
    public Guid ProUserId { get; set; }
    public Guid UserId { get; set; }
    /// <summary>The day the client accepted the invitation. It opens nothing by itself.</summary>
    public DateTimeOffset ConsentAt { get; set; }
    public bool Nutrition { get; set; } = true;
    public bool Training { get; set; }
    public DateTimeOffset? JournalConsentAt { get; set; }
    public DateTimeOffset? SessionsConsentAt { get; set; }
    public DateTimeOffset? RevokedAt { get; set; }
}

/// <summary>Supplement recommended by the pro in a client file (product id = shop id).</summary>
public sealed class ClientSupplement
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public string ProductId { get; set; } = "";
    public string? Note { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>
/// What an admin or content editor did (who, when, what, on what). Never personal health data in the details (Law 25):
/// a role name, a plan name, a field name, not a weight or a journal entry.
/// </summary>
public sealed class AdminAuditEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateTimeOffset At { get; set; } = DateTimeOffset.UtcNow;
    public Guid ActorUserId { get; set; }
    public string ActorEmail { get; set; } = "";
    /// <summary>Short code, e.g. "role.add", "role.remove", "template.publish".</summary>
    public string Action { get; set; } = "";
    /// <summary>What it applied to (an email, a plan name).</summary>
    public string Target { get; set; } = "";
    public string? Details { get; set; }
}

/// <summary>Admin › Forfaits: a feature moved to Free or Premium, or its daily limit changed. No row = default.</summary>
public sealed class FeatureSetting
{
    public string Code { get; set; } = "";
    public bool Premium { get; set; }
    public int? DailyLimit { get; set; }
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>A search in the food list that found nothing (term only, never who searched): what to add next.</summary>
public sealed class FoodSearchMiss
{
    public string Term { get; set; } = "";
    public int Count { get; set; }
    public DateTimeOffset LastAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>Coach tip text written by the team for one situation (see RecapEndpoints.TipKeys). No row = default text.</summary>
public sealed class CoachMessage
{
    public string Key { get; set; } = "";
    public string Text { get; set; } = "";
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>Photo uploaded in the admin (recipe, food), already resized and compressed by the browser. Served by /api/images/{id}.</summary>
public sealed class StoredImage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string ContentType { get; set; } = "image/webp";
    public byte[] Data { get; set; } = [];
    public DateTimeOffset CreatedAt { get; set; }
}

/// <summary>A supplement sold in the shop, managed in Admin › Boutique. The price here is the one charged at checkout.</summary>
public sealed class ShopProductRow
{
    /// <summary>Stable identifier (slug): kept in carts and in the pros' recommendations.</summary>
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public string Brand { get; set; } = "";
    /// <summary>Format sold, e.g. "1 kg, 30 portions".</summary>
    public string? Format { get; set; }
    /// <summary>Cents CAD before tax. Null = price to come: shown, not purchasable.</summary>
    public long? PriceCents { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsActive { get; set; } = true;
    public int Position { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }

    // The product's own page (/boutique/{id}). Text written by the team, never a health claim. The page exists only
    // when it is switched on AND has a description: until then the site shows nothing about it.
    public string? Description { get; set; }
    public string? Ingredients { get; set; }
    public string? Directions { get; set; }
    public string? Warnings { get; set; }
    /// <summary>Natural Product Number of Health Canada: 8 digits.</summary>
    public string? Npn { get; set; }
    public bool SheetOn { get; set; }
    public bool HasSheet => SheetOn && !string.IsNullOrWhiteSpace(Description);
}

/// <summary>
/// What a real person said about the service. Shown on the home page only once published, which requires their written
/// consent (their name is personal data). Withdrawn consent = deleted, not hidden.
/// </summary>
public sealed class Testimonial
{
    public Guid Id { get; set; } = Guid.NewGuid();
    /// <summary>As the person agreed to be named: "Julie T.".</summary>
    public string Name { get; set; } = "";
    /// <summary>"Membre depuis 3 mois", "Kinésiologue, Granby".</summary>
    public string? Detail { get; set; }
    public string Text { get; set; } = "";
    /// <summary>When a member of the team confirmed holding the person's written consent.</summary>
    public DateTimeOffset? ConsentAt { get; set; }
    public bool IsPublished { get; set; }
    public int Position { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

/// <summary>Shop settings (single row, Id = 1).</summary>
public sealed class ShopSettingsRow
{
    public int Id { get; set; } = 1;
    /// <summary>Flat shipping fee in cents. Null = shop closed (checkout refused).</summary>
    public long? ShippingCents { get; set; }
    public long? FreeShippingFromCents { get; set; }
    public DateTimeOffset UpdatedAt { get; set; }
}

/// <summary>
/// One distinct error of the site or the API, with how often it happened. No personal data (Law 25): no account, no
/// address, no message typed by anyone; see <see cref="IamNutrition.Api.Errors.ErrorScrubber"/>. Deleted 90 days after the last time.
/// </summary>
public sealed class ErrorReport
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string Fingerprint { get; set; } = "";
    /// <summary>web · api</summary>
    public string Source { get; set; } = "";
    public string Kind { get; set; } = "";
    public string Message { get; set; } = "";
    /// <summary>The page or the route, identifiers replaced by ":id".</summary>
    public string Location { get; set; } = "";
    /// <summary>Places in our own code, one per line, from the last time.</summary>
    public string Frames { get; set; } = "";
    public string? Version { get; set; }
    public string? Browser { get; set; }
    public int Count { get; set; }
    public DateTimeOffset FirstAt { get; set; }
    public DateTimeOffset LastAt { get; set; }
    public DateTimeOffset? ResolvedAt { get; set; }
    /// <summary>It came back after being marked as fixed.</summary>
    public bool Reopened { get; set; }
}
