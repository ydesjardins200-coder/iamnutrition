// Volet Entraînement: types, labels and API client (built like the nutrition side).
import { json, request } from "./api";

export type ExerciseKind = "Strength" | "Cardio" | "Mobility";
export type MuscleGroup = "FullBody" | "Legs" | "Glutes" | "Chest" | "Back" | "Shoulders" | "Arms" | "Core" | "Cardio" | "Mobility";
export type Equipment = "None" | "Dumbbells" | "Kettlebell" | "Barbell" | "Machine" | "Band" | "PullUpBar" | "CardioMachine";
export type TrainingLevel = "Beginner" | "Intermediate" | "Advanced";
export type ExerciseMeasure = "Reps" | "Seconds" | "Minutes";
export type TrainingGoal = "Start" | "Strength" | "Muscle" | "Cardio" | "WeightLoss" | "Mobility";
export type TrainingPlace = "Home" | "Gym" | "Outdoor";

export interface ExerciseInfo {
  id: number; name: string; kind: ExerciseKind; muscle: MuscleGroup; equipment: Equipment; level: TrainingLevel;
  measure: ExerciseMeasure; met: number; instructions: string | null; imageUrl: string | null;
}
export interface WorkoutItem {
  id: string; dayIndex: number; position: number; exercise: ExerciseInfo; sets: number; amount: number;
  restSeconds: number | null; note: string | null; minutes: number; kcal: number | null;
}
export interface WorkoutDay { dayIndex: number; items: WorkoutItem[]; minutes: number; kcal: number | null }
export interface WorkoutPlan { id: string; name: string; notes: string | null; followed: boolean; days: WorkoutDay[]; updatedAt: string }
export interface WorkoutPlanSummary { id: string; name: string; trainingDays: number; exercises: number; followed: boolean; updatedAt: string }
export interface WorkoutEntry {
  id: string; exercise: ExerciseInfo; sets: number | null; amount: number | null; weightKg: number | null;
  minutes: number; kcal: number; planItemId: string | null;
}
export interface TrainingDay {
  date: string; planId: string | null; planName: string | null; planned: { item: WorkoutItem; entryId: string | null }[];
  entries: WorkoutEntry[]; minutes: number; kcal: number; weightKg: number;
}
export interface ProgramCard {
  id: string; name: string; goal: TrainingGoal; level: TrainingLevel; place: TrainingPlace; summary: string; weeks: number;
  sessionsPerWeek: number; authorName: string; isFree: boolean; locked: boolean; imageUrl: string | null;
}
export interface ProgramDetail { card: ProgramCard; description: string | null; plan: WorkoutPlan }

export interface ItemInput { dayIndex: number; exerciseId: number; sets?: number; amount?: number; restSeconds?: number; note?: string }
export interface ItemUpdate { sets?: number; amount?: number; restSeconds?: number; note?: string; dayIndex?: number; position?: number }
export interface EntryInput { date: string; exerciseId: number; sets?: number; amount?: number; weightKg?: number; minutes?: number; planItemId?: string }

/** Rows of a plan: the member's plans ("/training/plans") or a program in the admin ("/admin/training/programs"). */
export const workoutPlanApi = (base: string) => ({
  addItem: (id: string, i: ItemInput) => request<WorkoutPlan>(`${base}/${id}/items`, { method: "POST", body: json(i) }),
  updateItem: (id: string, itemId: string, u: ItemUpdate) => request<WorkoutPlan>(`${base}/${id}/items/${itemId}`, { method: "PUT", body: json(u) }),
  removeItem: (id: string, itemId: string) => request<WorkoutPlan>(`${base}/${id}/items/${itemId}`, { method: "DELETE" }),
  copyDay: (id: string, fromDay: number, toDays: number[]) => request<WorkoutPlan>(`${base}/${id}/copy-day`, { method: "POST", body: json({ fromDay, toDays }) }),
});
export type WorkoutPlanApi = ReturnType<typeof workoutPlanApi>;

export const trainingApi = {
  exercises: (f: { q?: string; muscle?: MuscleGroup; equipment?: Equipment; kind?: ExerciseKind } = {}) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
    return request<ExerciseInfo[]>(`/training/exercises?${p}`);
  },
  exercise: (id: number) => request<ExerciseInfo>(`/training/exercises/${id}`),

  day: (date: string) => request<TrainingDay>(`/training/day/${date}`),
  days: (from: string, to: string) => request<string[]>(`/training/days?from=${from}&to=${to}`),
  sessionDone: (date: string) => request<TrainingDay>(`/training/day/${date}/done`, { method: "POST" }),
  addEntry: (e: EntryInput) => request<WorkoutEntry>("/training/entries", { method: "POST", body: json(e) }),
  updateEntry: (id: string, u: { sets?: number; amount?: number; weightKg?: number; minutes?: number }) =>
    request<WorkoutEntry>(`/training/entries/${id}`, { method: "PUT", body: json(u) }),
  removeEntry: (id: string) => request<void>(`/training/entries/${id}`, { method: "DELETE" }),

  plans: () => request<WorkoutPlanSummary[]>("/training/plans"),
  plan: (id: string) => request<WorkoutPlan>(`/training/plans/${id}`),
  createPlan: (name?: string) => request<WorkoutPlan>("/training/plans", { method: "POST", body: json({ name }) }),
  updatePlan: (id: string, u: { name?: string; notes?: string }) => request<WorkoutPlan>(`/training/plans/${id}`, { method: "PUT", body: json(u) }),
  removePlan: (id: string) => request<void>(`/training/plans/${id}`, { method: "DELETE" }),
  follow: (id: string) => request<void>(`/training/plans/${id}/follow`, { method: "POST" }),
  unfollow: () => request<void>("/training/plans/follow", { method: "DELETE" }),
  rows: workoutPlanApi("/training/plans"),

  programs: () => request<ProgramCard[]>("/training/programs"),
  program: (id: string) => request<ProgramDetail>(`/training/programs/${id}`),
  startProgram: (id: string) => request<{ planId: string }>(`/training/programs/${id}/start`, { method: "POST" }),
};

