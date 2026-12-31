import { cooking, diets, keys, matches, movement, readFood } from "./topics";
import { expect, test } from "vitest";
import { initialSport, nextDay, readSport, suggestions, type Sport } from "./sport";
import type { ExerciseInfo } from "./training";

const p: Sport = { ...initialSport, places: ["Home", "Gym"], gear: { Home: ["Dumbbells"], Gym: ["Machine"] }, goal: "Strength" };
const ex: ExerciseInfo = { id: 1, name: "Marche", kind: "Cardio", muscle: "Cardio", equipment: "None", level: "Beginner", measure: "Minutes", met: 3, instructions: null, imageUrl: null };
const rows: ExerciseInfo[] = [ex, { ...ex, id: 2, kind: "Strength", name: "Flexion", equipment: "Dumbbells" },
  { ...ex, id: 3, equipment: "Machine", name: "Presse", kind: "Strength" }, { ...ex, id: 4, level: "Advanced", kind: "Strength" }];
test("le matériel est propre à chaque lieu et le niveau est un plafond", () => {
  expect(suggestions(p, "Home", rows).map(x => x.id)).toEqual([2,1]);
  expect(suggestions(p, "Gym", rows).map(x => x.id)).toEqual([3,1]);
  expect(suggestions(p, "Outdoor", rows)).toEqual([]);
  expect(suggestions({ ...p, gear: { Home: [] } }, "Home", rows)).toEqual([ex]);
  expect(suggestions({ ...p, minutes: 10, interests: ["marche"] }, "Home", rows)).toEqual([ex]);
});
test("préférences locales valides et prochaine disponibilité", () => {
  expect(readSport(JSON.stringify(p))).toEqual(p);
  expect(readSport("{")).toBeNull();
  expect(readSport(JSON.stringify({ ...p, gear: {} }))).toBeNull();
  expect(nextDay(["Lun","Sam"], new Date(2026,11,27))).toBe("Lun");
  expect(nextDay([], new Date())).toBeUndefined();
});

test("styles et sports : les termes précis priment sur les catégories génériques", () => {
  expect(matches("cardio", ex)).toBe(true);
  expect(matches("musculation", rows[1])).toBe(true);
  expect(matches("hiit", ex)).toBe(false);
  expect(matches("hiit", { kind: "Cardio", name: "Intervalles à haute intensité" })).toBe(true);
  expect(matches("yoga", { kind: "Mobility", name: "Étirement" })).toBe(false);
  const yoga = { ...ex, id: 8, name: "Yoga doux", kind: "Mobility" as const };
  expect(suggestions({ ...p, interests: ["yoga"] }, "Home", [...rows, yoga])[0]).toBe(yoga);
  expect(readSport(JSON.stringify({ ...p, interests: ["Marche","Yoga","Soccer"] }))?.interests).toEqual(["yoga","marche","soccer"]);
});
test("thèmes publics stables et lecture des intérêts alimentaires", () => {
  expect(readFood('["vegan","vegan","inconnu","keto"]')).toEqual(["keto","vegan"]);
  expect(readFood("invalid")).toEqual([]);
  for (const slug of [...keys(movement), ...keys(diets), ...keys(cooking)]) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
});
