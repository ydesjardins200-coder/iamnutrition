// Volet Entraînement: types, labels and API client (built like the nutrition side).
import { json, request, type UnitSystem } from "./api";
import { kgToLb, lbToKg } from "./format";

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
  /** The load to aim for, when a pro prescribed one. */
  weightKg?: number | null;
}
export interface WorkoutDay { dayIndex: number; items: WorkoutItem[]; minutes: number; kcal: number | null }
export interface WorkoutPlan { id: string; name: string; notes: string | null; followed: boolean; days: WorkoutDay[]; updatedAt: string }
export interface WorkoutPlanSummary { id: string; name: string; trainingDays: number; exercises: number; followed: boolean; updatedAt: string }
export interface WorkoutEntry {
  id: string; exercise: ExerciseInfo; sets: number | null; amount: number | null; weightKg: number | null;
  minutes: number; kcal: number; planItemId: string | null;
  feeling?: Feeling | null; feelingNote?: string | null;
}
/** How an exercise felt: asked for the plan of a pro the member shares their sessions with. */
export type Feeling = "Easy" | "Right" | "Hard";
export const FEELINGS: Feeling[] = ["Easy", "Right", "Hard"];
export const FEELING_LABEL: Record<Feeling, string> = { Easy: "Facile", Right: "Correct", Hard: "Trop dur" };
export const MAX_WORDS = 200;
export interface TrainingDay {
  date: string; planId: string | null; planName: string | null; planned: { item: WorkoutItem; entryId: string | null }[];
  entries: WorkoutEntry[]; minutes: number; kcal: number; weightKg: number;
  /** The pro who prepared the plan followed, when it is not the member's own. */
  proName?: string | null;
  /** The pro who will read how each exercise felt. Null: do not ask. */
  feelingFor?: string | null;
}
export interface ProgramCard {
  id: string; name: string; goal: TrainingGoal; level: TrainingLevel; place: TrainingPlace; summary: string; weeks: number;
  sessionsPerWeek: number; authorName: string; isFree: boolean; locked: boolean; imageUrl: string | null;
}
export interface ProgramDetail { card: ProgramCard; description: string | null; plan: WorkoutPlan }

export interface ItemInput { dayIndex: number; exerciseId: number; sets?: number; amount?: number; restSeconds?: number; note?: string }
export interface ItemUpdate { sets?: number; amount?: number; restSeconds?: number; note?: string; dayIndex?: number; position?: number; weightKg?: number }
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
  /** For an exercise of the plan already noted that day. Null takes it back. */
  feel: (date: string, planItemId: string, feeling: Feeling | null, note: string) => request<void>("/training/feeling", { method: "PUT", body: json({ date, planItemId, feeling, note }) }),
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

/** The training side of a pro (B-41): a plan in a client's file, and the sessions the client shares. */
export interface ProTrainingSummary { id: string; name: string; trainingDays: number; exercises: number; sentAt: string | null; updatedAt: string }
export interface ProTrainingPlan { sentAt: string | null; plan: WorkoutPlan }
export interface SetDone { amount: number; weightKg: number | null }
export interface ClientTraining {
  weeks: { start: string; done: number; planned: number | null }[];
  days: { date: string; exercises: { name: string; measure: ExerciseMeasure; sets: number | null; amount: number | null; weightKg: number | null; minutes: number; feeling: Feeling | null; feelingNote: string | null }[] }[];
  exercises: { id: number; name: string; measure: ExerciseMeasure; first: SetDone; latest: SetDone; days: number; lastOn: string; feeling: Feeling | null }[];
  watch: WatchRow[];
  /** Last week, when at least two training days were missed, or all of them. */
  missed: { start: string; done: number; planned: number } | null;
}
/** An exercise that deserves a look, and the rows of the plan a change would apply to. */
export interface WatchRow {
  kind: "Hard" | "Easy" | "Stalled"; planId: string; exerciseId: number; name: string; measure: ExerciseMeasure; itemIds: string[]; days: number[];
  sets: number; amount: number; weightKg: number | null; note: string | null; said: string | null;
}
/** Only the exercise: seen, nothing to change. */
export interface AdjustInput { exerciseId: number; itemIds?: string[]; sets?: number; amount?: number; weightKg?: number; replaceWithId?: number; note?: string }
export const proTrainingApi = (clientId: string) => {
  const base = `/pro/clients/${clientId}/training-plans`;
  return {
    list: () => request<ProTrainingSummary[]>(base),
    get: (id: string) => request<ProTrainingPlan>(`${base}/${id}`),
    create: (c: { name?: string; fromProgramId?: string; fromProPlanId?: string }) => request<ProTrainingPlan>(base, { method: "POST", body: json(c) }),
    update: (id: string, u: { name?: string; notes?: string }) => request<ProTrainingPlan>(`${base}/${id}`, { method: "PUT", body: json(u) }),
    remove: (id: string) => request<void>(`${base}/${id}`, { method: "DELETE" }),
    send: (id: string) => request<ProTrainingPlan>(`${base}/${id}/send`, { method: "POST" }),
    sessions: (date: string) => request<ClientTraining>(`/pro/clients/${clientId}/training?date=${date}`),
    adjust: (planId: string, a: AdjustInput) => request<void>(`${base}/${planId}/adjust`, { method: "POST", body: json(a) }),
    rows: workoutPlanApi(base),
  };
};

