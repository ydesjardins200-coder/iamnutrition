import { markMember, type WantedKey } from "./carry";
import { PENDING, isNetworkError, offline, pendingEntry, setNetworkDown, type PendingAdd } from "./offline";
import type { ProductSheet } from "./server";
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

export interface Me {
  id: string; email: string; roles: string[]; premium: boolean; hasProfile: boolean; emailConfirmed: boolean; firstName?: string | null;
  /** What this member can use (Admin › Forfaits): Free features, or everything with Premium. */
  features?: Record<string, boolean>;
  /** Features whose provider is switched off on the server (no key yet): hidden, never shown as a lock. */
  off?: string[];
}
export type FeatureCode = "meal-photo" | "sentence" | "recipe-ideas" | "plan-templates" | "meal-plans" | "training-plans" | "training-programs" | "guided-session" | "exercise-progress" | "micronutrients" | "pro-plans";
/** Can this member use the feature? Falls back to Premium when the API did not say. */
export const can = (me: Pick<Me, "premium" | "features">, code: FeatureCode) => me.features?.[code] ?? me.premium;
/** Is the feature switched on at all? A feature that is off is hidden for everyone: a lock would sell something that does not work. */
export const offered = (me: Pick<Me, "off">, code: FeatureCode | "label") => !me.off?.includes(code);

export interface Food {
  id: number; name: string; group: FoodGroup; unit: FoodUnit; portion: number;
  kcal: number; proteinG: number; carbG: number; fatG: number; fibreG: number | null;
  /** The member's own food or recipe. */
  mine?: boolean; recipe?: boolean;
  /** Photo; null = icon tile. */
  imageUrl?: string | null;
  /** Serving printed on the package (scanned products), in `unit`; label like "1 gomme" (null = "1 portion"). */
  servingQuantity?: number | null; servingLabel?: string | null;
  /** For `portion`; null = unknown for this food. */
  sodiumMg?: number | null; satFatG?: number | null; sugarG?: number | null;
  /** Glycemic index (Pat's guide); null = unknown or not meaningful. */
  glycemicIndex?: number | null;
}

/** Quantity proposed when a food is picked: the package serving when known (1 gum, not 100 g), else the reference portion. */
export const defaultQuantity = (f: Food) => f.servingQuantity ?? f.portion;

export interface NutrientTotals { kcal: number; proteinG: number; carbG: number; fatG: number; fibreG: number }

/** What logging a food did to "Mon frigo": before/after in the item's unit (null = only marked used). */
export interface FridgeUse { id: string; name: string; before: number | null; after: number | null; unit: string | null }
export interface JournalEntry {
  id: string; meal: MealType; food: Food; quantity: number; nutrients: NutrientTotals; fridge?: FridgeUse | null;
  /** Added without network: kept on this device, sent when the network is back. */
  pending?: boolean;
}
export interface MealDay { meal: MealType; totals: NutrientTotals; entries: JournalEntry[] }
export interface JournalDay { date: string; totals: NutrientTotals; meals: MealDay[] }
export interface RecentFood { food: Food; lastQuantity: number; lastMeal: MealType }
export interface HabitItem { code: string; label: string; done: boolean }
export interface Habits { date: string; waterCups: number; waterTargetCups: number; habits: HabitItem[]; done: number; total: number; fastingEnabled?: boolean }
export interface WeightPoint { date: string; weightKg: number }
/** A badge: progress toward its goal (computed from what the member did). */
export interface Badge { code: string; name: string; description: string; progress: number; goal: number; earned: boolean }

/** "Ta semaine" (Monday to Sunday): counts and food names only, made to be shared. */
export interface WeekStory {
  from: string; to: string; firstName: string; daysLogged: number; daysOnTarget: number;
  proteinTotalG: number; proteinRecordG: number | null; proteinRecordDate: string | null; daysProteinOk: number; targetProteinG: number | null;
  topFood: { name: string; times: number } | null; streak: number; fridgeUsed: number; habitsDone: number; habitsPossible: number; mealsLogged: number;
}
export interface WeekRecap {
  from: string; to: string; daysLogged: number; avgKcal: number | null; avgProteinG: number | null; targetKcal: number | null; targetProteinG: number | null;
  daysOnTarget: number; daysProteinOk: number; avgWaterCups: number; waterTargetCups: number; habitsDone: number; habitsPossible: number;
  weightStartKg: number | null; weightEndKg: number | null; weightChangeKg: number | null; streak: number; tip: string;
  /** Days of the week the averages cover: 7, or fewer when the member picked days. */
  daysSelected: number;
  /** A first week: the member's first day, when it falls inside the week (the days before it are not counted). */
  since?: string | null;
  sodium?: WeekSodium | null;
  micros?: WeekMicros | null;
  /** Vitamins and minerals exist for this week but are not in the member's plan (Premium): micros is null. */
  microsLocked?: boolean;
  glycemic?: WeekGlycemic | null;
}
/** Carbs by GI band (shares of the carbs with a known GI); coverage = share of all carbs with a known GI. */
export interface WeekGlycemic {
  lowShare: number; mediumShare: number; highShare: number; coverage: number;
  topHigh: { name: string; glycemicIndex: number; carbG: number }[];
}
/** Vitamins and minerals: daily average vs Health Canada intake; low = 2 furthest below 75 %, with foods rich in it. */
export interface WeekMicros {
  items: { code: string; name: string; unit: string; avgPerDay: number; target: number; pct: number }[];
  coverage: number;
  low: { code: string; name: string; foods: { foodId: number; name: string; amount: number; portion: number; unit: FoodUnit }[] }[];
}
/** Daily averages vs Health Canada daily values; coverage = share of logged calories with a known sodium value. */
export interface WeekSodium {
  avgSodiumMg: number; avgSatFatG: number; sodiumDailyValueMg: number; satFatDailyValueG: number; coverage: number;
  topSodium: { name: string; sodiumMg: number }[];
}
export interface WeightHistory { entries: WeightPoint[]; latest: number | null; changeKg: number | null; days: number }
/** The first seven days: which day it is, the days noted so far, and the one thing to suggest (api: FirstWeek.Next). */
export interface FirstWeek { day: number; from: string; active: string[]; mealDays: number; step: "start" | "meal" | "again" | "plan" | "move" | "habits" | "eve" | "keep" | "done-today" | "recap" }
export interface Dashboard {
  date: string; firstName: string; unitSystem: UnitSystem; targets: NutritionTargets | null;
  consumed: NutrientTotals; meals: MealDay[]; habits: Habits;
  latestWeightKg: number | null; weightChange30dKg: number | null; streak: number;
  /** Weekly streak freeze: yesterday was missed and forgiven (log today to keep the streak); this week's freeze is spent. */
  streakFrozenYesterday?: boolean; streakFreezeUsed?: boolean;
  /** Days since the last day with a meal or an exercise: 0 today, null when nothing was ever logged. */
  daysSinceActive?: number | null;
}

export type PlanKind = "Weekly" | "SingleDay";
export interface PlanSummary { followed?: boolean; programEnd?: string | null; finished?: boolean; stopped?: boolean; id: string; name: string; kind: PlanKind; filledSlots: number; updatedAt: string }
export interface PlanSlot { slot: number; group: FoodGroup; food: Food | null; quantity: number | null; nutrients: NutrientTotals | null }
export interface PlanMeal { meal: MealType; slots: PlanSlot[]; snacks: PlanSlot[]; totals: NutrientTotals }
export interface PlanDay { dayIndex: number; meals: PlanMeal[]; totals: NutrientTotals }
export interface MealPlan { id: string; name: string; kind: PlanKind; notes: string | null; days: PlanDay[]; targets: NutritionTargets | null; updatedAt: string }
export interface GroceryGroup { group: FoodGroup; items: { food: Food; totalQuantity: number; times: number }[] }

