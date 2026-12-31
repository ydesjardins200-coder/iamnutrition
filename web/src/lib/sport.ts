import { matches, plain, type Movement } from "./topics";
import type { Equipment, ExerciseInfo, ExerciseKind, TrainingGoal, TrainingLevel, TrainingPlace } from "./training";
import { EQUIPMENT_LABEL, GOAL_LABEL, LEVELS, PLACE_LABEL } from "./training";

/** Monday first: the server keeps the index, 0 to 6. */
export const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
export const TIMES = [10, 20, 30, 45, 60];
export const PLACES = Object.keys(PLACE_LABEL) as TrainingPlace[];
export const GOALS = Object.keys(GOAL_LABEL) as TrainingGoal[];

export type Sport = {
  places: TrainingPlace[];
  gear: Partial<Record<TrainingPlace, Equipment[]>>;
  level: TrainingLevel;
  goal: TrainingGoal;
  minutes: number;
  days: number[];
  interests: Movement[];
};

export const initialSport: Sport = {
  places: [], gear: {}, level: "Beginner", goal: "Start", minutes: 20, days: [], interests: [],
};

const kinds: Record<TrainingGoal, ExerciseKind | null> = {
  Strength: "Strength", Muscle: "Strength", Cardio: "Cardio", Mobility: "Mobility", WeightLoss: null, Start: null,
};

/**
 * The library says "no equipment" of a swim, a hike or a bike ride. Until it says where an exercise is done, the name does: these ones
 * are offered only in these places (or where there is a cardio machine, for those that have one), and those that take a bike or a pool
 * only to someone who said they like that sport.
 */
const SETTINGS: { name: RegExp; places: TrainingPlace[]; liked?: Movement; machine?: true; needs?: string }[] = [
  { name: /natation|\bnage\b/, places: ["Gym", "Outdoor"], liked: "natation", needs: "Piscine ou lac" },
  { name: /\bvelo\b|cyclisme/, places: ["Outdoor"], liked: "velo", machine: true, needs: "Sur un vélo" },
  { name: /\bski\b|raquette|patin/, places: [] },
  { name: /corde a sauter/, places: [] },
  { name: /randonnee/, places: ["Outdoor"] },
  { name: /\bmarche\b|\bcourse\b|jogging/, places: ["Outdoor"], machine: true },
];
const settingOf = (e: ExerciseInfo) => e.equipment === "None" ? SETTINGS.find(s => s.name.test(plain(e.name))) : undefined;

function possible(e: ExerciseInfo, profile: Sport, place: TrainingPlace) {
  const setting = settingOf(e);
  const gear = profile.gear[place] ?? [];
  if (setting) return (setting.places.includes(place) || (!!setting.machine && gear.includes("CardioMachine"))) && (!setting.liked || profile.interests.includes(setting.liked));
  return e.equipment === "None" || gear.includes(e.equipment);
}

/** What the exercise takes, in words: never "sans matériel" for a bike ride. */
export const needs = (e: ExerciseInfo) => settingOf(e)?.needs ?? EQUIPMENT_LABEL[e.equipment];

export function suggestions(profile: Sport, place: TrainingPlace, exercises: ExerciseInfo[]) {
  if (!profile.places.includes(place)) return [];
  const score = (e: ExerciseInfo) =>
    (profile.interests.some(topic => matches(topic, e)) ? 8 : 0) +
    (e.kind === kinds[profile.goal] ? 4 : 0) +
    (e.equipment !== "None" ? 1 : 0);
  return exercises.filter(e => LEVELS.includes(e.level) && LEVELS.indexOf(e.level) <= LEVELS.indexOf(profile.level) && possible(e, profile, place))
    .sort((a,b) => score(b) - score(a) || a.id - b.id)
    .slice(0, profile.minutes <= 10 ? 1 : profile.minutes <= 20 ? 2 : 3);
}

/** Label of the next day the member is free, today included. */
export function nextDay(days: number[], now: Date): string | undefined {
  const today = (now.getDay() + 6) % 7;
  const next = Array.from({ length: 7 }, (_, i) => (today + i) % 7).find(d => days.includes(d));
  return next === undefined ? undefined : DAYS[next];
}
