namespace IamNutrition.Core.Nutrition;

/// <summary>
/// Adjustable values for the engine. Defaults = Dominic's Excel (PLAN_ALIMENTAIRE_VRAI.xlsm).
/// Bound to the "Nutrition" section of the configuration: changeable without touching the code.
/// </summary>
public sealed class NutritionSettings
{
    /// <summary>
    /// Activity factors multiplying the BMR: standard Mifflin multipliers (decision by Dominic, 2026-10-21).
    /// The Excel used 1.0 / 1.11 / 1.25 / 1.48 (IOM coefficients), which have been replaced.
    /// </summary>
    public Dictionary<ActivityLevel, double> ActivityFactorsMale { get; set; } = new()
    {
        [ActivityLevel.Sedentary] = 1.2,
        [ActivityLevel.LightlyActive] = 1.375,
        [ActivityLevel.Active] = 1.55,
        [ActivityLevel.VeryActive] = 1.725,
        [ActivityLevel.ExtraActive] = 1.9,
    };

    public Dictionary<ActivityLevel, double> ActivityFactorsFemale { get; set; } = new()
    {
        [ActivityLevel.Sedentary] = 1.2,
        [ActivityLevel.LightlyActive] = 1.375,
        [ActivityLevel.Active] = 1.55,
        [ActivityLevel.VeryActive] = 1.725,
        [ActivityLevel.ExtraActive] = 1.9,
    };

    /// <summary>
    /// Health Canada daily values (nutrition labelling, adults and children 4+): sodium 2,300 mg,
    /// saturated + trans fat 20 g. Used as the weekly-recap reference, not as a personal target.
    /// </summary>
    public double SodiumDailyValueMg { get; set; } = 2300;
    public double SatFatDailyValueG { get; set; } = 20;

    /// <summary>Exercise catalog (METs). Excel: "Kcal exercice".</summary>
    public Dictionary<string, ExerciseActivity> Exercises { get; set; } = new()
    {
        ["walk_5kmh"] = new("Marche 5 km/h", 4.5),
        ["jog_moderate"] = new("Jogging modéré", 7),
        ["run_10_12kmh"] = new("Course 10-12 km/h", 10.4),
        ["weights"] = new("Musculation", 3.5),
        ["stair_sim"] = new("Simulateur d'escalier", 6),
        ["bike_moderate"] = new("Vélo modéré", 6.8),
        ["bike_intense"] = new("Vélo intense", 8),
        ["step"] = new("Step", 5.5),
        ["elliptical_light"] = new("Elliptique léger", 3),
        ["elliptical_medium"] = new("Elliptique moyen", 5),
        ["elliptical_vigorous"] = new("Elliptique vigoureux", 8),
        ["weights_circuit"] = new("Musculation en circuit", 8),
    };

    /// <summary>Protein in g/kg (Excel dashboard: min F10 = 1.2, max F13 = 1.8). Same for men and women (confirmed).</summary>
    public double ProteinMinGPerKg { get; set; } = 1.2;
    public double ProteinMaxGPerKg { get; set; } = 1.8;

    /// <summary>Share of calories from fat (20–35%) and carbs (45–65%).</summary>
    public double FatMinPct { get; set; } = 0.20;
    public double FatMaxPct { get; set; } = 0.35;
    public double CarbMinPct { get; set; } = 0.45;
    public double CarbMaxPct { get; set; } = 0.65;

    /// <summary>Water: ounces per pound of body weight ("Calcul Eau" E10).</summary>
    public double WaterOzPerLb { get; set; } = 0.5;

    /// <summary>
    /// Default calorie adjustment by goal, as a fraction of maintenance.
    /// Dominic's document "Règles de calcul et recommandations B2B/B2C" (2026-10-21): loss -15 %, maintenance 0 %, gain +10 %.
    /// </summary>
    public Dictionary<Goal, double> GoalAdjustmentPct { get; set; } = new()
    {
        [Goal.Maintain] = 0,
        [Goal.Lose] = -0.15,
        [Goal.Gain] = 0.10,
    };

    /// <summary>Allowed choices by goal (same document): loss -10 to -20 %, gain +5 to +15 %.</summary>
    public Dictionary<Goal, AdjustmentRange> GoalAdjustmentRange { get; set; } = new()
    {
        [Goal.Maintain] = new(0, 0),
        [Goal.Lose] = new(-0.20, -0.10),
        [Goal.Gain] = new(0.05, 0.15),
    };

    /// <summary>
    /// Alert thresholds (kcal/day): a lower target raises an alert but is not modified.
    /// These thresholds never guarantee the safety of a plan (Dominic's document, section 3).
    /// </summary>
    public double LowKcalAlertMale { get; set; } = 1500;
    public double LowKcalAlertFemale { get; set; } = 1200;

    /// <summary>Minimum calories (null = no floor). No automatic floor: alert only.</summary>
    public double? MinKcalMale { get; set; }
    public double? MinKcalFemale { get; set; }

    /// <summary>Minimum age for a calculation: minors need a specialized path (Dominic's document, section 3).</summary>
    public int MinAge { get; set; } = 18;

    public double SleepMinHours { get; set; } = 7;
    public double SleepMaxHours { get; set; } = 9;

