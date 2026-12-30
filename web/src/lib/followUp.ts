import { kgToLb } from "./format";
import { doseText, loadKg, loadText, type AdjustInput, type WatchRow } from "./training";
import type { UnitSystem } from "./api";

// What a pro can do about an exercise that deserves a look (B-41). The app proposes; nothing changes before the pro says so.

export interface Adjustment { id: string; title: string; sub: string; change: Pick<AdjustInput, "sets" | "amount" | "weightKg"> }

const plural = (n: number, m: WatchRow["measure"]) => (m === "Reps" ? `${n} répétition${n > 1 ? "s" : ""}` : m === "Seconds" ? `${n} secondes` : `${n} minutes`);

/** Lighter or shorter when it was too hard, a step more when it was easy or stalls. Loads move by what a gym has: 5 lb, or 2,5 kg. */
export function adjustments(w: WatchRow, unit: UnitSystem): Adjustment[] {
  const step = unit === "Metric" ? 2.5 : 5;
  const now = w.measure === "Reps" && w.weightKg ? Math.round((unit === "Metric" ? w.weightKg : kgToLb(w.weightKg)) * 2) / 2 : 0;
  const dose = doseText(w.measure, w.sets, w.amount);
  const load = (id: string, verb: string, n: number): Adjustment => ({ id, title: `${verb} à ${loadText(loadKg(n, unit), unit)}`, sub: `${dose}, comme prévu`, change: { weightKg: loadKg(n, unit) } });
  // The load of the plan is written too: it may only have been the client's choice until now.
  const kept = now ? { weightKg: w.weightKg! } : {};
  const amount = (n: number): Adjustment => ({ id: "amount", title: now ? `Garder ${loadText(w.weightKg!, unit)}, ${plural(n, w.measure)}` : plural(n, w.measure), sub: `Au lieu de ${w.amount}`, change: { amount: n, ...kept } });
  const sets = (n: number): Adjustment => ({ id: "sets", title: n < w.sets ? "Une série de moins" : "Une série de plus", sub: doseText(w.measure, n, w.amount), change: { sets: n } });
  const list: Adjustment[] = [];

  if (w.kind === "Hard") {
    // About a tenth less, on a round number, and always at least one step.
    const lighter = Math.min(Math.round((now * 0.9) / step) * step, Math.ceil(now / step - 1) * step);
    if (lighter >= step) list.push(load("load", "Baisser", lighter));
    const fewer = w.measure === "Reps" ? Math.round(w.amount * 0.8) : Math.round((w.amount * 0.8) / 5) * 5;
    if (fewer >= 1 && fewer < w.amount) list.push(amount(fewer));
    if (w.sets > 1 && list.length < 2) list.push(sets(w.sets - 1));
  } else {
    if (now) list.push(load("load", "Monter", Math.floor(now / step + 1) * step));
    list.push(amount(w.measure === "Reps" ? w.amount + 2 : w.amount + 5));
    if (!now && w.sets < 5) list.push(sets(w.sets + 1));
  }
  return list;
}

export const WATCH_TITLE: Record<WatchRow["kind"], string> = { Hard: "trop dur, deux fois de suite", Easy: "facile, deux fois de suite", Stalled: "au même point depuis 4 séances" };
