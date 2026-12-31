import type { ExerciseInfo } from "./training";

// Public topic slugs are stable. Display labels can change independently. The server accepts these keys only (PreferenceEndpoints.cs):
// a new one is added in both files, sport.test.ts compares them.
export const styles = {
  cardio: "Cardio", musculation: "Musculation", yoga: "Yoga", hiit: "HIIT",
  pilates: "Pilates", mobilite: "Mobilité", etirements: "Étirements",
  circuit: "Entraînement en circuit", fonctionnel: "Entraînement fonctionnel",
  "poids-du-corps": "Poids du corps", "faible-impact": "Faible impact",
} as const;
export const sports = {
  marche: "Marche", course: "Course", velo: "Vélo", natation: "Natation",
  soccer: "Soccer", randonnee: "Randonnée", danse: "Danse", boxe: "Boxe",
} as const;
export const movement = { ...styles, ...sports };
export const diets = {
  keto: "Keto", vegan: "Végane", vegetarien: "Végétarien", flexitarien: "Flexitarien",
  pescetarien: "Pescétarien", mediterraneen: "Méditerranéen", paleo: "Paléo",
} as const;
export const cooking = {
  "riche-en-proteines": "Riche en protéines", "riche-en-fibres": "Riche en fibres",
  "faible-en-glucides": "Faible en glucides", "sans-gluten": "Sans gluten",
  "sans-lactose": "Sans lactose", "repas-rapides": "Repas rapides",
  "petit-budget": "Petit budget", "preparation-des-repas": "Préparation des repas",
} as const;
export const food = { ...diets, ...cooking };
export type Movement = keyof typeof movement;
export type FoodTopic = keyof typeof food;
export const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as (keyof T & string)[];

/** Lower case, no accents. */
export const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const specific: Record<Exclude<Movement, "cardio" | "musculation" | "mobilite" | "poids-du-corps">, RegExp> = {
  yoga: /\byoga\b/, hiit: /\bhiit\b|intervalles? (a |de |a tres )?haute intensite/,
  pilates: /\bpilates\b/, etirements: /\betirements?\b|stretching/,
  circuit: /\bcircuit\b/, fonctionnel: /\bfonctionnel(le)?\b/,
  "faible-impact": /(?:faible|sans) impact/,
  marche: /\bmarche\b/, course: /\bcourse\b|jogging/, velo: /\bvelo\b|cyclisme/,
  natation: /natation|\bnage\b/, soccer: /soccer/, randonnee: /randonnee/,
  danse: /\bdanse\b/, boxe: /\bboxe\b/,
};

export function matches(topic: Movement, e: Pick<ExerciseInfo, "kind" | "name" | "equipment">) {
  if (topic === "cardio") return e.kind === "Cardio";
  if (topic === "musculation") return e.kind === "Strength";
  if (topic === "mobilite") return e.kind === "Mobility";
  if (topic === "poids-du-corps") return e.kind === "Strength" && e.equipment === "None";
  return specific[topic].test(plain(e.name));
}

/** The interests that change something: at least one exercise answers to them. The others show up the day one is added. */
export const available = (exercises: ExerciseInfo[]) => keys(movement).filter(topic => exercises.some(e => matches(topic, e)));
