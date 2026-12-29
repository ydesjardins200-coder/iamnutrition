/**
 * BACKUP ENGINE (browser), exact mirror of api/src/IamNutrition.Core/Nutrition/NutritionEngine.cs.
 * Used when the API does not answer, so the calculators stay alive, and at build time for the examples of the guides.
 * The API remains the source of truth. Any rule change must be made in BOTH places:
 * the parity tests (web/src/lib/engine.test.ts) replay the same Excel cases as the C# tests.
 */
import type { ActivityLevel, FoodGroup, FoodUnit, Goal, NutritionTargets, Sex } from "./api";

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
  // Plan templates (NutritionSettings.Template* / Projection*).
  templateScaleMinFactor: 0.25,
  templateScaleMaxFactor: 4,
  templateRoundStepG: 5,
  templateRoundStepUnit: 0.5,
  projectionKcalPerKg: 7700,
  projectionLowFactor: 0.5,
  // "Remplacer" and "Il te reste…" (NutritionSettings.Swap* / Fill*).
  swapMaxKcalGap: 0.35,
  swapMaxPortions: 4,
  suggestMaxUnits: 4,
  fillMaxProteinG: 35,
  fillKcalMargin: 50,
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

/* ---------- Plan templates (mirror of NutritionEngine.Templates.cs) ---------- */

export interface TemplateSlot {
  group: FoodGroup; unit: FoodUnit; quantity: number;
  /** Values for the reference portion. */
  portion: number; kcal: number; protein: number; carb: number; fat: number;
}

const forQuantity = (s: TemplateSlot, q: number) => {
  if (s.portion <= 0 || q <= 0) return { kcal: 0, protein: 0, carb: 0, fat: 0 };
  const r = q / s.portion;
  return { kcal: s.kcal * r, protein: s.protein * r, carb: s.carb * r, fat: s.fat * r };
};

export function roundPortion(quantity: number, unit: FoodUnit) {
  const step = unit === "Unit" ? SETTINGS.templateRoundStepUnit : SETTINGS.templateRoundStepG;
  if (step <= 0) return quantity;
  return Math.max(step, Math.round(quantity / step) * step);
}

const det3 = (a: number[][]) =>
  a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
  a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
  a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);

function solve3(m: number[][], b: number[]): number[] | null {
  const d = det3(m);
  if (Math.abs(d) < 1e-6) return null;
  return [0, 1, 2].map((c) => det3(m.map((row, r) => row.map((v, k) => (k === c ? b[r] : v)))) / d);
}

/** Same as NutritionEngine.ScaleDay: one factor per slot group, fallback to one calorie factor, then rounding. */
export function scaleDay(slots: TemplateSlot[], proteinG: number, carbG: number, fatG: number): number[] {
  if (slots.length === 0) return [];
  const groups: FoodGroup[] = ["Protein", "Fat", "Carb"];
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const s of slots) {
    const g = groups.indexOf(s.group);
    if (g < 0) continue;
    const n = forQuantity(s, s.quantity);
    m[0][g] += n.protein; m[1][g] += n.carb; m[2][g] += n.fat;
  }
  const { templateScaleMinFactor: lo, templateScaleMaxFactor: hi } = SETTINGS;
  const f = solve3(m, [proteinG, carbG, fatG]);
  let perGroup: number[];
  if (f && f.every((x) => x >= lo && x <= hi)) perGroup = f;
  else {
    const dayKcal = slots.reduce((a, s) => a + forQuantity(s, s.quantity).kcal, 0);
    const target = proteinG * 4 + carbG * 4 + fatG * 9;
    const k = dayKcal > 0 ? Math.min(hi, Math.max(lo, target / dayKcal)) : 1;
    perGroup = [k, k, k];
  }
  return slots.map((s) => {
    const g = groups.indexOf(s.group);
    return roundPortion(s.quantity * (g < 0 ? 1 : perGroup[g]), s.unit);
  });
}

/** Same as NutritionEngine.Projection: weekly change range in kg (null at maintenance). */
export function projection(maintenanceKcal: number, targetKcal: number) {
  const gap = targetKcal - maintenanceKcal;
  if (Math.abs(gap) < 1 || SETTINGS.projectionKcalPerKg <= 0) return null;
  const full = (gap * 7) / SETTINGS.projectionKcalPerKg;
  const low = full * SETTINGS.projectionLowFactor;
  return { weeklyMinKg: Math.min(low, full), weeklyMaxKg: Math.max(low, full) };
}

/** Food values for its reference portion (same shape as a template slot, without group/quantity). */
export type FoodValues = Pick<TemplateSlot, "portion" | "kcal" | "protein" | "carb" | "fat">;
const valuesFor = (f: FoodValues, q: number) => forQuantity({ ...f, group: "Protein", unit: "Gram", quantity: q }, q);
const keyMacro = (g: FoodGroup, f: FoodValues, q: number) => { const n = valuesFor(f, q); return g === "Protein" ? n.protein : g === "Carb" ? n.carb : n.fat; };

/** Mirror of NutritionEngine.EquivalentQuantity: same key macro, rounded; null when not a real equivalent. */
export function equivalentQuantity(group: FoodGroup, from: FoodValues, fromQuantity: number, to: FoodValues, toUnit: FoodUnit): number | null {
  const need = keyMacro(group, from, fromQuantity), per = keyMacro(group, to, to.portion);
  if (need <= 0 || per <= 0 || to.portion <= 0) return null;
  const raw = (need / per) * to.portion;
  if (raw > to.portion * SETTINGS.swapMaxPortions) return null;
  const q = roundPortion(raw, toUnit);
  if (toUnit === "Unit" && q > SETTINGS.suggestMaxUnits) return null;
  const kFrom = valuesFor(from, fromQuantity).kcal, kTo = valuesFor(to, q).kcal;
  if (kFrom > 0 && Math.abs(kTo - kFrom) / kFrom > SETTINGS.swapMaxKcalGap) return null;
  return q;
}

/** Mirror of NutritionEngine.FillQuantity: protein left (capped), within the calories left + margin. */
export function fillQuantity(proteinLeftG: number, kcalLeft: number, food: FoodValues, unit: FoodUnit): number | null {
  if (proteinLeftG < 1 || food.portion <= 0 || food.protein <= 0) return null;
  const want = Math.min(proteinLeftG, SETTINGS.fillMaxProteinG);
  let q = roundPortion((want / food.protein) * food.portion, unit);
  const step = unit === "Unit" ? SETTINGS.templateRoundStepUnit : SETTINGS.templateRoundStepG;
  while (q - step >= step && valuesFor(food, q).protein > proteinLeftG + 5) q -= step;
  if (unit === "Unit" && q > SETTINGS.suggestMaxUnits) return null;
  if (valuesFor(food, q).kcal > kcalLeft + SETTINGS.fillKcalMargin) return null;
  return q;
}
