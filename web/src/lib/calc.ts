import { api, ApiError, type ActivityLevel, type Goal, type NutritionTargets, type Sex } from "./api";
import { compute, exerciseCatalog, feetInchesToCm, lbToKg } from "./engine";

export interface CalcInput {
  age: number; sex: Sex; activityLevel: ActivityLevel; goal: Goal;
  weightLb?: number; heightFeet?: number; heightInches?: number; weightKg?: number; heightCm?: number;
  exercises?: { activityCode: string; minutesPerDay: number }[];
  goalAdjustmentPct?: number | null;
}

/** API down or unreachable (network, 5xx, proxy). A 400 (invalid input) is not masked. */
const unreachable = (err: unknown) => !(err instanceof ApiError) || err.status >= 500 || err.status === 404;

/** Calculation through the API; if the API does not answer, identical backup engine (lib/engine.ts). */
export async function calcWithFallback(input: CalcInput): Promise<NutritionTargets> {
  try {
    return await api.calc(input as unknown as Record<string, unknown>);
  } catch (err) {
    if (!unreachable(err)) throw err;
    const kg = input.weightKg ?? lbToKg(input.weightLb ?? 0);
    const cm = input.heightCm ?? feetInchesToCm(input.heightFeet ?? 0, input.heightInches ?? 0);
    return compute({ age: input.age, sex: input.sex, weightKg: kg, heightCm: cm, activityLevel: input.activityLevel, goal: input.goal, goalAdjustmentPct: input.goalAdjustmentPct }, input.exercises ?? []);
  }
}

/** Exercise catalog with kcal/h; backup if the API does not answer. */
export async function exercisesWithFallback(weightLb: number, signal?: AbortSignal) {
  try {
    const res = await fetch(`/api/meta/exercises?weightLb=${weightLb}`, { signal });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as { code: string; label: string; met: number; kcalPerHour: number }[];
  } catch (err) {
    if (signal?.aborted) throw err;
    return exerciseCatalog(weightLb);
  }
}
