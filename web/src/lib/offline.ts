import { addDays } from "./day";
import type { Dashboard, Food, JournalDay, JournalEntry, Me, MealDay, MealType, NutrientTotals, RecentFood } from "./api";

/**
 * Offline mode, first version: open Aujourd'hui and the Journal without network, log a meal from foods already seen,
 * send it when the network is back.
 *
 * Kept on this device (localStorage, this browser only), and erased at logout or when another account signs in:
 * the account summary (/api/me), the last day seen (journal and Aujourd'hui; never the weight), foods already seen (names and values),
 * the adds waiting to be sent, and the guided session under way (lib/session.ts, same prefix). Nothing else: weight, habits, plans and the rest stay on the server.
 * Disclosed in the privacy policy (Law 25).
 */
const P = "iam.off.";
const MEALS: MealType[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
const ZERO: NutrientTotals = { kcal: 0, proteinG: 0, carbG: 0, fatG: 0, fibreG: 0 };
const MAX_FOODS = 300;
const KEEP_DAYS = 3;

export interface PendingAdd { clientId: string; date: string; meal: MealType; food: Food; quantity: number; useFridge?: boolean; at: number }

function read<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(P + key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(P + key, JSON.stringify(value)); } catch { /* storage full or blocked: offline mode just has less to show */ }
}
const emit = (name: string, detail?: unknown) => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(name, { detail })); };

// ---------- network state (what the last request saw; navigator.onLine alone is not reliable) ----------
let down = false;
export function setNetworkDown(v: boolean) { if (down !== v) { down = v; emit("iam-offline"); } }
export const isDown = () => down || (typeof navigator !== "undefined" && navigator.onLine === false);
/** fetch() rejects with a TypeError when the network is not there. */
export const isNetworkError = (e: unknown) => e instanceof TypeError;

const add = (a: NutrientTotals, b: NutrientTotals): NutrientTotals =>
  ({ kcal: a.kcal + b.kcal, proteinG: a.proteinG + b.proteinG, carbG: a.carbG + b.carbG, fatG: a.fatG + b.fatG, fibreG: a.fibreG + b.fibreG });
const r1 = (x: number) => Math.round(x * 10) / 10;
function nutrientsOf(f: Food, quantity: number): NutrientTotals {
  const k = f.portion > 0 ? quantity / f.portion : 0;
  return { kcal: r1(f.kcal * k), proteinG: r1(f.proteinG * k), carbG: r1(f.carbG * k), fatG: r1(f.fatG * k), fibreG: r1((f.fibreG ?? 0) * k) };
}
export const PENDING = "pending-";
export const pendingEntry = (p: PendingAdd): JournalEntry =>
  ({ id: PENDING + p.clientId, meal: p.meal, food: p.food, quantity: p.quantity, nutrients: nutrientsOf(p.food, p.quantity), pending: true });

function withPending(meals: MealDay[], date: string): { meals: MealDay[]; extra: NutrientTotals } {
  const list = offline.queue().filter((p) => p.date === date);
  let extra = ZERO;
  const out = MEALS.map((meal) => {
    const base = meals.find((m) => m.meal === meal) ?? { meal, totals: ZERO, entries: [] };
    const more = list.filter((p) => p.meal === meal).map(pendingEntry);
    const sum = more.reduce((a, e) => add(a, e.nutrients), ZERO);
    extra = add(extra, sum);
    return { meal, totals: add(base.totals, sum), entries: [...base.entries, ...more] };
  });
  return { meals: out, extra };
}

