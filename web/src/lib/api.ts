// HTTP client for the API. Every call goes through /api (Next rewrite → Railway), cookie included.

export type Sex = "M" | "F";
export type ActivityLevel = "Sedentary" | "LightlyActive" | "Active" | "VeryActive" | "ExtraActive";
export type Goal = "Maintain" | "Lose" | "Gain";
export type FoodGroup = "Protein" | "Carb" | "Fat";
export type FoodUnit = "Gram" | "Milliliter" | "Unit";
export type Plan = "monthly" | "six_months" | "yearly";

export interface Range { min: number; max: number; mid: number }

export interface NutritionTargets {
  bmrKcal: number;
  activityFactor: number;
  exerciseKcal: number;
  maintenanceKcal: number;
  targetKcal: number;
  proteinG: Range;
  proteinRefG: number;
  fatG: Range;
  carbG: Range;
  waterL: number;
  waterCups: number;
  fibreG: number;
  sleepHours: Range;
  /** Applied goal adjustment (e.g. -0.15). */
  goalAdjustmentPct: number;
  /** Target under 1,200 kcal (F) / 1,500 kcal (M): show an alert. */
  lowKcalAlert: boolean;
}

export interface Exercise { activityCode: string; minutesPerDay: number }

export interface Profile {
  firstName: string;
  lastName?: string | null;
  birthDate: string; // YYYY-MM-DD
  sex: Sex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  exercises: Exercise[];
  unitSystem?: UnitSystem;
}

export type UnitSystem = "Imperial" | "Metric";
export type MealType = "Breakfast" | "Lunch" | "Dinner" | "Snack";

export interface Me { id: string; email: string; roles: string[]; premium: boolean; hasProfile: boolean }

export interface Food {
  id: number; name: string; group: FoodGroup; unit: FoodUnit; portion: number;
  kcal: number; proteinG: number; carbG: number; fatG: number; fibreG: number | null;
}

export interface NutrientTotals { kcal: number; proteinG: number; carbG: number; fatG: number; fibreG: number }

export interface JournalEntry { id: string; meal: MealType; food: Food; quantity: number; nutrients: NutrientTotals }
export interface MealDay { meal: MealType; totals: NutrientTotals; entries: JournalEntry[] }
export interface JournalDay { date: string; totals: NutrientTotals; meals: MealDay[] }
export interface RecentFood { food: Food; lastQuantity: number; lastMeal: MealType }
export interface HabitItem { code: string; label: string; done: boolean }
export interface Habits { date: string; waterCups: number; waterTargetCups: number; habits: HabitItem[]; done: number; total: number }
export interface WeightPoint { date: string; weightKg: number }
export interface WeightHistory { entries: WeightPoint[]; latest: number | null; changeKg: number | null; days: number }
export interface Dashboard {
  date: string; firstName: string; unitSystem: UnitSystem; targets: NutritionTargets | null;
  consumed: NutrientTotals; meals: MealDay[]; habits: Habits;
  latestWeightKg: number | null; weightChange30dKg: number | null; streak: number;
}

export type PlanKind = "Weekly" | "SingleDay";
export interface PlanSummary { id: string; name: string; kind: PlanKind; filledSlots: number; updatedAt: string }
export interface PlanSlot { slot: number; group: FoodGroup; food: Food | null; quantity: number | null; nutrients: NutrientTotals | null }
export interface PlanMeal { meal: MealType; slots: PlanSlot[]; snacks: PlanSlot[]; totals: NutrientTotals }
export interface PlanDay { dayIndex: number; meals: PlanMeal[]; totals: NutrientTotals }
export interface MealPlan { id: string; name: string; kind: PlanKind; notes: string | null; days: PlanDay[]; targets: NutritionTargets | null; updatedAt: string }
export interface GroceryGroup { group: FoodGroup; items: { food: Food; totalQuantity: number; times: number }[] }

export interface BillingStatus { premium: boolean; status: string; plan: Plan | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean }

export interface ActivityLevelInfo { code: ActivityLevel; label: string; factorMale: number; factorFemale: number }
export interface ExerciseInfo { code: string; label: string; met: number }

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) { super(message); }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (!res.ok) {
    let body: unknown;
    try { body = await res.json(); } catch { /* empty */ }
    throw new ApiError(res.status, messageFrom(body) ?? `Erreur ${res.status}`, body);
  }
  if (res.status === 204 || res.headers.get("content-length") === "0") return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Extracts a readable message (ProblemDetails, Identity validation errors). */
function messageFrom(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const b = body as { detail?: string; title?: string; errors?: Record<string, string[]> };
  if (b.errors) {
    const first = Object.values(b.errors).flat()[0];
    if (first) return translateIdentity(first);
  }
  return b.detail ?? b.title;
}

function translateIdentity(msg: string): string {
  if (/is already taken/i.test(msg)) return "Ce courriel est déjà utilisé.";
  if (/at least (\d+) characters/i.test(msg)) return `Le mot de passe doit contenir au moins ${msg.match(/(\d+)/)?.[1]} caractères.`;
  if (/must have at least one digit/i.test(msg)) return "Le mot de passe doit contenir au moins un chiffre.";
  if (/must have at least one lowercase/i.test(msg)) return "Le mot de passe doit contenir au moins une minuscule.";
  if (/is invalid/i.test(msg)) return "Courriel invalide.";
  return msg;
}

