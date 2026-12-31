import { readFileSync } from "node:fs";
import { available, cooking, diets, keys, matches, movement } from "./topics";
import { expect, test } from "vitest";
import { initialSport, needs, nextDay, suggestions, type Sport } from "./sport";
import type { Equipment, ExerciseInfo, ExerciseKind, TrainingLevel } from "./training";

/** The exercises members really have, read from the file that fills the library. */
const SEED = readFileSync(new URL("../../../api/src/IamNutrition.Api/Data/TrainingSeeder.cs", import.meta.url), "utf8");
const KIND: Record<string, ExerciseKind> = { S: "Strength", C: "Cardio", M: "Mobility" };
const LEVEL: Record<string, TrainingLevel> = { B: "Beginner", I: "Intermediate", A: "Advanced" };
const library: ExerciseInfo[] = [...SEED.matchAll(/new\("([^"]+)", (\w), MuscleGroup\.(\w+), Equipment\.(\w+), (\w), (\w+),/g)].map((m, i) => ({
  id: i + 1, name: m[1], kind: KIND[m[2]], muscle: m[3] as ExerciseInfo["muscle"], equipment: m[4] as Equipment, level: LEVEL[m[5]],
  measure: "Reps", met: 3, instructions: null, imageUrl: null,
}));
const named = (name: string) => library.find(e => e.name === name)!;
const p: Sport = { ...initialSport, places: ["Home", "Gym", "Outdoor"], gear: { Home: [], Gym: ["Machine"], Outdoor: [] }, minutes: 30 };
const names = (s: Partial<Sport>, place: "Home" | "Gym" | "Outdoor") => suggestions({ ...p, ...s }, place, library).map(e => e.name);

test("la vraie bibliothèque est lue au complet", () => {
  expect(library.length).toBeGreaterThan(40);
  expect(library.every(e => e.kind && e.level)).toBe(true);
});

test("à la maison : jamais de piscine, de sentier, de vélo ni de ski, même pour qui les aime", () => {
  for (const goal of ["Cardio", "Start", "WeightLoss"] as const) for (const interests of [[], ["natation"], ["velo"], ["randonnee"], ["course", "marche"]] as Sport["interests"][]) {
    const found = names({ goal, interests, level: "Advanced" }, "Home");
    expect(found).toHaveLength(3);
    expect(found.join()).not.toMatch(/Natation|Randonnée|Vélo|Ski|Marche|Course|Jogging|Corde/);
  }
});

test("dehors : la marche pour tous, le vélo et la natation seulement pour qui les aime", () => {
  expect(names({ goal: "Cardio" }, "Outdoor").join()).toMatch(/Marche|Jogging|Randonnée/);
  expect(names({ goal: "Cardio", level: "Advanced" }, "Outdoor").join()).not.toMatch(/Vélo|Natation|Ski/);
  expect(names({ interests: ["velo"] }, "Outdoor")[0]).toBe("Vélo modéré");
  expect(names({ interests: ["natation"], level: "Intermediate" }, "Outdoor")[0]).toBe("Natation");
  expect(needs(named("Vélo modéré"))).toBe("Sur un vélo");
  expect(needs(named("Pompes"))).toBe("Sans matériel");
});

test("avec un appareil cardio : la marche et le vélo aussi à l'intérieur, jamais la randonnée", () => {
  const gear = { Home: ["CardioMachine" as const] };
  expect(names({ goal: "Cardio", gear }, "Home").join()).toMatch(/Marche|Jogging|Elliptique|Rameur/);
  expect(names({ interests: ["velo"], gear }, "Home")[0]).toBe("Vélo modéré");
  expect(names({ interests: ["randonnee"], gear }, "Home").join()).not.toContain("Randonnée");
});

test("le matériel est propre à chaque lieu, le niveau est un plafond, le temps limite le nombre", () => {
  const machines = names({ goal: "Strength" }, "Gym");
  expect(machines.every(n => named(n).equipment === "Machine")).toBe(true);
  expect(names({ goal: "Strength" }, "Home").every(n => named(n).equipment === "None")).toBe(true);
  expect(suggestions(p, "Home", library).every(e => e.level === "Beginner")).toBe(true);
  expect(names({ minutes: 10 }, "Home")).toHaveLength(1);
  expect(names({ minutes: 20 }, "Home")).toHaveLength(2);
  expect(names({ places: ["Gym"] }, "Home")).toEqual([]);
});

test("un intérêt n'est offert que si un exercice y répond", () => {
  const offered = available(library);
  expect(offered).toEqual(expect.arrayContaining(["cardio", "musculation", "yoga", "pilates", "mobilite", "etirements", "poids-du-corps", "marche", "course", "velo", "natation", "randonnee"]));
  for (const none of ["hiit", "circuit", "fonctionnel", "faible-impact", "soccer", "danse", "boxe"] as const) expect(offered).not.toContain(none);
  expect(available([...library, { ...named("Yoga"), name: "HIIT débutant" }])).toContain("hiit");
  expect(matches("yoga", named("Étirements"))).toBe(false);
  expect(matches("poids-du-corps", named("Pompes"))).toBe(true);
  expect(matches("poids-du-corps", named("Squat gobelet"))).toBe(false);
});

test("prochaine disponibilité, le jour même compris", () => {
  expect(nextDay([0, 5], new Date(2026, 11, 27))).toBe("Lun");
  expect(nextDay([6], new Date(2026, 11, 27))).toBe("Dim");
  expect(nextDay([], new Date())).toBeUndefined();
});

test("les clés sont stables et le serveur accepte exactement les mêmes", () => {
  const server = readFileSync(new URL("../../../api/src/IamNutrition.Api/Endpoints/PreferenceEndpoints.cs", import.meta.url), "utf8");
  const list = (name: string) => [...server.match(new RegExp(`string\\[\\] ${name} =\\s*\\[([^\\]]*)\\]`))![1].matchAll(/"([^"]+)"/g)].map(m => m[1]);
  expect(list("MovementTopics")).toEqual(keys(movement));
  expect(list("FoodTopics")).toEqual([...keys(diets), ...keys(cooking)]);
  for (const slug of [...keys(movement), ...keys(diets), ...keys(cooking)]) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
});
