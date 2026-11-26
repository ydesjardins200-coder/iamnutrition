import type { PersonalTargets, ProgramDuration, TemplateGoal, UnitSystem } from "@/lib/api";
import { kgToLb } from "@/lib/format";
import type { Tone } from "@/components/app/PhotoCard";

/** Icons per goal (stroke paths, 24×24). */
/** Card color per goal. */
export const TONE: Record<TemplateGoal, Tone> = { WeightLoss: "coral", Muscle: "plum", Cardio: "amber", Maintain: "leaf", Energy: "teal" };

export const GOAL_ICON: Record<TemplateGoal, string> = {
  WeightLoss: "M3 7l6 6 4-4 8 8M15 17h6v-6",
  Muscle: "M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12",
  Cardio: "M3 12h4l3-7 4 14 3-7h4",
  Maintain: "M4 12h16M12 4v4M12 16v4M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  Energy: "M13 2 4 14h7l-1 8 9-12h-7l1-8Z",
};

/** What to expect when there is no calorie gap (maintenance-level templates). */
const STABLE: Record<TemplateGoal, string> = {
  WeightLoss: "Poids stable",
  Muscle: "Poids stable",
  Cardio: "Poids stable, énergie pour tes séances",
  Maintain: "Poids stable, à ±1 kg près",
  Energy: "Énergie plus stable dans la journée",
};

export const DURATION_WEEKS: Record<ProgramDuration, number> = { Day: 1 / 7, Week: 1, Month: 4 };
export const DURATION_LABEL: Record<ProgramDuration, string> = { Day: "Jour", Week: "Semaine", Month: "Mois" };

const nf = new Intl.NumberFormat("fr-CA", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const signed = (v: number, unit: UnitSystem) => {
  const x = unit === "Metric" ? v : kgToLb(v);
  const s = nf.format(Math.abs(x));
  return x < 0 ? `−${s}` : `+${s}`;
};

/** "−0,2 à −0,4 kg" (closest to zero first), or null at maintenance. */
export function rangeText(min: number | null, max: number | null, weeks: number, unit: UnitSystem): string | null {
  if (min === null || max === null) return null;
  const a = min * weeks, b = max * weeks;
  const [near, far] = Math.abs(a) <= Math.abs(b) ? [a, b] : [b, a];
  return `${signed(near, unit)} à ${signed(far, unit)} ${unit === "Metric" ? "kg" : "lb"}`;
}

/** One-line expected result for a card: weekly range or the goal's stable text. */
export function expectedText(goal: TemplateGoal, personal: PersonalTargets | null, unit: UnitSystem): string {
  const r = personal ? rangeText(personal.weeklyMinKg, personal.weeklyMaxKg, 1, unit) : null;
  return r ? `environ ${r} / semaine` : STABLE[goal];
}

export const stableText = (goal: TemplateGoal) => STABLE[goal];
