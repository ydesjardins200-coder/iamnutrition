import { expect, test } from "vitest";
import { dailyCoach } from "./dailyCoach";

const day = { state: "free" as const, remaining: 0, started: false, guided: false, quiet: false, logged: true, kcal: 650, protein: 45 };
test("journal et cibles", () => {
  expect(dailyCoach(day)?.detail).toContain("650 kcal et 45 g");
  expect(dailyCoach({ ...day, logged: false })?.href).toBe("#repas-du-jour");
  expect(dailyCoach({ ...day, quiet: true })).toBeNull();
  expect(dailyCoach({ ...day, kcal: -1 })).toBeNull();
  expect(dailyCoach({ ...day, protein: null })).toBeNull();
  expect(dailyCoach({ ...day, protein: 19 })).toBeNull();
});
test("séance et accès", () => {
  const session = { ...day, state: "todo" as const, started: true, quiet: true, remaining: 1 };
  expect(dailyCoach(session)?.href).toBe("/app/entrainement");
  expect(dailyCoach(session)?.detail).toBe("Il te reste 1 exercice.");
  expect(dailyCoach({ ...session, guided: true })?.href).toBe("/app/entrainement/seance");
  expect(dailyCoach({ ...day, state: "rest", kcal: 0 })?.href).toBe("/app/progres");
});

test("attendre la séance, mais garder le conseil repas si elle est indisponible", () => {
  expect(dailyCoach({ ...day, state: "loading", logged: false })).toBeNull();
  expect(dailyCoach({ ...day, state: "unavailable", kcal: 1438 })?.detail).toMatch(/1[\u00a0\u202f ]438 kcal et 45 g/);
});
