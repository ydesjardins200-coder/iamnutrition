import type { Dashboard, JournalDay, MealDay, MealType, WeekRecap } from "./api";

export type Idea = { date: string; meal: MealDay };
export const fingerprint = (meal: MealDay) => JSON.stringify(
  meal.entries.map(e => [e.food.id, e.quantity]).sort((a, b) => a[0] - b[0] || a[1] - b[1])
);

// Work only with actual portions and the dashboard's targets. Never compute a new target.
export function ideas(days: JournalDay[], d: Pick<Dashboard, "targets" | "consumed" | "date">, next: MealType) {
  const t = d.targets;
  if (!t || t.lowKcalAlert) return [];
  const left = t.targetKcal - d.consumed.kcal;
  if (!(left > 0)) return [];
  const protein = Math.max(0, t.proteinRefG - d.consumed.proteinG);
  const carb = Math.max(0, t.carbG.mid - d.consumed.carbG);
  const fat = Math.max(0, t.fatG.mid - d.consumed.fatG);
  const gap = (v: number, goal: number, ref: number) => Math.abs(goal - v) / Math.max(1, ref);
  const ranked = days.flatMap(day => day.date >= d.date ? [] : day.meals.flatMap(meal => {
    const n = meal.totals;
    if (meal.meal === "Snack" || !meal.entries.length || meal.entries.some(e => e.pending || !(e.quantity > 0))
        || !(n.kcal > 0 && n.kcal <= left)) return [];
    const score = gap(n.kcal, left, t.targetKcal) + gap(n.proteinG, protein, t.proteinRefG)
      + gap(n.carbG, carb, t.carbG.mid) + gap(n.fatG, fat, t.fatG.mid);
    return Number.isFinite(score) ? [{ date: day.date, meal, score }] : [];
  }));
  ranked.sort((a,b) => Number(b.meal.meal === next) - Number(a.meal.meal === next)
    || a.score - b.score || b.date.localeCompare(a.date));
  const seen = new Set<string>();
  return ranked.filter(({ meal }) => {
    const key = fingerprint(meal);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 3);
}

export function change(now: WeekRecap, prev: WeekRecap) {
  if (now.daysSelected !== 7 || prev.daysSelected !== 7 || now.daysLogged < 3 || prev.daysLogged < 3
      || prev.to >= now.from || now.since || prev.since) return null;
  const delta = now.daysLogged - prev.daysLogged;
  return delta === 0 ? "Autant de jours avec un repas noté que les 7 jours précédents."
    : `${Math.abs(delta)} jour${Math.abs(delta) > 1 ? "s" : ""} de ${delta > 0 ? "plus" : "moins"} avec un repas noté que les 7 jours précédents.`;
}

/** Plan indices start on Monday. A weekly session may recur in exactly seven days. */
export function nextSession<T extends { dayIndex: number; items: unknown[] }>(days: T[], today: number) {
  for (let offset = 1; offset <= 7; offset++) {
    const day = days.find(d => d.dayIndex === (today + offset) % 7 && d.items.length > 0);
    if (day) return { day, offset };
  }
  return null;
}
