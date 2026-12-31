import { keys, matches, movement, type Movement } from "./topics";
import type { Equipment, ExerciseInfo, ExerciseKind, TrainingGoal, TrainingLevel, TrainingPlace } from "./training";
import { EQUIPMENTS, GOAL_LABEL, LEVELS, PLACE_LABEL } from "./training";

export const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
export const TIMES = [10, 20, 30, 45, 60];
export const APPS = ["Santé d’Apple", "Apple Watch", "Garmin", "Fitbit", "Strava", "Samsung Health", "Health Connect"];
export const PLACES = Object.keys(PLACE_LABEL) as TrainingPlace[];
export const GOALS = Object.keys(GOAL_LABEL) as TrainingGoal[];

export type Sport = {
  places: TrainingPlace[];
  gear: Partial<Record<TrainingPlace, Equipment[]>>;
  level: TrainingLevel;
  goal: TrainingGoal;
  minutes: number;
  days: string[];
  interests: Movement[];
  apps: string[];
};

export const initialSport: Sport = {
  places: [], gear: {}, level: "Beginner", goal: "Start", minutes: 20, days: [], interests: [], apps: [],
};

export function readSport(raw: string | null): Sport | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    const valid = (list: unknown, options: readonly string[]) =>
      Array.isArray(list) && list.every(x => options.includes(x));
    // Earlier profiles used French labels as values.
    if (!Array.isArray(p?.interests)) return null;
    p.interests = keys(movement).filter(k => p.interests.includes(k) || p.interests.includes(movement[k]));
    if (!p || !LEVELS.includes(p.level) || !GOALS.includes(p.goal) || !TIMES.includes(p.minutes) ||
      !valid(p.places, PLACES) || !p.places.length || !valid(p.days, DAYS) ||
      !valid(p.apps, APPS) ||
      !p.places.every((place: TrainingPlace) => valid(p.gear?.[place], EQUIPMENTS))) return null;
    return p;
  } catch { return null; }
}

const kinds: Record<TrainingGoal, ExerciseKind | null> = {
  Strength: "Strength", Muscle: "Strength", Cardio: "Cardio", Mobility: "Mobility", WeightLoss: null, Start: null,
};

export function suggestions(profile: Sport, place: TrainingPlace, exercises: ExerciseInfo[]) {
  if (!profile.places.includes(place)) return [];
  const gear = profile.gear[place] ?? [];
  const score = (e: ExerciseInfo) =>
    (profile.interests.some(topic => matches(topic, e)) ? 8 : 0) +
    (e.kind === kinds[profile.goal] ? 4 : 0) +
    (e.equipment !== "None" ? 1 : 0);
  return exercises.filter(e => LEVELS.includes(e.level) && LEVELS.indexOf(e.level) <= LEVELS.indexOf(profile.level)
    && (e.equipment === "None" || gear.includes(e.equipment)))
    .sort((a,b) => score(b) - score(a) || a.id - b.id)
    .slice(0, profile.minutes <= 10 ? 1 : profile.minutes <= 20 ? 2 : 3);
}

export function nextDay(days: string[], now: Date) {
  const today = (now.getDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => DAYS[(today + i) % 7]).find(d => days.includes(d));
}