export type TemplateGoal = "WeightLoss" | "Muscle" | "Cardio" | "Maintain" | "Energy";
export type ProgramDuration = "Day" | "Week" | "Month";
export interface AdminTemplate {
  id: string; name: string; kind: PlanKind; goal: TemplateGoal; summary: string; description: string | null; kcalAdjustmentPct: number;
  proteinPct: number; carbPct: number; fatPct: number; isPublished: boolean; sortOrder: number; filledSlots: number; updatedAt: string;
}
export type TemplateMetaInput = Partial<Pick<AdminTemplate, "name" | "summary" | "description" | "goal" | "kcalAdjustmentPct" | "proteinPct" | "carbPct" | "fatPct" | "isPublished" | "sortOrder">>;
export interface PersonalTargets {
  maintenanceKcal: number; targetKcal: number; proteinG: number; carbG: number; fatG: number; lowKcalAlert: boolean;
  weeklyMinKg: number | null; weeklyMaxKg: number | null;
}
export interface TemplateCard {
  id: string; name: string; goal: TemplateGoal; summary: string; kind: PlanKind; proteinPct: number; carbPct: number; fatPct: number; personal: PersonalTargets | null;
  /** Cover photo; null = colored card. */
  imageUrl?: string | null;
}
export interface TemplateDetail { card: TemplateCard; description: string | null; plan: MealPlan }
export type ProgramStatus = "NoData" | "OnTrack" | "Ahead" | "Behind" | "Drifting";
export interface PlanProgram {
  id: string; templateName: string; goal: TemplateGoal; duration: ProgramDuration; startDate: string; endDate: string;
  day: number; totalDays: number; finished: boolean; maintenanceKcal: number; targetKcal: number; startWeightKg: number;
  latestWeightKg: number | null; changeKg: number | null; expectedMinKg: number | null; expectedMaxKg: number | null;
  endMinKg: number | null; endMaxKg: number | null; status: ProgramStatus; mealPlanId: string | null; templateId: string | null; weights: WeightPoint[];
}

/** linked: the client linked their app account; lastLoggedOn: last day with food in their journal. */
export interface ClientSummary { id: string; firstName: string; lastName: string | null; age: number; goal: Goal; weightKg: number; updatedAt: string; lastReview: string | null; linked?: boolean; lastLoggedOn?: string | null; sharesJournal?: boolean; createdAt?: string | null; tooHard?: string | null }
export interface Client extends Profile { id: string; contactEmail: string | null; age: number; unitSystem: UnitSystem; targets: NutritionTargets | null; createdAt: string; updatedAt: string }
export type ClientInput = Omit<Profile, "unitSystem"> & { contactEmail?: string | null; unitSystem?: UnitSystem };
export interface ProNote { id: string; text: string; createdAt: string }
export type QuestionnaireKind = "Evaluation" | "Review";
export interface QuestionnaireTemplate { kind: QuestionnaireKind; title: string; questions: { id: string; label: string; type: "text" | "cups" | "percent" }[] }
export interface Questionnaire { id: string; kind: QuestionnaireKind; answers: Record<string, string>; createdAt: string; updatedAt: string }
export interface AccessRequest { id: string; name: string; email: string; practiceType: string; createdAt: string; grantedAt: string | null; hasAccount: boolean; emailConfirmed: boolean }

/** What a pro follows a client for: at least one. */
export interface CareScope { nutrition: boolean; training: boolean }
export interface LinkStatus extends CareScope { status: "none" | "pending" | "linked"; since: string | null; expiresAt: string | null; sharesJournal: boolean; sharesSessions: boolean }
export interface InvitationCreated { link: string; expiresAt: string; emailed: boolean }
export interface ClientAppData { date: string; unitSystem: UnitSystem; targets: NutritionTargets | null; consumed: NutrientTotals; meals: MealDay[]; habits: Habits; weights: WeightPoint[]; streak: number }
/** commission: what this pro could earn on if the member accepts. Null: nothing. */
export interface InvitationInfo extends CareScope { proName: string; fileName: string; expiresAt: string; commission?: { subscription: boolean; shop: boolean } | null }
export interface MyPro extends CareScope { linkId: string; proName: string; since: string; sharesJournal: boolean; sharesSessions: boolean }
export interface SharedPlanSummary { id: string; name: string; kind: PlanKind; proName: string; updatedAt: string; filledDays?: number; notes?: string | null; locked?: boolean; followed?: boolean }
export interface ClientSupplement { id: string; productId: string; productName: string; note: string | null; createdAt: string }
export interface SharedSupplement { productId: string; productName: string; note: string | null; proName: string; createdAt: string }

/** testMode: the API runs on a Stripe test key (no real money): the test-card shortcuts may be shown. */
export interface BillingStatus { premium: boolean; status: string; plan: Plan | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean; testMode?: boolean; needsPayment?: boolean }

export interface ActivityLevelInfo { code: ActivityLevel; label: string; factorMale: number; factorFemale: number }
export interface ExerciseInfo { code: string; label: string; met: number }

export type ShopItem = { id: string; qty: number; unitPriceCents: number };
/** A Stripe Checkout session: url for the page hosted by Stripe, clientSecret for the payment shown in our own page. */
export interface Checkout { url: string | null; clientSecret: string | null }
export interface QuickStatus {
  ready: boolean;
  card: { brand: string; last4: string } | null;
  shipping: { name: string; line1: string; line2: string | null; city: string; state: string | null; postalCode: string; country: string } | null;
  /** The API runs on a Stripe test key: the test card and address may be offered. */
  testMode?: boolean;
}
export interface ShopOrder { id: string; at: string; totalCents: number; lines: { name: string; qty: number }[]; number: string | null; receiptUrl: string | null; shippedAt?: string | null }
/** The order just paid, as the thank-you page shows it again (the email partly hidden). */
export interface ShopReceipt { lines: { name: string; qty: number }[]; subtotalCents: number; shippingCents: number; taxCents: number; totalCents: number; email: string | null; receiptUrl: string | null; confirmationByEmail: boolean }
export interface QuickPreview { subtotalCents: number; shippingCents: number; taxCents: number; totalCents: number }

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: unknown) { super(message); }
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
    });
  } catch (e) { setNetworkDown(true); throw e; } // no network (see lib/offline.ts)
  setNetworkDown(false);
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

export const json = (body: unknown) => JSON.stringify(body);

/** Signed out: the member pages the service worker opens at once (public/sw.js) are put away, so the next visit goes to the login page. */
function forgetPages() {
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) navigator.serviceWorker.controller?.postMessage({ type: "forget" });
}

/** Meal plan routes: "/meal-plans" (member) or "/pro/clients/{id}/meal-plans" (pro's client). */
export const planApi = (base: string) => ({
  list: () => request<PlanSummary[]>(base),
  create: (kind: PlanKind, name?: string) => request<MealPlan>(base, { method: "POST", body: json({ kind, name }) }),
  get: (id: string) => request<MealPlan>(`${base}/${id}`),
  update: (id: string, p: { name?: string; notes?: string }) => request<void>(`${base}/${id}`, { method: "PUT", body: json(p) }),
  remove: (id: string) => request<void>(`${base}/${id}`, { method: "DELETE" }),
  setSlot: (id: string, s: { dayIndex: number; meal: MealType; isSnack: boolean; slot: number; foodId: number | null; quantity?: number }) =>
    request<MealPlan>(`${base}/${id}/slots`, { method: "PUT", body: json(s) }),
  copyDay: (id: string, fromDay: number, toDays: number[]) => request<MealPlan>(`${base}/${id}/copy-day`, { method: "POST", body: json({ fromDay, toDays }) }),
  grocery: (id: string) => request<GroceryGroup[]>(`${base}/${id}/grocery`),
  toJournal: (id: string, dayIndex: number, date: string) => request<{ added: number }>(`${base}/${id}/to-journal`, { method: "POST", body: json({ dayIndex, date }) }),
});
export type PlanApi = ReturnType<typeof planApi>;

