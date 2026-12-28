/**
 * Which meal the Today page points to, by the hour. Display only: nothing here computes a nutrition target.
 * Before: the page always pointed to the first empty meal, so a member arriving at 19 h 30 was told to
 * "start with breakfast", and after logging supper the "next meal" was breakfast.
 */
export type MainMeal = "Breakfast" | "Lunch" | "Dinner";
export const MAIN_MEALS: MainMeal[] = ["Breakfast", "Lunch", "Dinner"];
const NAME: Record<MainMeal, string> = { Breakfast: "déjeuner", Lunch: "dîner", Dinner: "souper" };

/** The main meal of the hour: breakfast until 11 h, lunch until 15 h, supper after. */
export const mealOfHour = (hour: number): MainMeal => (hour < 11 ? "Breakfast" : hour < 15 ? "Lunch" : "Dinner");

export interface MealMoment {
  /** The empty meal to point to: the one of the hour, or the next one still ahead. Null when none is ahead. */
  next: MainMeal | null;
  /** Empty meals whose time has passed today. */
  missed: MainMeal[];
  /** Empty meals still ahead, the one of the hour included. */
  ahead: MainMeal[];
  none: boolean;
  all: boolean;
}

export function mealMoment(empty: Record<MainMeal, boolean>, hour: number): MealMoment {
  const now = MAIN_MEALS.indexOf(mealOfHour(hour));
  const ahead = MAIN_MEALS.filter((m, i) => i >= now && empty[m]);
  const missed = MAIN_MEALS.filter((m, i) => i < now && empty[m]);
  return { next: ahead[0] ?? null, missed, ahead, none: MAIN_MEALS.every((m) => empty[m]), all: MAIN_MEALS.every((m) => !empty[m]) };
}

/** The line under the greeting. sessionTodo: a planned training session is not finished. */
export function dayLine(empty: Record<MainMeal, boolean>, hour: number, sessionTodo: boolean): string {
  const m = mealMoment(empty, hour);
  if (m.all) return sessionTodo ? "Tes trois repas sont notés. Il reste ta séance." : "Tes trois repas sont notés. Belle journée!";
  if (m.none) return m.next === "Breakfast" ? "Commence par ton déjeuner, on s'occupe du reste." : `Note ton ${NAME[m.next ?? "Dinner"]}, on s'occupe du reste.`;
  if (m.next) return m.ahead.length === 1 && m.missed.length === 0 ? `Plus que le ${NAME[m.next]} pour boucler ta journée.` : `Prochain repas : le ${NAME[m.next]}.`;
  return `Pour un bilan juste, note aussi ton ${m.missed.map((x) => NAME[x]).join(" et ton ")}.`;
}

/**
 * A word of welcome for a member who comes back after an absence: the streak is gone (two days missed, or one
 * when the week's forgiven day was already used) and nothing is logged yet today. Null otherwise: a new member
 * who never logged anything is not "back", and a protected streak has its own message.
 */
export function welcomeBack(streak: number, daysSinceActive: number | null | undefined): string | null {
  if (streak > 0 || daysSinceActive == null || daysSinceActive < 2) return null;
  const when = daysSinceActive === 2 ? "avant-hier" : daysSinceActive > 31 ? "il y a plus d'un mois" : `il y a ${daysSinceActive} jours`;
  return `Ta dernière journée notée, c'était ${when}. On repart d'aujourd'hui : un repas noté ou un peu de mouvement, et ta série redémarre.`;
}
