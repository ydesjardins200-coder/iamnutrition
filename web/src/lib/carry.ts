import type { ActivityLevel, Exercise, Goal, Sex } from "./api";

/**
 * What a visitor already told us before having an account, kept for the tab (sessionStorage) so they are not asked
 * twice: the calculator's answers for the first profile, and the Premium function a member wanted when they met a
 * lock. Nothing here leaves the browser: the profile is only saved by the member, after the consent of its first step.
 */

// ---------- The calculator's answers → the first profile ----------

export const CALCULATOR_FORM = "iam_calc_form_v1";

/** Only the explicit goal CTA updates this tab's draft. Keep the pace if the goal hasn't changed. */
export function chooseCalculatorGoal(goal: Goal) {
  try {
    const raw = sessionStorage.getItem(CALCULATOR_FORM);
    let saved;
    try { saved = raw && JSON.parse(raw); } catch { /* replace a corrupt draft */ }
    const draft = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    if (draft.goal === goal) return;
    sessionStorage.setItem(CALCULATOR_FORM, JSON.stringify({ ...draft, goal, pace: null }));
  } catch { /* Storage may be disabled. The calculator still opens. */ }
}

const CALC = "iam_calc_profil_v1";
export interface CalcAnswers { sex: Sex; heightCm: number; weightKg: number; activityLevel: ActivityLevel; goal: Goal; imperial: boolean; exercises: Exercise[]; customPace?: boolean }

/** Called by the calculator once it has shown a result: these answers are complete and valid. */
export function keepCalculatorAnswers(a: CalcAnswers) {
  try { sessionStorage.setItem(CALC, JSON.stringify(a)); } catch { /* storage blocked: the profile simply starts empty */ }
}

export function calculatorAnswers(): CalcAnswers | null {
  try {
    const a = JSON.parse(sessionStorage.getItem(CALC) ?? "null") as Partial<CalcAnswers> | null;
    if (!a || (a.sex !== "F" && a.sex !== "M") || typeof a.activityLevel !== "string" || typeof a.goal !== "string") return null;
    if (typeof a.heightCm !== "number" || a.heightCm < 100 || a.heightCm > 250 || typeof a.weightKg !== "number" || a.weightKg < 25 || a.weightKg > 350) return null;
    const exercises = (Array.isArray(a.exercises) ? a.exercises : []).filter((e) => typeof e?.activityCode === "string" && typeof e.minutesPerDay === "number" && e.minutesPerDay > 0);
    return { sex: a.sex, heightCm: a.heightCm, weightKg: a.weightKg, activityLevel: a.activityLevel, goal: a.goal, imperial: a.imperial !== false, exercises, customPace: a.customPace === true };
  } catch { return null; }
}

export function forgetCalculatorAnswers() {
  try { sessionStorage.removeItem(CALC); } catch { /* ignore */ }
}

// ---------- The locked function a member wanted → back to it once Premium is paid ----------

/** The Premium functions that show a lock in the app: how the Abonnement page names each one. */
export const WANTED = {
  photo: "la photo du repas",
  etiquette: "la photo de l'étiquette",
  phrase: "l'ajout en une phrase",
  plans: "les plans de repas et la liste d'épicerie",
  "plan-type": "ce plan type, ajusté à tes cibles",
  programme: "ce programme d'entraînement",
  "plans-entrainement": "tes propres plans d'entraînement",
  seance: "la séance guidée",
  progression: "ta progression par exercice",
  "plan-pro": "le plan préparé par ton professionnel",
  vitamines: "les vitamines et minéraux de ton bilan",
} as const;
export type WantedKey = keyof typeof WANTED;
export interface Wanted { key: WantedKey; back: string }

const WANT = "iam_voulu_v1";
const inApp = (p: unknown): p is string => typeof p === "string" && p.startsWith("/app/") && !p.includes("//") && !p.includes("\\");

/** The address of the Abonnement page for a lock: which function was wanted, and where to return once it is paid. */
export const upgradeHref = (key: WantedKey, back: string) => `/app/abonnement?pour=${key}&retour=${encodeURIComponent(back)}`;

/** Read from the Abonnement page's address (pour, retour) and kept for after the payment. Unknown values are ignored. */
export function keepWanted(key: string | null, back: string | null): Wanted | null {
  if (!key || !(key in WANTED) || !inApp(back)) return null;
  const w: Wanted = { key: key as WantedKey, back };
  try { sessionStorage.setItem(WANT, JSON.stringify(w)); } catch { /* ignore */ }
  return w;
}

export function wanted(): Wanted | null {
  try {
    const w = JSON.parse(sessionStorage.getItem(WANT) ?? "null") as Partial<Wanted> | null;
    return w && typeof w.key === "string" && w.key in WANTED && inApp(w.back) ? { key: w.key as WantedKey, back: w.back } : null;
  } catch { return null; }
}

export function forgetWanted() {
  try { sessionStorage.removeItem(WANT); } catch { /* ignore */ }
}

// ---------- Where someone was heading when they asked for a new password ----------

const NEXT = "iam_suite_v1";
const HOUR = 60 * 60 * 1000;
/**
 * The reset link arrives by email and opens in another tab: the destination (a payment page, the checkout) waits in
 * localStorage for an hour. Only a path of our own site, checked again by the page that reads it.
 */
export function keepNext(path: string) {
  try { localStorage.setItem(NEXT, JSON.stringify({ path, at: Date.now() })); } catch { /* ignore */ }
}
/** Read once, then forgotten. */
export function takeNext(): string | null {
  try {
    const v = JSON.parse(localStorage.getItem(NEXT) ?? "null") as { path?: unknown; at?: unknown } | null;
    localStorage.removeItem(NEXT);
    return v && typeof v.path === "string" && typeof v.at === "number" && Date.now() - v.at < HOUR ? v.path : null;
  } catch { return null; }
}

// ---------- Is a member logged in on this browser? (a hint for the public site's menu, not a proof) ----------

const MEMBER = "iam_membre";
/** Set at login and whenever the app loads the member; cleared at logout and when the session has expired. */
export function markMember(on: boolean) {
  try { if (on) localStorage.setItem(MEMBER, "1"); else localStorage.removeItem(MEMBER); } catch { /* ignore */ }
}
export function looksLikeMember(): boolean {
  try { return localStorage.getItem(MEMBER) === "1"; } catch { return false; }
}