/** Pro portal. */
export const proApi = {
  clients: (q = "") => request<ClientSummary[]>(`/pro/clients${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  createClient: (c: ClientInput) => request<Client>("/pro/clients", { method: "POST", body: json(c) }),
  client: (id: string) => request<Client>(`/pro/clients/${id}`),
  updateClient: (id: string, c: ClientInput) => request<Client>(`/pro/clients/${id}`, { method: "PUT", body: json(c) }),
  deleteClient: (id: string) => request<void>(`/pro/clients/${id}`, { method: "DELETE" }),
  weights: (id: string) => request<WeightPoint[]>(`/pro/clients/${id}/weights`),
  putWeight: (id: string, date: string, weightKg: number) => request<WeightPoint>(`/pro/clients/${id}/weights/${date}`, { method: "PUT", body: json({ weightKg }) }),
  deleteWeight: (id: string, date: string) => request<void>(`/pro/clients/${id}/weights/${date}`, { method: "DELETE" }),
  notes: (id: string) => request<ProNote[]>(`/pro/clients/${id}/notes`),
  addNote: (id: string, text: string) => request<ProNote>(`/pro/clients/${id}/notes`, { method: "POST", body: json({ text }) }),
  deleteNote: (id: string, noteId: string) => request<void>(`/pro/clients/${id}/notes/${noteId}`, { method: "DELETE" }),
  templates: () => request<QuestionnaireTemplate[]>("/pro/questionnaires/templates"),
  questionnaires: (id: string) => request<Questionnaire[]>(`/pro/clients/${id}/questionnaires`),
  addQuestionnaire: (id: string, kind: QuestionnaireKind, answers: Record<string, string>) =>
    request<Questionnaire>(`/pro/clients/${id}/questionnaires`, { method: "POST", body: json({ kind, answers }) }),
  updateQuestionnaire: (id: string, qid: string, kind: QuestionnaireKind, answers: Record<string, string>) =>
    request<Questionnaire>(`/pro/clients/${id}/questionnaires/${qid}`, { method: "PUT", body: json({ kind, answers }) }),
  deleteQuestionnaire: (id: string, qid: string) => request<void>(`/pro/clients/${id}/questionnaires/${qid}`, { method: "DELETE" }),
  accessRequests: () => request<AccessRequest[]>("/admin/pro-access-requests"),
  grant: (requestId: string) => request<void>(`/admin/pro-access-requests/${requestId}/grant`, { method: "POST" }),
  plans: (clientId: string) => planApi(`/pro/clients/${clientId}/meal-plans`),
  invite: (id: string, scope: CareScope) => request<InvitationCreated>(`/pro/clients/${id}/invitation`, { method: "POST", body: json(scope) }),
  setScope: (id: string, scope: CareScope) => request<void>(`/pro/clients/${id}/link`, { method: "PUT", body: json(scope) }),
  link: (id: string) => request<LinkStatus>(`/pro/clients/${id}/link`),
  unlink: (id: string) => request<void>(`/pro/clients/${id}/link`, { method: "DELETE" }),
  appData: (id: string, date: string) => request<ClientAppData>(`/pro/clients/${id}/app?date=${date}`),
  supplements: (id: string) => request<ClientSupplement[]>(`/pro/clients/${id}/supplements`),
  addSupplement: (id: string, productId: string, note?: string) => request<ClientSupplement>(`/pro/clients/${id}/supplements`, { method: "POST", body: json({ productId, note }) }),
  deleteSupplement: (id: string, sid: string) => request<void>(`/pro/clients/${id}/supplements/${sid}`, { method: "DELETE" }),
};

/** Plan templates written by Dom (admin). Content routes = planApi("/admin/plan-templates"). */
export const templateAdminApi = {
  list: () => request<AdminTemplate[]>("/admin/plan-templates"),
  create: (name: string, kind: PlanKind, goal: TemplateGoal) => request<AdminTemplate>("/admin/plan-templates", { method: "POST", body: json({ name, kind, goal }) }),
  meta: (id: string) => request<AdminTemplate>(`/admin/plan-templates/${id}/meta`),
  updateMeta: (id: string, m: TemplateMetaInput) => request<AdminTemplate>(`/admin/plan-templates/${id}/meta`, { method: "PUT", body: json(m) }),
  remove: (id: string) => request<void>(`/admin/plan-templates/${id}`, { method: "DELETE" }),
  content: planApi("/admin/plan-templates"),
};

/** Plan templates for members (Premium) and the started program. */
export const templateApi = {
  list: () => request<TemplateCard[]>("/plan-templates"),
  get: (id: string) => request<TemplateDetail>(`/plan-templates/${id}`),
  grocery: (id: string) => request<GroceryGroup[]>(`/plan-templates/${id}/grocery`),
  start: (id: string, duration: ProgramDuration, startDate?: string) =>
    request<{ planId: string; programId: string }>(`/plan-templates/${id}/start`, { method: "POST", body: json({ duration, startDate }) }),
  current: () => request<PlanProgram | undefined>("/plan-programs/current"),
  /** "Partir d'un plan type": a scaled copy in "Mes plans", no program started. */
  copy: (id: string) => request<{ planId: string }>(`/plan-templates/${id}/copy`, { method: "POST" }),
  end: () => request<void>("/plan-programs/current/end", { method: "POST" }),
};

export interface PhotoStatus { enabled: boolean; consented: boolean; remainingToday: number; dailyLimit: number }
export interface PhotoItem { label: string; grams: number; confidence: number; candidates: Food[]; foodId: number | null; quantity: number | null }
export interface PhotoAnalysis { items: PhotoItem[]; remainingToday: number }

/** Meal photo (Premium). The photo is analysed then discarded; nothing is added before the member confirms. */
export const photoApi = {
  status: () => request<PhotoStatus>("/journal/photo/status"),
  consent: (consent: boolean) => request<void>("/journal/photo/consent", { method: "PUT", body: json({ consent }) }),
  analyze: async (photo: Blob) => {
    const form = new FormData();
    form.append("photo", photo, "repas.jpg");
    const res = await fetch("/api/journal/photo", { method: "POST", body: form, credentials: "same-origin" });
    if (!res.ok) {
      let body: unknown;
      try { body = await res.json(); } catch { /* empty */ }
      throw new ApiError(res.status, messageFrom(body) ?? `Erreur ${res.status}`, body);
    }
    return (await res.json()) as PhotoAnalysis;
  },
  /** Photo of a nutrition facts table: values for the printed serving (same consent and daily limit as meal photos). */
  label: async (photo: Blob) => {
    const form = new FormData();
    form.append("photo", photo, "etiquette.jpg");
    const res = await fetch("/api/journal/photo/label", { method: "POST", body: form, credentials: "same-origin" });
    if (!res.ok) {
      let body: unknown;
      try { body = await res.json(); } catch { /* empty */ }
      throw new ApiError(res.status, messageFrom(body) ?? `Erreur ${res.status}`, body);
    }
    return (await res.json()) as LabelReading;
  },
};
export interface LabelValues {
  name: string | null; servingLabel: string | null; portion: number; unit: FoodUnit; kcal: number; proteinG: number; carbG: number; fatG: number;
  fibreG: number | null; sugarG: number | null; satFatG: number | null; sodiumMg: number | null;
}
export interface LabelReading { values: LabelValues; remainingToday: number }

export interface TextStatus { enabled: boolean; remainingToday: number; dailyLimit: number }

/** "Ajout en une phrase" (Premium): the sentence is read by the AI, matched to our foods, reviewed before anything is added. */
export const textApi = {
  status: () => request<TextStatus>("/journal/text/status"),
  parse: (text: string) => request<PhotoAnalysis>("/journal/text", { method: "POST", body: json({ text }) }),
};

export interface FillItem { food: Food; quantity: number; nutrients: NutrientTotals; usual: boolean }
export interface FillSuggestion { proteinLeftG: number; kcalLeft: number; proteinTargetG: number; items: FillItem[] }
export interface PlannedItem { slot: number; isSnack: boolean; meal: MealType; slotGroup: FoodGroup; food: Food; quantity: number; nutrients: NutrientTotals; logged: boolean }
/** proName: the pro who prepared the plan followed, when it is not the member's own. */
export interface PlannedDay { planId: string | null; planName: string | null; dayIndex: number; items: PlannedItem[]; proName?: string | null }
export interface Equivalent { food: Food; quantity: number; nutrients: NutrientTotals; usual: boolean }
export interface Equivalents { group: FoodGroup; keyMacroG: number; original: NutrientTotals; items: Equivalent[] }

/** Journal helpers: what is left for the day, the followed plan as "prévu" rows, equivalents of a food. */
export const assistApi = {
  fill: (date: string) => request<FillSuggestion>(`/journal/fill?date=${date}`),
  planned: (date: string) => request<PlannedDay>(`/journal/planned?date=${date}`),
  follow: (planId: string, follow: boolean) => request<void>(`/meal-plans/${planId}/follow`, { method: "PUT", body: json({ follow }) }),
  equivalents: (foodId: number, quantity: number, group?: FoodGroup) =>
    request<Equivalents>(`/foods/${foodId}/equivalents?quantity=${quantity}${group ? `&group=${group}` : ""}`),
};

export type WeekDay = "Sunday" | "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday" | "Saturday";
export interface NotificationSettings {
  timeZone: string; mealsEnabled: boolean; breakfastAt: string; lunchAt: string; dinnerAt: string;
  weighInEnabled: boolean; weighInDay: WeekDay; weighInAt: string; waterEnabled: boolean; programEnabled: boolean; proEnabled: boolean; weeklyRecapEnabled: boolean;
  fridgeEnabled?: boolean;
  /** News from the team (Admin › Notifications). */
  newsEnabled?: boolean;
}
export interface NotificationConfig { enabled: boolean; publicKey: string | null; devices: number; settings: NotificationSettings | null }

/** Notifications (Web Push): this device's subscription, reminder preferences, test. */
export const notificationApi = {
  config: () => request<NotificationConfig>("/notifications"),
  save: (s: NotificationSettings) => request<NotificationSettings>("/notifications/settings", { method: "PUT", body: json(s) }),
  addDevice: (d: { endpoint: string; p256dh: string; auth: string }) => request<void>("/notifications/devices", { method: "POST", body: json(d) }),
  removeDevice: (endpoint: string) => request<void>("/notifications/devices", { method: "DELETE", body: json({ endpoint }) }),
  test: () => request<{ sent: number }>("/notifications/test", { method: "POST" }),
};

export interface FoodInput { name: string; unit: FoodUnit; portion: number; kcal: number; proteinG: number; carbG: number; fatG: number; fibreG?: number | null; group?: FoodGroup | null; sodiumMg?: number | null; satFatG?: number | null; sugarG?: number | null }
export interface RecipeInput { name: string; servings: number; ingredients: { foodId: number; quantity: number }[] }
export interface Recipe { food: Food; servings: number; ingredients: { food: Food; quantity: number; nutrients: NutrientTotals }[]; total: NutrientTotals }

/** The member's own foods and recipes (private). Editing creates a new version: past journal days keep their values. */
export type FridgeLocation = "Fridge" | "Freezer" | "Pantry";
export interface FridgeItem {
  id: string; name: string; foodId: number | null; quantity: number | null; unit: string | null; location: FridgeLocation;
  addedOn: string; expiresOn: string | null; lastUsedOn: string | null; out: boolean;
  /** Days until expiry (negative = expired); daysUnused = since last use or since added. */
  daysLeft: number | null; daysUnused: number; status: "expired" | "soon" | "unused" | "ok";
}
export interface Fridge { items: FridgeItem[]; toBuy: FridgeItem[]; expiringSoon: number; unused: number }
export interface FridgeInput { name?: string; foodId?: number | null; quantity?: number | null; unit?: string | null; location: FridgeLocation; expiresOn?: string | null; out?: boolean }
export interface IdeaIngredient { name: string; grams: number; fromFridge: boolean; basic: boolean; foodId: number | null; foodName: string | null; unit: FoodUnit | null; quantity: number | null }
/** A recipe idea: written by the AI, nutrition per serving computed from our foods (complete = every ingredient matched). */
export interface RecipeIdea {
  name: string; servings: number; minutes: number; ingredients: IdeaIngredient[]; steps: string[];
  perServing: { kcal: number; proteinG: number; carbG: number; fatG: number; complete: boolean };
}
/** "Mon frigo". `today` = the device's local day (expiry and "not used for" are counted from it). */
export const fridgeApi = {
  get: (today: string) => request<Fridge>(`/fridge?today=${today}`),
  add: (today: string, x: FridgeInput) => request<FridgeItem>(`/fridge?today=${today}`, { method: "POST", body: json(x) }),
  update: (today: string, id: string, x: FridgeInput) => request<FridgeItem>(`/fridge/${id}?today=${today}`, { method: "PUT", body: json(x) }),
  used: (today: string, id: string) => request<FridgeItem>(`/fridge/${id}/used`, { method: "POST", body: json({ today }) }),
  /** Says which food of the database a hand-typed item is: eating it can then be logged, and logging that food takes from the item. */
  link: (today: string, id: string, foodId: number) => request<FridgeItem>(`/fridge/${id}/link`, { method: "POST", body: json({ today, foodId }) }),
  out: (today: string, id: string) => request<FridgeItem>(`/fridge/${id}/out`, { method: "POST", body: json({ today }) }),
  restock: (today: string, id: string, expiresOn?: string | null) => request<FridgeItem>(`/fridge/${id}/restock`, { method: "POST", body: json({ today, expiresOn }) }),
  remove: (id: string) => request<void>(`/fridge/${id}`, { method: "DELETE" }),
  /** One barcode into the fridge: added, restocked (was in "À racheter") or more (quantity added). */
  scan: (today: string, code: string) => request<{ item: FridgeItem; status: "added" | "restocked" | "more" }>("/fridge/scan", { method: "POST", body: json({ today, code }) }),
  setQuantity: (today: string, id: string, quantity: number) => request<FridgeItem>(`/fridge/${id}/quantity`, { method: "POST", body: json({ today, quantity }) }),
  ideasStatus: () => request<{ enabled: boolean; remainingToday: number; dailyLimit: number; fridgeItems: number }>("/fridge/ideas/status"),
  ideas: (today: string) => request<{ ideas: RecipeIdea[]; remainingToday: number }>(`/fridge/ideas?today=${today}`, { method: "POST" }),
  bulk: (today: string, items: FridgeInput[]) => request<{ added: number }>("/fridge/bulk", { method: "POST", body: json({ today, items }) }),
};

/** Starred foods: first in search, listed in My foods. */
let flushing = false;
/**
 * Sends the adds made without network, oldest first. Stops at the first network failure (tries again later);
 * an add the API refuses (food removed since, date too old) is dropped. Tells the pages with "iam-synced".
 */
export async function flushQueue(): Promise<{ sent: number; dropped: number }> {
  const out = { sent: 0, dropped: 0 };
  if (flushing || typeof window === "undefined") return out;
  flushing = true;
  try {
    for (const p of offline.queue()) {
      try {
        await request<JournalEntry>("/journal", { method: "POST", body: json({ date: p.date, meal: p.meal, foodId: p.food.id, quantity: p.quantity, useFridge: p.useFridge, clientId: p.clientId }) });
        offline.remove(p.clientId);
        out.sent++;
      } catch (e) {
        if (isNetworkError(e) || (e instanceof ApiError && (e.status === 401 || e.status >= 500 || e.status === 429))) break;
        offline.remove(p.clientId);
        out.dropped++;
      }
    }
  } finally { flushing = false; }
  if (out.sent || out.dropped) window.dispatchEvent(new CustomEvent("iam-synced", { detail: out }));
  return out;
}

export const favoritesApi = {
  list: () => request<Food[]>("/foods/favorites")
    .then((l) => { offline.saveFavorites(l); return l; }, (e) => { if (isNetworkError(e)) return offline.favorites(); throw e; }),
  add: (id: number) => request<void>(`/foods/${id}/favorite`, { method: "PUT" }),
  remove: (id: number) => request<void>(`/foods/${id}/favorite`, { method: "DELETE" }),
};

export const myFoodsApi = {
  list: () => request<Food[]>("/my-foods"),
  create: (f: FoodInput) => request<Food>("/my-foods/foods", { method: "POST", body: json(f) }),
  update: (id: number, f: FoodInput) => request<Food>(`/my-foods/foods/${id}`, { method: "PUT", body: json(f) }),
  remove: (id: number) => request<void>(`/my-foods/${id}`, { method: "DELETE" }),
  recipe: (id: number) => request<Recipe>(`/my-foods/recipes/${id}`),
  createRecipe: (r: RecipeInput) => request<Recipe>("/my-foods/recipes", { method: "POST", body: json(r) }),
  updateRecipe: (id: number, r: RecipeInput) => request<Recipe>(`/my-foods/recipes/${id}`, { method: "PUT", body: json(r) }),
};

/** Client side of the pro link. */
export const linkApi = {
  invitation: (code: string) => request<InvitationInfo>(`/invitations/${encodeURIComponent(code)}`),
  accept: (code: string, share: { shareJournal: boolean; shareSessions: boolean }) => request<void>(`/invitations/${encodeURIComponent(code)}/accept`, { method: "POST", body: json(share) }),
  decline: (code: string) => request<void>(`/invitations/${encodeURIComponent(code)}/decline`, { method: "POST" }),
  pros: () => request<MyPro[]>("/account/pros"),
  share: (linkId: string, share: { journal: boolean; sessions: boolean }) => request<void>(`/account/pros/${linkId}`, { method: "PUT", body: json(share) }),
  revoke: (linkId: string) => request<void>(`/account/pros/${linkId}`, { method: "DELETE" }),
  sharedPlans: () => request<SharedPlanSummary[]>("/shared/plans"),
  sharedSupplements: () => request<SharedSupplement[]>("/shared/supplements"),
};

/** Read-only plan API for the pro's plans shown in the client's app. */
const readOnly = () => Promise.reject(new Error("Plan en lecture seule."));
export const sharedPlanApi: PlanApi = {
  list: () => Promise.resolve([]),
  create: readOnly, update: readOnly, remove: readOnly, setSlot: readOnly, copyDay: readOnly,
  get: (id) => request<MealPlan>(`/shared/plans/${id}`),
  grocery: (id) => request<GroceryGroup[]>(`/shared/plans/${id}/grocery`),
  toJournal: (id, dayIndex, date) => request<{ added: number }>(`/shared/plans/${id}/to-journal`, { method: "POST", body: json({ dayIndex, date }) }),
};

export const api = {
  register: (email: string, password: string) => request<void>("/auth/register", { method: "POST", body: json({ email, password }) }),
  login: (email: string, password: string) =>
    request<void>("/auth/login?useCookies=true", { method: "POST", body: json({ email, password }) }).then(() => { offline.forgetStart(); markMember(true); }),
  /** Google or Apple: the one-time code of the provider's window, exchanged by the API, which opens the session. */
  externalSignIn: (provider: "google" | "apple", code: string) => request<{ created: boolean }>("/auth/external", { method: "POST", body: json({ provider, code }) }).then((r) => { offline.forgetStart(); return r; }),
  logout: () => request<void>("/auth/logout", { method: "POST" }).finally(() => { offline.clear(); forgetPages(); markMember(false); }),
  /** Without network: the account as last seen on this device, so the app can open. */
  me: () => request<Me>("/me").then((m) => { offline.owner(m.id); offline.saveMe(m); markMember(true); return m; }, (e) => {
    if (e instanceof ApiError && e.status === 401) { offline.clear(); forgetPages(); markMember(false); }
    const kept = isNetworkError(e) ? offline.me() : null;
    if (kept) return kept;
    throw e;
  }),

  activityLevels: () => request<ActivityLevelInfo[]>("/meta/activity-levels"),
  exercises: () => request<ExerciseInfo[]>("/meta/exercises"),
  calc: (body: Record<string, unknown>) => request<NutritionTargets>("/calc", { method: "POST", body: json(body) }),

  resendConfirmation: () => request<void>("/account/confirmation", { method: "POST" }),
  getProfile: () => request<Profile>("/profile"),
  saveProfile: (p: Profile) => request<Profile>("/profile", { method: "PUT", body: json(p) }),
  targets: () => request<NutritionTargets>("/profile/targets"),

  food: (id: number) => request<Food>(`/foods/${id}`),
  /** Barcode (EAN/UPC): our database, then Open Food Facts. 404 not found, 422 incomplete values, 503 unavailable. */
  barcode: (code: string) => request<Food>(`/foods/barcode/${encodeURIComponent(code)}`),
  /** Usual foods for a meal, proposed to a member who has no recent food and no favourite yet. */
  starterFoods: (meal: MealType) => request<Food[]>(`/foods/starters?meal=${meal}`),
  /** Without network: looks in the foods already seen on this device. */
  searchFoods: (q: string, group?: FoodGroup) =>
    request<Food[]>(`/foods?q=${encodeURIComponent(q)}${group ? `&group=${group}` : ""}&take=20`)
      .then((l) => { offline.saveFoods(l); return l; }, (e) => { if (isNetworkError(e)) return offline.searchFoods(q, group); throw e; }),
  computeFoods: (items: { foodId: number; quantity: number }[]) =>
    request<NutrientTotals>("/foods/compute", { method: "POST", body: json(items) }),

  billingStatus: () => request<BillingStatus>("/billing/status"),
  /** elements: our own payment page, with Stripe's card fields in it (clientSecret) instead of a redirect (url). */
  checkout: (plan: Plan, elements = false) => request<Checkout>("/billing/checkout", { method: "POST", body: json({ plan, elements }) }),
  /** Public: the publishable key the API was given (never a secret), and whether Stripe runs in test mode. */
  billingConfig: () => request<{ publishableKey: string | null; testMode: boolean }>("/billing/config"),
  /** Test mode only (404 with a live Stripe key): Premium paid with Stripe's test card, without the hosted payment page. */
  testSubscribe: (plan: Plan) => request<BillingStatus>("/billing/test/subscribe", { method: "POST", body: json({ plan }) }),
  /** Test mode only: saves Stripe's test Visa (4242) and a test delivery address, so the one-click purchase is ready. */
  testCard: () => request<void>("/billing/test/card", { method: "POST" }),
  /** One-time purchase of supplements (logged in or guest). unitPriceCents: price shown, checked by the API. */
  shopCheckout: (items: ShopItem[], from?: "app", elements = false) =>
    request<Checkout>("/shop/checkout", { method: "POST", body: json({ items, from, elements }) }),
  /** Compte: reminder emails about a payment or an order left unfinished (on until the member says no). */
  /** Today's invitation to Premium, or undefined: most days there is none. */
  firstWeek: (today: string) => request<FirstWeek | undefined>(`/first-week?today=${today}`),
  hideFirstWeek: () => request<void>("/first-week/hide", { method: "POST" }),
  nextPrompt: (today: string) => request<PremiumPrompt | undefined>(`/prompts/next?today=${today}`),
  notePrompt: (key: string, what: "view" | "click" | "dismiss", today: string) => request<void>(`/prompts/${key}/${what}?today=${today}`, { method: "POST" }),
  promptPreference: () => request<PromptPreference>("/prompts/preference"),
  setPromptPreference: (on: boolean) => request<PromptPreference>("/prompts/preference", { method: "PUT", body: json({ on }) }),
  emailReminders: () => request<{ reminders: boolean }>("/account/email-reminders"),
  setEmailReminders: (reminders: boolean) => request<{ reminders: boolean }>("/account/email-reminders", { method: "PUT", body: json({ reminders }) }),
  /** Public: the link at the bottom of a reminder email (no login). Always answers the same way. */
  unsubscribeReminders: (token: string) => request<void>("/email/unsubscribe", { method: "POST", body: json({ token }) }),
  /** Public: can the calculator's results be emailed (an email provider is set up)? */
  calcEmailAvailable: () => request<{ available: boolean }>("/calc/email"),
  /** Public: one email with the results, computed again by the API from these answers. The address is not kept. */
  calcEmail: (email: string, answers: Record<string, unknown>, website: string) => request<void>("/calc/email", { method: "POST", body: json({ email, consent: true, answers, website }) }),
  /** Public: the order just paid, by the session Stripe put in the return address (404 when it is not one of ours). */
  productSheet: (id: string) => request<ProductSheet>(`/shop/products/${encodeURIComponent(id)}`),
  shopReceipt: (session: string) => request<ShopReceipt>(`/shop/receipt?session=${encodeURIComponent(session)}`),
  /** The member's paid shop orders, newest first (read from Stripe). */
  shopOrders: () => request<ShopOrder[]>("/shop/orders"),
  /** One-click purchase: the card and the address Stripe kept from a previous order (never stored by us). */
  shopQuick: () => request<QuickStatus>("/shop/quick"),
  /** What will be charged, taxes included. */
  shopQuickPreview: (items: ShopItem[]) => request<QuickPreview>("/shop/quick/preview", { method: "POST", body: json({ items }) }),
  /** requestKey: the same key sent twice charges once. */
  shopQuickBuy: (items: ShopItem[], expectedTotalCents: number, requestKey: string) =>
    request<{ number: string | null; totalCents: number; receiptUrl: string | null }>("/shop/quick/buy", { method: "POST", body: json({ items, expectedTotalCents, requestKey }) }),
  portal: () => request<{ url: string }>("/billing/portal", { method: "POST" }),

  /** Both include the adds waiting to be sent; without network, the day as last seen on this device. */
  dashboard: (date: string) => request<Dashboard>(`/dashboard?date=${date}`).then((d) => { offline.saveDashboard(d); return offline.dashboard(date, d)!; }, (e) => {
    const kept = isNetworkError(e) ? offline.dashboard(date) : null;
    if (kept) return kept;
    throw e;
  }),
  journal: (date: string) => request<JournalDay>(`/journal/${date}`).then((d) => { offline.saveDay(d); return offline.day(date, d); }, (e) => {
    if (isNetworkError(e)) return offline.day(date);
    throw e;
  }),
  /** Days with at least one entry (ISO dates), max 62 days. */
  journalDays: (from: string, to: string) => request<string[]>(`/journal/days?from=${from}&to=${to}`),
  /** Copies a meal (fromMeal) or the whole day to another day (and meal). */
  copyJournal: (c: { fromDate: string; fromMeal?: MealType; toDate: string; toMeal?: MealType; onlyIfEmpty?: boolean }) => request<{ added: number }>("/journal/copy", { method: "POST", body: json(c) }),
  /** days = only these days of the week count in the averages (omit for the 7 days). */
  weekRecap: (end?: string, days?: string[]) => request<WeekRecap>(`/recap/week?${new URLSearchParams({ ...(end ? { end } : {}), ...(days?.length ? { days: days.join(",") } : {}) })}`),
  weekStory: (end: string) => request<WeekStory>(`/recap/story?end=${end}`),
  badges: () => request<Badge[]>("/badges"),
  /** useFridge = false: only marks the fridge item used (no quantity taken off). */
  /** Without network (and for a food already seen on this device): kept in the queue, sent later by flushQueue. */
  addEntry: async (e: { date: string; meal: MealType; foodId: number; quantity: number; useFridge?: boolean }, clientId: string = crypto.randomUUID()): Promise<JournalEntry> => {
    try { return await request<JournalEntry>("/journal", { method: "POST", body: json({ ...e, clientId }) }); }
    catch (err) {
      const food = isNetworkError(err) ? offline.food(e.foodId) : null;
      if (!food) throw err;
      const p: PendingAdd = { clientId, date: e.date, meal: e.meal, food, quantity: e.quantity, useFridge: e.useFridge, at: Date.now() };
      offline.enqueue(p);
      return pendingEntry(p);
    }
  },
  updateEntry: async (id: string, e: { quantity?: number; meal?: MealType }): Promise<JournalEntry> => {
    if (id.startsWith(PENDING)) {
      const p = offline.update(id.slice(PENDING.length), e);
      if (!p) throw new ApiError(404, "Cet ajout a déjà été envoyé. Recharge la page.", null);
      return pendingEntry(p);
    }
    return request<JournalEntry>(`/journal/entries/${id}`, { method: "PATCH", body: json(e) });
  },
  deleteEntry: async (id: string): Promise<void> => {
    if (id.startsWith(PENDING)) { offline.remove(id.slice(PENDING.length)); return; }
    return request<void>(`/journal/entries/${id}`, { method: "DELETE" });
  },
  recentFoods: () => request<RecentFood[]>("/journal/recent-foods")
    .then((l) => { offline.saveRecents(l); return l; }, (e) => { if (isNetworkError(e)) return offline.recents(); throw e; }),

  weight: (days: number) => request<WeightHistory>(`/weight?days=${days}`),
  putWeight: (date: string, weightKg: number) => request<WeightPoint>(`/weight/${date}`, { method: "PUT", body: json({ weightKg }) }),
  deleteWeight: (date: string) => request<void>(`/weight/${date}`, { method: "DELETE" }),

  habits: (date: string) => request<Habits>(`/habits/${date}`),
  putHabits: (date: string, waterCups: number, habits: string[], before: { waterCups: number; habits: string[] }) =>
    request<Habits>(`/habits/${date}`, { method: "PUT", body: json({ waterCups, habits, before }) }),
  /** Opt-in habits (fasting); returns the day's habits with the new list. */
  habitSettings: (date: string, fasting: boolean) =>
    request<Habits>(`/habits/settings/${date}`, { method: "PUT", body: json({ fasting }) }),

  forgotPassword: (email: string) => request<void>("/account/forgot-password", { method: "POST", body: json({ email }) }),
  resetPassword: (email: string, code: string, newPassword: string) =>
    request<void>("/account/reset-password", { method: "POST", body: json({ email, code, newPassword }) }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<void>("/account/password", { method: "POST", body: json({ currentPassword, newPassword }) }),
  deleteAccount: async (password: string, memberId: string) => {
    await request<void>("/account", { method: "DELETE", body: json({ password }) });
    // A rejected deletion must not discard pending offline entries.
    const owner = offline.me()?.id;
    if (!owner || owner === memberId) {
      offline.clear();
      markMember(false);
    }
    try {
      const draft = JSON.parse(sessionStorage.getItem("iam_onboarding_v1") ?? "null");
      if (draft?.account === memberId) sessionStorage.removeItem("iam_onboarding_v1");
    } catch { /* absent or unreadable draft */ }
  },
};

// ---------- Administration (admin role; plan types also for the "content" role) ----------
export type StaffRole = "admin" | "content" | "pro";
/** One distinct error and how often it happened. Technical facts only, nobody's name. */
export interface ErrorReport {
  id: string; source: "web" | "api"; kind: string; message: string; location: string; frames: string[]; version: string | null; browser: string | null;
  count: number; firstAt: string; lastAt: string; reopened: boolean; resolvedAt: string | null;
}
/**
 * How far the accounts created in the last `days` days went (counts only; testers, team and pros left out).
 * Each count is out of signedUp, except matureBack, out of mature: the accounts of 14 days or more.
 */
export interface AdminFunnel { days: number; signedUp: number; profile: number; firstFood: number; secondDay: number; checkout: number; premium: number; mature: number; matureBack: number; shopCheckout?: number }
export interface JourneyStats { started: number; finished: number; purchases: number; collectedCents: number; refundedCents: number; failed: number }
/** Money and subscriptions over a period. Collected and refunded: before taxes. mrr: monthly value of the running subscriptions, not money received. */
export interface AdminCommerce {
  days: number; since: string | null; testMode: boolean; mrr: number; arr: number; revenuePerSubscriber: number | null; subscribers: number;
  premium: JourneyStats; shop: JourneyStats; plans: { plan: Plan; purchases: number }[];
  renewals: number; changes: number; cancellations: number; reactivations: number; expirations: number;
  /** Subscriptions ended in the period. rate: % of all those that ran at some point in it. asked: the member had asked to stop. */
  churn: { ended: number; asked: number; rate: number | null; plans: { plan: Plan; running: number; ended: number }[] };
}
/** An invitation to Premium: wanted and back go to upgradeHref (lib/carry.ts). */
export interface PremiumPrompt { key: string; text: string; wanted: WantedKey; back: string }
/** on: the member accepts them. enabled: the team turned them on. */
export interface PromptPreference { on: boolean; enabled: boolean }
/** Members, not views. asked: the lock of a feature they opened. premium: paid the day they followed it, or later. */
export interface AdminPrompts { enabled: boolean; gapDays: number; pauseDays: number; optedOut: number; results: { key: string; text: string; asked: boolean; shown: number; clicked: number; dismissed: number; premium: number }[] }
/** Who comes back after signing up: of the `eligible` accounts (old enough), `back` were active in the day or the week that starts on `day`. */
export interface RetentionMark { day: number; eligible: number; back: number }
export interface AdminRetention { from: string; to: string; by: "week" | "month"; size: number; marks: RetentionMark[]; cohorts: { start: string; size: number; marks: RetentionMark[] }[] }
export interface AdminDashboard {
  users: { total: number; last7: number; last30: number };
  profiles: number;
  premium: { active: number; trialing: number; pastDue: number; canceling: number; canceled30: number; mrr: number; monthly: number; sixMonths: number; yearly: number; other: number };
  active: { day: number; week: number; month: number };
  /** Tester accounts: not counted in users, profiles, active nor signups. */
  testers: number;
  ai: { photosToday: number; sentencesToday: number; recipesToday: number; photos30: number; sentences30: number; recipes30: number; cost30Usd: number };
  pros: number; pendingProRequests: number;
  /** Errors of the site or the API not marked as fixed (Admin › Erreurs). */
  openErrors?: number;
  signups: { date: string; count: number }[];
}
export interface TeamMember { email: string; roles: StaffRole[]; emailConfirmed: boolean; createdAt: string; isMe: boolean }
export interface AuditEntry { at: string; actorEmail: string; action: string; target: string; details: string | null }
export type MemberAccess = "free" | "premium" | "trial" | "offered" | "past_due" | "canceled";
export interface MemberRow { id: string; email: string; firstName: string | null; createdAt: string; emailConfirmed: boolean; roles: StaffRole[]; access: MemberAccess; lastActiveAt: string | null; isTester: boolean }
/** A tester account just made. The password is only in this answer (the server keeps its hash). */
export interface TesterCreated { email: string; password: string | null; status: "created" | "exists" | "invalid" }
export interface MemberPayment { id: string; at: string; amountCents: number; refundedCents: number; currency: string; status: string; description: string | null; receiptUrl: string | null }
export interface MemberInvoice { id: string; number: string | null; at: string; totalCents: number; currency: string; status: string; url: string | null; pdfUrl: string | null }
export interface MemberBilling { configured: boolean; hasCustomer: boolean; payments: MemberPayment[]; invoices: MemberInvoice[] }
export interface MemberDetail {
  member: MemberRow;
  subscription: { status: string; plan: string | null; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean; stripeCustomerId: string | null; stripeUrl: string | null } | null;
  offeredPremiumUntil: string | null; offeredPremiumNote: string | null;
  activity: { daysLogged30: number; entries30: number; weighIns: number; hasProfile: boolean; followsPlan: boolean; lastActiveAt: string | null };
  history: AuditEntry[];
}
export interface FeatureSettingDto { code: FeatureCode; label: string; description: string; premium: boolean; defaultPremium: boolean; dailyLimit: number | null; defaultLimit: number | null }
export const adminApi = {
  features: () => request<FeatureSettingDto[]>("/admin/features"),
  setFeature: (code: string, premium: boolean, dailyLimit: number | null) => request<void>(`/admin/features/${code}`, { method: "PUT", body: json({ premium, dailyLimit }) }),
  members: (q: string, access: string, page = 1) => request<{ items: MemberRow[]; total: number; page: number; pageSize: number }>(`/admin/members?q=${encodeURIComponent(q)}&access=${access}&page=${page}`),
  member: (id: string) => request<MemberDetail>(`/admin/members/${id}`),
  offer: (id: string, until: string, note: string) => request<void>(`/admin/members/${id}/offer`, { method: "PUT", body: json({ until, note }) }),
  revokeOffer: (id: string) => request<void>(`/admin/members/${id}/offer`, { method: "DELETE" }),
  passwordReset: (id: string) => request<void>(`/admin/members/${id}/password-reset`, { method: "POST" }),
  stripeSync: (id: string) => request<void>(`/admin/members/${id}/stripe-sync`, { method: "POST" }),
  /** Billing of one member (admin role): payments and invoices from Stripe, refund, cancel, resume. */
  billing: (id: string) => request<MemberBilling>(`/admin/members/${id}/billing`),
  refund: (id: string, r: { paymentId: string; amountCents: number | null; reason: string; cancelNow: boolean; requestId: string }) =>
    request<MemberPayment & { warning?: string | null }>(`/admin/members/${id}/billing/refund`, { method: "POST", body: json(r) }),
  cancelSubscription: (id: string, now: boolean, reason: string) => request<void>(`/admin/members/${id}/billing/cancel`, { method: "POST", body: json({ now, reason }) }),
  resumeSubscription: (id: string) => request<void>(`/admin/members/${id}/billing/resume`, { method: "POST", body: json({}) }),
  deleteMember: (id: string) => request<void>(`/admin/members/${id}`, { method: "DELETE" }),
  /** Tester accounts: by number (made-up addresses) or by email; Premium offered until a date. */
  createTesters: (r: { count?: number; emails?: string[]; until: string }) => request<TesterCreated[]>("/admin/testers", { method: "POST", body: json(r) }),
  markTester: (id: string, isTester: boolean) => request<void>(`/admin/members/${id}/tester`, { method: "PUT", body: json({ isTester }) }),
  deleteTesters: () => request<{ deleted: number; kept: number }>("/admin/testers", { method: "DELETE" }),
  dashboard: () => request<AdminDashboard>("/admin/dashboard"),
  errors: () => request<ErrorReport[]>("/admin/errors"),
  resolveError: (id: string, resolved: boolean) => request<void>(`/admin/errors/${id}/resolved`, { method: "PUT", body: json({ resolved }) }),
  commerce: (days: 7 | 30 | 90) => request<AdminCommerce>(`/admin/commerce?days=${days}`),
  funnel: (days: 7 | 30 | 90) => request<AdminFunnel>(`/admin/funnel?days=${days}`),
  prompts: () => request<AdminPrompts>("/admin/prompts"),
  setPrompts: (s: { enabled: boolean; gapDays: number; pauseDays: number }) => request<AdminPrompts>("/admin/prompts", { method: "PUT", body: json(s) }),
  retention: (from: string, to: string) => request<AdminRetention>(`/admin/retention?from=${from}&to=${to}`),
  team: () => request<TeamMember[]>("/admin/team"),
  setRoles: (email: string, roles: StaffRole[]) => request<{ roles: StaffRole[] }>(`/admin/team/${encodeURIComponent(email)}`, { method: "PUT", body: json({ roles }) }),
  audit: (take = 200) => request<AuditEntry[]>(`/admin/audit?take=${take}`),
};

// ---------- Admin › Contenu (admin + content roles) ----------
export interface ContentFood { id: number; name: string; group: FoodGroup; unit: FoodUnit; portion: number; kcal: number; proteinG: number; carbG: number; fatG: number; source: string; imageUrl: string | null; isActive: boolean; editedAt: string | null }
export interface ContentFoodFull { row: ContentFood; fibreG: number | null; sodiumMg: number | null; satFatG: number | null; sugarG: number | null; glycemicIndex: number | null; usedBy: number }
export interface ContentFoodEdit {
  name: string; group: FoodGroup; unit: FoodUnit; portion: number; kcal: number; proteinG: number; carbG: number; fatG: number;
  fibreG: number | null; sodiumMg: number | null; satFatG: number | null; sugarG: number | null; glycemicIndex: number | null; imageUrl: string | null; isActive: boolean;
}
export interface SearchMiss { term: string; count: number; lastAt: string }
export interface CoachTip { key: string; label: string; defaultText: string; text: string; custom: boolean }
/** Recipes published by I AM NUTRITION (shared, everyone sees them). */
export interface RecipeCard { food: Food; servings: number; prepMinutes: number | null; description: string | null; ingredients: number }
export interface RecipePage { recipe: Recipe; prepMinutes: number | null; description: string | null; instructions: string | null }
export interface RecipeEdit {
  name: string; servings: number; ingredients: { foodId: number; quantity: number }[];
  description: string | null; instructions: string | null; prepMinutes: number | null; imageUrl: string | null; isActive: boolean;
}
export interface AdminRecipeRow { card: RecipeCard; isActive: boolean; editedAt: string | null }

export const recipesApi = {
  list: () => request<RecipeCard[]>("/recipes"),
  get: (id: number) => request<RecipePage>(`/recipes/${id}`),
  copy: (id: number) => request<Recipe>(`/recipes/${id}/copy`, { method: "POST", body: json({}) }),
};

/** Admin › Boutique: supplements, prices, shipping (admin role). */
export interface AdminShopProduct { id: string; name: string; brand: string; format: string | null; priceCents: number | null; imageUrl: string | null; isActive: boolean; position: number; sheet: AdminSheet }
/** The product's own page: nothing shows on the site until `on` (which needs a description). */
export interface AdminSheet { description: string | null; ingredients: string | null; directions: string | null; warnings: string | null; npn: string | null; on: boolean }
export interface AdminShop { products: AdminShopProduct[]; shippingCents: number | null; freeShippingFromCents: number | null; stripeReady: boolean }
export type ShopProductEdit = Omit<AdminShopProduct, "id" | "position" | "sheet">;
/** Invented prices to try the payment (Stripe in test mode only): how many products carry one, and the delivery. */
export interface ShopTrialPrices { allowed: boolean; count: number; shipping: boolean }
/** What is missing before the shop sells for real. Never the value of a setting, only whether it is there. */
export interface ShopReadiness {
  shipping: boolean; trialShipping: boolean; trialPrices: number; stripeLive: boolean; webhook: boolean; taxes: boolean; buyerEmails: boolean; teamEmail: boolean;
  products: { id: string; name: string; missing: string[]; npn: boolean }[];
}
/** Admin › Commandes: one paid order with what is needed to ship it (admin role; read from Stripe). */
export interface AdminShopOrder {
  id: string; at: string; number: string | null; customerName: string | null; email: string | null;
  shipping: { name: string; line1: string; line2: string | null; city: string; state: string | null; postalCode: string; country: string } | null;
  lines: { name: string; qty: number }[]; subtotalCents: number; shippingCents: number; taxCents: number; totalCents: number;
  receiptUrl: string | null; shippedAt: string | null; noticeSent: boolean;
}
export const shopAdminApi = {
  orders: () => request<AdminShopOrder[]>("/admin/shop/orders"),
  shipped: (id: string, shipped: boolean) => request<AdminShopOrder>(`/admin/shop/orders/${encodeURIComponent(id)}/shipped`, { method: "PUT", body: json({ shipped }) }),
  get: () => request<AdminShop>("/admin/shop"),
  create: (p: ShopProductEdit) => request<AdminShopProduct>("/admin/shop/products", { method: "POST", body: json(p) }),
  save: (id: string, p: ShopProductEdit) => request<AdminShopProduct>(`/admin/shop/products/${encodeURIComponent(id)}`, { method: "PUT", body: json(p) }),
  saveSheet: (id: string, s: AdminSheet) => request<AdminShopProduct>(`/admin/shop/products/${encodeURIComponent(id)}/sheet`, { method: "PUT", body: json(s) }),
  order: (ids: string[]) => request<void>("/admin/shop/order", { method: "PUT", body: json({ ids }) }),
  readiness: () => request<ShopReadiness>("/admin/shop/readiness"),
  trialPrices: () => request<ShopTrialPrices>("/admin/shop/trial-prices"),
  setTrialPrices: (on: boolean) => request<ShopTrialPrices>("/admin/shop/trial-prices", { method: "PUT", body: json({ on }) }),
  settings: (s: { shippingCents: number | null; freeShippingFromCents: number | null }) => request<void>("/admin/shop/settings", { method: "PUT", body: json(s) }),
};

/** Testimonials of the home page. Public list: published ones only. */
export interface Testimonial { id: string; name: string; detail: string | null; text: string }
export interface AdminTestimonial extends Testimonial { consent: boolean; isPublished: boolean }
export type TestimonialEdit = Omit<AdminTestimonial, "id">;
export const testimonialsApi = {
  published: () => request<Testimonial[]>("/testimonials"),
  all: () => request<AdminTestimonial[]>("/admin/testimonials"),
  create: (t: TestimonialEdit) => request<AdminTestimonial>("/admin/testimonials", { method: "POST", body: json(t) }),
  save: (id: string, t: TestimonialEdit) => request<AdminTestimonial>(`/admin/testimonials/${id}`, { method: "PUT", body: json(t) }),
  remove: (id: string) => request<void>(`/admin/testimonials/${id}`, { method: "DELETE" }),
  order: (ids: string[]) => request<void>("/admin/testimonials/order", { method: "PUT", body: json({ ids }) }),
};

/** Admin › Notifications: a push notification to all members, Premium or free ones. */
export interface BroadcastState {
  configured: boolean; reach: { all: number; premium: number; free: number }; sentLast24h: number; maxPerDay: number;
  history: { at: string; actorEmail: string; title: string; details: string | null }[];
}
export interface BroadcastDraft { title: string; body: string; url: string; audience: "all" | "premium" | "free" }
export const broadcastApi = {
  state: () => request<BroadcastState>("/admin/broadcasts"),
  test: (d: BroadcastDraft) => request<{ members: number; devices: number }>("/admin/broadcasts/test", { method: "POST", body: json(d) }),
  send: (d: BroadcastDraft) => request<{ members: number; devices: number }>("/admin/broadcasts", { method: "POST", body: json(d) }),
};

export const contentApi = {
  recipes: () => request<AdminRecipeRow[]>("/admin/content/recipes"),
  recipe: (id: number) => request<{ page: RecipePage; isActive: boolean }>(`/admin/content/recipes/${id}`),
  createRecipe: (r: RecipeEdit) => request<{ id: number }>("/admin/content/recipes", { method: "POST", body: json(r) }),
  saveRecipe: (id: number, r: RecipeEdit) => request<{ id: number }>(`/admin/content/recipes/${id}`, { method: "PUT", body: json(r) }),
  foods: (q: string, source: string, inactive: boolean, page = 1) =>
    request<{ items: ContentFood[]; total: number; page: number; pageSize: number }>(`/admin/content/foods?q=${encodeURIComponent(q)}&source=${source}&inactive=${inactive}&page=${page}`),
  food: (id: number) => request<ContentFoodFull>(`/admin/content/foods/${id}`),
  save: (id: number, f: ContentFoodEdit) => request<ContentFood>(`/admin/content/foods/${id}`, { method: "PUT", body: json(f) }),
  create: (f: ContentFoodEdit) => request<ContentFood>("/admin/content/foods", { method: "POST", body: json(f) }),
  /** Refused (409, with the reason) when a journal, a recipe, a plan, a favourite or a fridge uses it. */
  deleteFood: (id: number) => request<void>(`/admin/content/foods/${id}`, { method: "DELETE" }),
  deleteRecipe: (id: number) => request<void>(`/admin/content/recipes/${id}`, { method: "DELETE" }),
  uploadImage: (b: Blob) => request<{ url: string }>("/admin/content/images", { method: "POST", body: b, headers: { "Content-Type": b.type } }),
  photos: (q: string) => request<{ url: string; foods: number }[]>(`/admin/content/photos?q=${encodeURIComponent(q)}`),
  misses: () => request<SearchMiss[]>("/admin/content/search-misses"),
  dismissMiss: (term: string) => request<void>(`/admin/content/search-misses/${encodeURIComponent(term)}`, { method: "DELETE" }),
  coach: () => request<CoachTip[]>("/admin/content/coach"),
  saveCoach: (key: string, text: string) => request<void>(`/admin/content/coach/${key}`, { method: "PUT", body: json({ text }) }),
};

