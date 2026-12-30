namespace IamNutrition.Api.Data;

// Volet Entraînement: the exercise side of the app, built like the nutrition side
// (exercise library ↔ foods, workout journal ↔ food journal, my plans ↔ meal plans, programs ↔ plan templates).

public enum ExerciseKind { Strength, Cardio, Mobility }
public enum MuscleGroup { FullBody, Legs, Glutes, Chest, Back, Shoulders, Arms, Core, Cardio, Mobility }
public enum Equipment { None, Dumbbells, Kettlebell, Barbell, Machine, Band, PullUpBar, CardioMachine }
public enum TrainingLevel { Beginner, Intermediate, Advanced }
/// <summary>How one set is measured: repetitions, seconds held (plank), or minutes (cardio).</summary>
public enum ExerciseMeasure { Reps, Seconds, Minutes }
public enum TrainingGoal { Start, Strength, Muscle, Cardio, WeightLoss, Mobility }
public enum TrainingPlace { Home, Gym, Outdoor }

/// <summary>An exercise of the shared library (Admin › Exercices). MET = calories, as the nutrition engine uses for activities.</summary>
public sealed class Exercise
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    /// <summary>Lowercase name without accents, for search.</summary>
    public string NormalizedName { get; set; } = "";
    public ExerciseKind Kind { get; set; }
    public MuscleGroup Muscle { get; set; }
    public Equipment Equipment { get; set; }
    public TrainingLevel Level { get; set; }
    public ExerciseMeasure Measure { get; set; }
    /// <summary>Metabolic equivalent (Compendium of Physical Activities): kcal = MET × kg × hours.</summary>
    public double Met { get; set; }
    /// <summary>How to do it, one step per line.</summary>
    public string? Instructions { get; set; }
    public string? ImageUrl { get; set; }
    public bool IsActive { get; set; } = true;
    /// <summary>Last change by the team. The seeder never overwrites an edited exercise.</summary>
    public DateTimeOffset? EditedAt { get; set; }
    public string Source { get; set; } = "seed";
}

/// <summary>A training week: days 0 (Monday) to 6, each with its exercises. ProfileId null = the content of a program (<see cref="WorkoutTemplate"/>, same Id).</summary>
public sealed class WorkoutPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? ProfileId { get; set; }
    /// <summary>The content of a pro's own plan (<see cref="ProPlan"/>): no profile then.</summary>
    public Guid? ProPlanId { get; set; }
    /// <summary>In a client's file: the pro's plan it was copied from.</summary>
    public Guid? FromProPlanId { get; set; }
    public string Name { get; set; } = "";
    public string? Notes { get; set; }
    public List<WorkoutPlanItem> Items { get; set; } = [];
    /// <summary>In a pro's client file: when the pro sent it. Null = still being written, the client does not see it.</summary>
    public DateTimeOffset? SentAt { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class WorkoutPlanItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid WorkoutPlanId { get; set; }
    /// <summary>0 = Monday … 6 = Sunday.</summary>
    public int DayIndex { get; set; }
    public int Position { get; set; }
    public int ExerciseId { get; set; }
    public Exercise? Exercise { get; set; }
    public int Sets { get; set; } = 3;
    /// <summary>Per set, in the exercise's measure (reps, seconds or minutes).</summary>
    public int Amount { get; set; } = 10;
    public int? RestSeconds { get; set; }
    /// <summary>The load to aim for, if one is prescribed.</summary>
    public double? WeightKg { get; set; }
    public string? Note { get; set; }
    /// <summary>When the pro last looked at this exercise from the follow-up, changed or not: what was noted before no longer calls for a look.</summary>
    public DateTimeOffset? AdjustedAt { get; set; }
}

/// <summary>A ready-made program published by the team or a trainer. Its content is a <see cref="WorkoutPlan"/> without owner, same Id.</summary>
public sealed class WorkoutTemplate
{
    public Guid Id { get; set; }
    public WorkoutPlan? Plan { get; set; }
    public TrainingGoal Goal { get; set; }
    public TrainingLevel Level { get; set; }
    public TrainingPlace Place { get; set; }
    public string Summary { get; set; } = "";
    public string? Description { get; set; }
    /// <summary>Suggested length of the program, in weeks.</summary>
    public int Weeks { get; set; } = 4;
    /// <summary>Name shown as the author ("Par …"): the trainer or I AM NUTRITION.</summary>
    public string AuthorName { get; set; } = "I AM NUTRITION";
    public bool IsPublished { get; set; }
    /// <summary>Open to free members even when programs are Premium (Admin › Forfaits): the starter program.</summary>
    public bool IsFree { get; set; }
    public int SortOrder { get; set; }
    public Guid? CreatedByUserId { get; set; }
    public string? ImageUrl { get; set; }
}

/// <summary>One exercise done on a day (training journal). Kcal is computed when saved, from the exercise's MET and the member's weight.</summary>
public sealed class WorkoutLogEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProfileId { get; set; }
    public DateOnly Date { get; set; }
    public int ExerciseId { get; set; }
    public Exercise? Exercise { get; set; }
    public int? Sets { get; set; }
    public int? Amount { get; set; }
    public double? WeightKg { get; set; }
    /// <summary>Set by set, when noted in a guided session. Sets, Amount and WeightKg then sum it up: how many, the average, the heaviest. Null = noted as a whole.</summary>
    public List<LoggedSet>? SetLog { get; set; }
    public double Minutes { get; set; }
    public double Kcal { get; set; }
    /// <summary>The plan row this entry checks off ("Fait" on the planned session). Null = added freely.</summary>
    public Guid? PlanItemId { get; set; }
    /// <summary>How it felt, and a word about it: asked only for the plan of a pro the member shares their sessions with.</summary>
    public ExerciseFeeling? Feeling { get; set; }
    public string? FeelingNote { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>One set done: reps, seconds or minutes (the exercise's measure), and the load if there was one.</summary>
public sealed record LoggedSet(int Amount, double? WeightKg);

/// <summary>"Facile", "correct", "trop dur".</summary>
public enum ExerciseFeeling { Easy, Right, Hard }