export interface AdminExercise { exercise: ExerciseInfo; isActive: boolean; usedBy: number; editedAt: string | null }
export interface ExerciseEdit {
  name: string; kind: ExerciseKind; muscle: MuscleGroup; equipment: Equipment; level: TrainingLevel; measure: ExerciseMeasure;
  met: number; instructions: string | null; imageUrl: string | null; isActive: boolean;
}
export interface AdminProgram {
  id: string; name: string; goal: TrainingGoal; level: TrainingLevel; place: TrainingPlace; summary: string; description: string | null;
  weeks: number; authorName: string; isPublished: boolean; isFree: boolean; sortOrder: number; imageUrl: string | null; exercises: number; updatedAt: string;
}
export type ProgramMetaInput = Partial<Pick<AdminProgram, "name" | "summary" | "description" | "goal" | "level" | "place" | "weeks" | "authorName" | "isPublished" | "isFree" | "sortOrder" | "imageUrl">>;

export const trainingAdminApi = {
  exercises: (q?: string, inactive?: boolean) =>
    request<AdminExercise[]>(`/admin/training/exercises?${new URLSearchParams({ ...(q ? { q } : {}), ...(inactive ? { inactive: "true" } : {}) })}`),
  createExercise: (e: ExerciseEdit) => request<AdminExercise>("/admin/training/exercises", { method: "POST", body: json(e) }),
  updateExercise: (id: number, e: ExerciseEdit) => request<AdminExercise>(`/admin/training/exercises/${id}`, { method: "PUT", body: json(e) }),
  programs: () => request<AdminProgram[]>("/admin/training/programs"),
  createProgram: (name: string, goal: TrainingGoal, level: TrainingLevel, place: TrainingPlace) =>
    request<AdminProgram>("/admin/training/programs", { method: "POST", body: json({ name, goal, level, place }) }),
  program: (id: string) => request<{ meta: AdminProgram; plan: WorkoutPlan }>(`/admin/training/programs/${id}`),
  updateProgram: (id: string, m: ProgramMetaInput) => request<AdminProgram>(`/admin/training/programs/${id}`, { method: "PUT", body: json(m) }),
  removeProgram: (id: string) => request<void>(`/admin/training/programs/${id}`, { method: "DELETE" }),
  rows: workoutPlanApi("/admin/training/programs"),
};

// ---------- Labels (Quebec French) ----------

export const DAY_SHORT = ["L", "M", "M", "J", "V", "S", "D"];
export const DAY_LONG = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
/** 0 = Monday … 6 = Sunday, from a YYYY-MM-DD date (local). */
export const dayIndexOf = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return (new Date(y, m - 1, d).getDay() + 6) % 7; };

export const KIND_LABEL: Record<ExerciseKind, string> = { Strength: "Musculation", Cardio: "Cardio", Mobility: "Mobilité" };
export const MUSCLE_LABEL: Record<MuscleGroup, string> = {
  FullBody: "Corps complet", Legs: "Jambes", Glutes: "Fessiers", Chest: "Pectoraux", Back: "Dos", Shoulders: "Épaules",
  Arms: "Bras", Core: "Tronc", Cardio: "Cardio", Mobility: "Mobilité",
};
export const EQUIPMENT_LABEL: Record<Equipment, string> = {
  None: "Sans matériel", Dumbbells: "Haltères", Kettlebell: "Kettlebell", Barbell: "Barre", Machine: "Machine", Band: "Élastique",
  PullUpBar: "Barre de traction", CardioMachine: "Appareil cardio",
};
export const LEVEL_LABEL: Record<TrainingLevel, string> = { Beginner: "Débutant", Intermediate: "Intermédiaire", Advanced: "Avancé" };
export const MEASURE_LABEL: Record<ExerciseMeasure, string> = { Reps: "Répétitions", Seconds: "Secondes", Minutes: "Minutes" };
export const GOAL_LABEL: Record<TrainingGoal, string> = {
  Start: "Pour commencer", Strength: "Force", Muscle: "Muscle", Cardio: "Cardio", WeightLoss: "Perte de poids", Mobility: "Mobilité",
};
export const PLACE_LABEL: Record<TrainingPlace, string> = { Home: "À la maison", Gym: "Au gym", Outdoor: "Dehors" };

export const MUSCLES = Object.keys(MUSCLE_LABEL) as MuscleGroup[];
export const EQUIPMENTS = Object.keys(EQUIPMENT_LABEL) as Equipment[];
export const KINDS = Object.keys(KIND_LABEL) as ExerciseKind[];
export const LEVELS = Object.keys(LEVEL_LABEL) as TrainingLevel[];
export const MEASURES = Object.keys(MEASURE_LABEL) as ExerciseMeasure[];
export const GOALS = Object.keys(GOAL_LABEL) as TrainingGoal[];
export const PLACES = Object.keys(PLACE_LABEL) as TrainingPlace[];

/** "3 × 12", "3 × 30 s", "30 min". */
export function doseText(measure: ExerciseMeasure, sets: number | null, amount: number | null) {
  if (amount == null) return "";
  const unit = measure === "Seconds" ? " s" : measure === "Minutes" ? " min" : "";
  return !sets || (sets === 1 && measure === "Minutes") ? `${amount}${unit}` : `${sets} × ${amount}${unit}`;
}