export const offline = {
  /** A different account on this device: erase what the previous one left. */
  owner(id: string) { if (read<string | null>("uid", null) !== id) { offline.clear(); write("uid", id); } },
  clear() {
    try { for (const k of Object.keys(localStorage)) if (k.startsWith(P)) localStorage.removeItem(k); } catch { /* ignore */ }
    emit("iam-offline");
  },

  saveMe(me: Me) { write("me", me); },
  me: () => read<Me | null>("me", null),
  /** Someone just signed in: what opens the app at once (below) must not be the previous person's, whose session simply ran out. */
  forgetStart() { try { for (const k of ["me", "dash", "first"]) localStorage.removeItem(P + k); } catch { /* ignore */ } },
  /** Was the member in their first week, the last time it was asked? Their page then waits for the card rather than jump when it arrives. */
  saveFirstWeek(on: boolean) { write("first", on); },
  /** Aujourd'hui as last seen, to show while the server answers. Only a page of today or yesterday, and not during the first week. */
  start(date: string): Dashboard | null {
    const last = read<Dashboard | null>("dash", null);
    if (!last || read("first", true) || last.date > date || last.date < addDays(date, -1)) return null;
    return offline.dashboard(date);
  },

  // ---------- adds waiting for the network ----------
  queue: () => read<PendingAdd[]>("queue", []),
  enqueue(p: PendingAdd) { write("queue", [...offline.queue(), p]); emit("iam-offline"); },
  remove(clientId: string) { write("queue", offline.queue().filter((p) => p.clientId !== clientId)); emit("iam-offline"); },
  update(clientId: string, patch: { quantity?: number; meal?: MealType }): PendingAdd | null {
    const q = offline.queue();
    const p = q.find((x) => x.clientId === clientId);
    if (!p) return null;
    Object.assign(p, patch.quantity !== undefined ? { quantity: patch.quantity } : {}, patch.meal ? { meal: patch.meal } : {});
    write("queue", q);
    emit("iam-offline");
    return p;
  },

  // ---------- foods already seen (search, recents, favorites, the journal): what the offline search looks in ----------
  saveFoods(list: Food[]) {
    if (list.length === 0) return;
    const ids = new Set(list.map((f) => f.id));
    write("foods", [...list, ...read<Food[]>("foods", []).filter((f) => !ids.has(f.id))].slice(0, MAX_FOODS));
  },
  food: (id: number) => read<Food[]>("foods", []).find((f) => f.id === id) ?? null,
  searchFoods(q: string, group?: string): Food[] {
    const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const words = norm(q).split(/\s+/).filter(Boolean);
    return read<Food[]>("foods", []).filter((f) => (!group || f.group === group) && words.every((w) => norm(f.name).includes(w))).slice(0, 20);
  },
  saveRecents(l: RecentFood[]) { write("recents", l); offline.saveFoods(l.map((r) => r.food)); },
  recents: () => read<RecentFood[]>("recents", []),
  saveFavorites(l: Food[]) { write("favorites", l); offline.saveFoods(l); },
  favorites: () => read<Food[]>("favorites", []),

  // ---------- the last days seen ----------
  saveDay(d: JournalDay) {
    const days = { ...read<Record<string, JournalDay>>("days", {}), [d.date]: d };
    write("days", Object.fromEntries(Object.entries(days).sort(([a], [b]) => b.localeCompare(a)).slice(0, KEEP_DAYS)));
    offline.saveFoods(d.meals.flatMap((m) => m.entries.map((e) => e.food)));
  },
  /** The day as the server last gave it (or empty), plus the adds waiting to be sent. */
  day(date: string, fresh?: JournalDay): JournalDay {
    const base = fresh ?? read<Record<string, JournalDay>>("days", {})[date] ?? { date, totals: ZERO, meals: [] };
    const { meals, extra } = withPending(base.meals, date);
    return { date, totals: add(base.totals, extra), meals };
  },
  saveDashboard(d: Dashboard) { write("dash", { ...d, latestWeightKg: null, weightChange30dKg: null }); },
  /** Aujourd'hui: the last one seen for this date, or a new day built from the last one (same targets, nothing eaten yet). */
  dashboard(date: string, fresh?: Dashboard): Dashboard | null {
    const last = fresh ?? read<Dashboard | null>("dash", null);
    if (!last) return null;
    const base: Dashboard = last.date === date ? last : {
      ...last, date, consumed: ZERO, meals: [], streakFrozenYesterday: false,
      habits: { ...last.habits, date, waterCups: 0, done: 0, habits: last.habits.habits.map((h) => ({ ...h, done: false })) },
    };
    const { meals, extra } = withPending(base.meals, date);
    return { ...base, consumed: add(base.consumed, extra), meals };
  },
};