    /// <summary>
    /// Plan templates: the portions of a template are scaled per day to the user's macros, one factor per slot group
    /// (protein, fat, carbs). A factor outside this range means the template does not fit: fall back to one calorie factor.
    /// </summary>
    public double TemplateScaleMinFactor { get; set; } = 0.25;
    public double TemplateScaleMaxFactor { get; set; } = 4;

    /// <summary>Rounding of scaled portions: grams/ml to the nearest step, units to the nearest half.</summary>
    public double TemplateRoundStepG { get; set; } = 5;
    public double TemplateRoundStepUnit { get; set; } = 0.5;

    /// <summary>
    /// "Remplacer" a food: the equivalent keeps the slot's key macro (protein, carbs or fat). Candidates whose calories
    /// differ by more than this share from the original are left out (e.g. 0.35 = ±35 %).
    /// </summary>
    public double SwapMaxKcalGap { get; set; } = 0.35;

    /// <summary>Largest equivalent portion, in reference portions of the candidate (avoids 600 g of lettuce for rice).</summary>
    public double SwapMaxPortions { get; set; } = 4;

    /// <summary>Largest count proposed for a food counted in units (no "11.5 egg whites" or "35 shrimps").</summary>
    public double SuggestMaxUnits { get; set; } = 4;

    /// <summary>
    /// Everyday foods (start of the name, lowercase without accents): proposed first by "Remplacer", "Il te reste…" and
    /// the matching of photos and sentences, so a member sees chicken or tuna before beaver or grouse. To validate with Dominic.
    /// </summary>
    public string[] EverydayFoods { get; set; } =
    [
        // Protein
        "poulet a griller, poitrine, viande, rotie", "poulet a griller, haut de cuisse, viande,", "poulet hache", "dinde, viande blanche, rotie", "dinde hachee",
        "boeuf hache, extra maigre", "boeuf hache, maigre", "porc longe, filet", "jambon, maigre, roti", "thon, chair pale, en conserve dans l'eau",
        "saumon sockeye", "saumon de l'atlantique d'elevage", "truite arc-en-ciel", "morue de l'atlantique, au four", "aiglefin", "crevettes, bouillies",
        "oeuf cuit dur", "oeufs brouilles", "oeuf poche", "blanc d'oeuf", "tofu, regulier", "viande froide, poitrine de dinde", "viande froide, poitrine de poulet",
        "shake, whey", "shake, isolat", "sardines de l'atlantique",
        // Carbs
        "riz brun", "riz blanc", "quinoa", "couscous", "pain multigrain", "pain de ble entier", "tortilla de ble", "gruau", "spaghetti", "pates",
        "patate douce", "pomme de terre", "banane", "pomme avec pelure", "orange", "bleuets", "fraises", "framboises", "kiwi", "brocoli", "carottes",
        "epinards", "salade jardiniere", "courgette", "chou-fleur", "haricots verts", "poivron", "tomate", "lentilles", "pois chiches", "haricots noirs", "edamame",
        // Fat / dairy
        "huile olive", "beurre d'arachide naturel", "amandes", "noix de grenoble", "avocat", "yogourt grec", "fromage cottage", "fromage cheddar",
        "fromage mozzarella", "graines de chia", "graines de citrouille",
    ];

    /// <summary>
    /// "Il te reste…": protein proposed by one suggestion, at most this many grams (a usual portion), never more than
    /// what is left; the suggestion must also fit in the calories left plus this margin.
    /// </summary>
    public double FillMaxProteinG { get; set; } = 35;
    public double FillKcalMargin { get; set; } = 50;

    /// <summary>
    /// Expected results (estimate, never a promise). Upper bound = theoretical change (kcal gap ÷ kcal per kg);
    /// lower bound = theoretical × low factor (adaptation, adherence). To validate with Dominic.
    /// </summary>
    public double ProjectionKcalPerKg { get; set; } = 7700;
    public double ProjectionLowFactor { get; set; } = 0.5;

    /// <summary>Follow-up: a weigh-in within the expected range ± this many kg counts as "on track" (scale noise).</summary>
    public double ProjectionToleranceKg { get; set; } = 0.5;

    /// <summary>Maintenance templates: weight considered stable within ± this many kg.</summary>
    public double ProjectionMaintainToleranceKg { get; set; } = 1;

    /// <summary>Starting values when Dom creates a template (he adjusts each template afterwards). Examples to validate.</summary>
    public Dictionary<TemplateGoal, TemplateDefaults> TemplateDefaults { get; set; } = new()
    {
        [TemplateGoal.WeightLoss] = new(-0.15, 35, 35, 30),
        [TemplateGoal.Muscle] = new(0.10, 30, 45, 25),
        [TemplateGoal.Cardio] = new(0, 20, 55, 25),
        [TemplateGoal.Maintain] = new(0, 25, 45, 30),
        [TemplateGoal.Energy] = new(0, 25, 50, 25),
    };
}

public sealed record ExerciseActivity(string Label, double Met);

public sealed record AdjustmentRange(double Min, double Max);

public sealed record TemplateDefaults(double KcalAdjustmentPct, int ProteinPct, int CarbPct, int FatPct);