/** "Mes plans": written once by the pro, shared with the clients they want. */
export interface ProPlan {
  id: string; name: string; notes: string | null; mealPlanId: string | null; mealDays: number; workoutPlanId: string | null; trainingDays: number; exercises: number;
  sharedWith: { id: string; name: string }[]; updatedAt: string;
}
export interface ShareTarget { id: string; name: string; linked: boolean; nutrition: boolean; training: boolean; hasMeals: boolean; hasTraining: boolean }
export const proPlansApi = {
  list: () => request<ProPlan[]>("/pro/plans"),
  get: (id: string) => request<ProPlan>(`/pro/plans/${id}`),
  create: (p: { name: string; nutrition: boolean; training: boolean }) => request<ProPlan>("/pro/plans", { method: "POST", body: json(p) }),
  /** Keep a plan written in a client's file. */
  keep: (k: { clientId: string; mealPlanId?: string; workoutPlanId?: string }) => request<ProPlan>("/pro/plans/keep", { method: "POST", body: json(k) }),
  update: (id: string, u: { name?: string; notes?: string }) => request<ProPlan>(`/pro/plans/${id}`, { method: "PUT", body: json(u) }),
  addSide: (id: string, s: { nutrition: boolean; training: boolean }) => request<ProPlan>(`/pro/plans/${id}/sides`, { method: "POST", body: json(s) }),
  remove: (id: string) => request<void>(`/pro/plans/${id}`, { method: "DELETE" }),
  clients: (id: string) => request<ShareTarget[]>(`/pro/plans/${id}/clients`),
  share: (id: string, clientIds: string[]) => request<{ count: number; full: string[]; plan: ProPlan }>(`/pro/plans/${id}/share`, { method: "POST", body: json({ clientIds }) }),
  week: (id: string) => request<WorkoutPlan>(`/pro/plan-content/training/${id}`),
  rows: workoutPlanApi("/pro/plan-content/training"),
};

/** The client's side: a plan a linked pro sent. Seeing that it is there is free; opening and following it is Premium. */
export interface SharedTraining {
  id: string; name: string; proName: string; days: number[]; exercises: number; notes: string | null; followed: boolean; locked: boolean; updatedAt: string;
}
export const sharedTrainingApi = {
  list: () => request<SharedTraining[]>("/shared/training"),
  get: (id: string) => request<WorkoutPlan>(`/shared/training/${id}`),
  follow: (id: string) => request<void>(`/shared/training/${id}/follow`, { method: "POST" }),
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

/** "35 lb" or "16 kg". */
export const loadText = (kg: number, unit: UnitSystem) => (unit === "Metric" ? `${(Math.round(kg * 2) / 2).toLocaleString("fr-CA")} kg` : `${Math.round(kgToLb(kg))} lb`);
/** A load typed in pounds or kilos, in kilos to the nearest 100 g. */
export const loadKg = (n: number, unit: UnitSystem) => Math.round((unit === "Metric" ? n : lbToKg(n)) * 10) / 10;

/** "3 × 12", "3 × 30 s", "30 min". */
export function doseText(measure: ExerciseMeasure, sets: number | null, amount: number | null) {
  if (amount == null) return "";
  const unit = measure === "Seconds" ? " s" : measure === "Minutes" ? " min" : "";
  return !sets || (sets === 1 && measure === "Minutes") ? `${amount}${unit}` : `${sets} × ${amount}${unit}`;
}