const json = (body: unknown) => JSON.stringify(body);

export const api = {
  register: (email: string, password: string) => request<void>("/auth/register", { method: "POST", body: json({ email, password }) }),
  login: (email: string, password: string) =>
    request<void>("/auth/login?useCookies=true", { method: "POST", body: json({ email, password }) }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  me: () => request<Me>("/me"),

  activityLevels: () => request<ActivityLevelInfo[]>("/meta/activity-levels"),
  exercises: () => request<ExerciseInfo[]>("/meta/exercises"),
  calc: (body: Record<string, unknown>) => request<NutritionTargets>("/calc", { method: "POST", body: json(body) }),

  getProfile: () => request<Profile>("/profile"),
  saveProfile: (p: Profile) => request<Profile>("/profile", { method: "PUT", body: json(p) }),
  targets: () => request<NutritionTargets>("/profile/targets"),

  searchFoods: (q: string, group?: FoodGroup) =>
    request<Food[]>(`/foods?q=${encodeURIComponent(q)}${group ? `&group=${group}` : ""}&take=20`),
  computeFoods: (items: { foodId: number; quantity: number }[]) =>
    request<NutrientTotals>("/foods/compute", { method: "POST", body: json(items) }),

  billingStatus: () => request<BillingStatus>("/billing/status"),
  checkout: (plan: Plan) => request<{ url: string }>("/billing/checkout", { method: "POST", body: json({ plan }) }),
  /** One-time purchase of supplements (logged in or guest). unitPriceCents: price shown, checked by the API. */
  shopCheckout: (items: { id: string; qty: number; unitPriceCents: number }[]) =>
    request<{ url: string }>("/shop/checkout", { method: "POST", body: json({ items }) }),
  portal: () => request<{ url: string }>("/billing/portal", { method: "POST" }),

  dashboard: (date: string) => request<Dashboard>(`/dashboard?date=${date}`),
  journal: (date: string) => request<JournalDay>(`/journal/${date}`),
  addEntry: (e: { date: string; meal: MealType; foodId: number; quantity: number }) =>
    request<JournalEntry>("/journal", { method: "POST", body: json(e) }),
  updateEntry: (id: string, e: { quantity?: number; meal?: MealType }) =>
    request<JournalEntry>(`/journal/entries/${id}`, { method: "PATCH", body: json(e) }),
  deleteEntry: (id: string) => request<void>(`/journal/entries/${id}`, { method: "DELETE" }),
  recentFoods: () => request<RecentFood[]>("/journal/recent-foods"),

  weight: (days: number) => request<WeightHistory>(`/weight?days=${days}`),
  putWeight: (date: string, weightKg: number) => request<WeightPoint>(`/weight/${date}`, { method: "PUT", body: json({ weightKg }) }),
  deleteWeight: (date: string) => request<void>(`/weight/${date}`, { method: "DELETE" }),

  habits: (date: string) => request<Habits>(`/habits/${date}`),
  putHabits: (date: string, waterCups: number, habits: string[]) =>
    request<Habits>(`/habits/${date}`, { method: "PUT", body: json({ waterCups, habits }) }),

  plans: () => request<PlanSummary[]>("/meal-plans"),
  createPlan: (kind: PlanKind, name?: string) => request<MealPlan>("/meal-plans", { method: "POST", body: json({ kind, name }) }),
  plan: (id: string) => request<MealPlan>(`/meal-plans/${id}`),
  updatePlan: (id: string, p: { name?: string; notes?: string }) => request<void>(`/meal-plans/${id}`, { method: "PUT", body: json(p) }),
  deletePlan: (id: string) => request<void>(`/meal-plans/${id}`, { method: "DELETE" }),
  setSlot: (id: string, s: { dayIndex: number; meal: MealType; isSnack: boolean; slot: number; foodId: number | null; quantity?: number }) =>
    request<MealPlan>(`/meal-plans/${id}/slots`, { method: "PUT", body: json(s) }),
  copyDay: (id: string, fromDay: number, toDays: number[]) => request<MealPlan>(`/meal-plans/${id}/copy-day`, { method: "POST", body: json({ fromDay, toDays }) }),
  grocery: (id: string) => request<GroceryGroup[]>(`/meal-plans/${id}/grocery`),
  planToJournal: (id: string, dayIndex: number, date: string) => request<{ added: number }>(`/meal-plans/${id}/to-journal`, { method: "POST", body: json({ dayIndex, date }) }),

  forgotPassword: (email: string) => request<void>("/account/forgot-password", { method: "POST", body: json({ email }) }),
  resetPassword: (email: string, code: string, newPassword: string) =>
    request<void>("/account/reset-password", { method: "POST", body: json({ email, code, newPassword }) }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>("/account/password", { method: "POST", body: json({ currentPassword, newPassword }) }),
  deleteAccount: (password: string) => request<void>("/account", { method: "DELETE", body: json({ password }) }),
};
