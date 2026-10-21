/**
 * BACKUP ENGINE (browser), exact mirror of api/src/IamNutrition.Core/Nutrition/NutritionEngine.cs.
 * Used ONLY when the API does not answer, so the calculators stay alive.
 * The API remains the source of truth. Any rule change must be made in BOTH places:
 * the parity tests (web/src/lib/engine.test.ts) replay the same Excel cases as the C# tests.
 */
import type { ActivityLevel, Goal, NutritionTargets, Sex } from "./api";

export const KG_PER_LB = 0.45359237;
const LITERS_PER_OZ = 0.0295735;

/** Defaults identical to NutritionSettings.cs. */
export const SETTINGS = {
  activityFactors: { Sedentary: 1.2, LightlyActive: 1.375, Active: 1.55, VeryActive: 1.725, ExtraActive: 1.9 } as Record<ActivityLevel, number>,
  exercises: {
    walk_5kmh: { label: "Marche 5 km/h", met: 4.5 },
    jog_moderate: { label: "Jogging modéré", met: 7 },
    run_10_12kmh: { label: "Course 10-12 km/h", met: 10.4 },
    weights: { label: "Musculation", met: 3.5 },
    stair_sim: { label: "Simulateur d'escalier", met: 6 },
    bike_moderate: { label: "Vélo modéré", met: 6.8 },
    bike_intense: { label: "Vélo intense", met: 8 },
    step: { label: "Step", met: 5.5 },
    elliptical_light: { label: "Elliptique léger", met: 3 },
    elliptical_medium: { label: "Elliptique moyen", met: 5 },
    elliptical_vigorous: { label: "Elliptique vigoureux", met: 8 },
    weights_circuit: { label: "Musculation en circuit", met: 8 },
  } as Record<string, { label: string; met: number }>,
  proteinMinGPerKg: 1.2,
  proteinMaxGPerKg: 1.8,
  fatMinPct: 0.2, fatMaxPct: 0.35,
  carbMinPct: 0.45, carbMaxPct: 0.65,
  waterOzPerLb: 0.5,
  // Dominic's document "Règles de calcul B2B/B2C": loss -15 % (-10 to -20), gain +10 % (+5 to +15).
  goalAdjustmentPct: { Maintain: 0, Lose: -0.15, Gain: 0.10 } as Record<Goal, number>,
  goalAdjustmentRange: { Maintain: [0, 0], Lose: [-0.2, -0.1], Gain: [0.05, 0.15] } as Record<Goal, [number, number]>,
  lowKcalAlert: { M: 1500, F: 1200 } as Record<Sex, number>,
  minAge: 18,
  sleep: { min: 7, max: 9 },
};

export interface EngineProfile {
  age: number; sex: Sex; weightKg: number; heightCm: number; activityLevel: ActivityLevel; goal?: Goal; activityFactorOverride?: number;
  /** Adjustment chosen within the goal range (e.g. -0.10). */
  goalAdjustmentPct?: number | null;
}

export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const feetInchesToCm = (ft: number, inches: number) => ft * 30.48 + inches * 2.54;

export const bmr = (p: EngineProfile) => 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === "M" ? 5 : -161);

/** MET × 0.0035 L/kg/min × kg × min × 5 kcal/L ("Kcal exercice" G8). */
export function exerciseKcal(weightKg: number, exercises: { activityCode: string; minutesPerDay: number }[]) {
  return exercises.reduce((sum, e) => {
    if (e.minutesPerDay <= 0) return sum;
    const a = SETTINGS.exercises[e.activityCode];
    if (!a) throw new Error(`Activité inconnue : ${e.activityCode}`);
    return sum + a.met * 0.0035 * weightKg * e.minutesPerDay * 5;
  }, 0);
}

const range = (min: number, max: number) => ({ min, max, mid: (min + max) / 2 });

export function goalAdjustment(p: EngineProfile) {
  const goal = p.goal ?? "Maintain";
  if (p.goalAdjustmentPct === undefined || p.goalAdjustmentPct === null) return SETTINGS.goalAdjustmentPct[goal];
  const [min, max] = SETTINGS.goalAdjustmentRange[goal];
  if (p.goalAdjustmentPct < min - 1e-9 || p.goalAdjustmentPct > max + 1e-9) throw new Error("Ajustement hors de la plage permise.");
  return p.goalAdjustmentPct;
}

export function compute(p: EngineProfile, exercises: { activityCode: string; minutesPerDay: number }[] = []): NutritionTargets {
  if (p.age < SETTINGS.minAge) throw new Error(`Le calcul est offert à partir de ${SETTINGS.minAge} ans. Avant cet âge, parle à un professionnel de la santé.`);
  const b = bmr(p);
  const factor = p.activityFactorOverride ?? SETTINGS.activityFactors[p.activityLevel];
  const ex = exerciseKcal(p.weightKg, exercises);
  const maintenance = b * factor + ex;
  const adjustment = goalAdjustment(p);
  const target = maintenance * (1 + adjustment);
  const protein = range(p.weightKg * SETTINGS.proteinMinGPerKg, p.weightKg * SETTINGS.proteinMaxGPerKg);
  const waterL = (p.weightKg / KG_PER_LB) * SETTINGS.waterOzPerLb * LITERS_PER_OZ;
  return {
    bmrKcal: b,
    activityFactor: factor,
    exerciseKcal: ex,
    maintenanceKcal: maintenance,
    targetKcal: target,
    proteinG: protein,
    proteinRefG: protein.mid,
    fatG: range(target * SETTINGS.fatMinPct / 9, target * SETTINGS.fatMaxPct / 9),
    carbG: range(target * SETTINGS.carbMinPct / 4, target * SETTINGS.carbMaxPct / 4),
    waterL,
    waterCups: (waterL * 1000) / 250,
    fibreG: p.sex === "M" ? (p.age >= 51 ? 30 : 38) : (p.age >= 51 ? 21 : 25),
    sleepHours: range(SETTINGS.sleep.min, SETTINGS.sleep.max),
    goalAdjustmentPct: adjustment,
    lowKcalAlert: target < SETTINGS.lowKcalAlert[p.sex],
  };
}

/** Same answer as GET /api/meta/exercises?weightLb= */
export function exerciseCatalog(weightLb: number) {
  const kg = lbToKg(weightLb);
  return Object.entries(SETTINGS.exercises).map(([code, a]) => ({
    code, label: a.label, met: a.met, kcalPerHour: exerciseKcal(kg, [{ activityCode: code, minutesPerDay: 60 }]),
  }));
}
