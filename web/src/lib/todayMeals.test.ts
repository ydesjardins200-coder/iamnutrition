import { describe, expect, it } from "vitest";
import { dayLine, mealMoment, mealOfHour, welcomeBack } from "./todayMeals";

const empty = (b: boolean, l: boolean, d: boolean) => ({ Breakfast: b, Lunch: l, Dinner: d });

describe("mealOfHour", () => {
  it("breakfast until 11 h, lunch until 15 h, supper after", () => {
    expect([0, 6, 10].map(mealOfHour)).toEqual(["Breakfast", "Breakfast", "Breakfast"]);
    expect([11, 14].map(mealOfHour)).toEqual(["Lunch", "Lunch"]);
    expect([15, 19, 23].map(mealOfHour)).toEqual(["Dinner", "Dinner", "Dinner"]);
  });
});

describe("mealMoment", () => {
  it("points to the meal of the hour, not to the first empty one", () => {
    expect(mealMoment(empty(true, true, true), 8).next).toBe("Breakfast");
    expect(mealMoment(empty(true, true, true), 12).next).toBe("Lunch");
    expect(mealMoment(empty(true, true, true), 19).next).toBe("Dinner");
  });
  it("skips to the next empty meal ahead when the one of the hour is logged", () => {
    expect(mealMoment(empty(false, false, true), 12).next).toBe("Dinner");
    expect(mealMoment(empty(true, false, true), 8).next).toBe("Breakfast");
  });
  it("has no next meal once nothing empty is ahead, and lists what was missed", () => {
    const m = mealMoment(empty(true, true, false), 19);
    expect(m.next).toBeNull();
    expect(m.missed).toEqual(["Breakfast", "Lunch"]);
  });
});

describe("dayLine", () => {
  it("in the morning says what it always said", () => {
    expect(dayLine(empty(true, true, true), 8, false)).toBe("Commence par ton déjeuner, on s'occupe du reste.");
    expect(dayLine(empty(false, true, true), 8, false)).toBe("Prochain repas : le dîner.");
    expect(dayLine(empty(false, false, true), 9, false)).toBe("Plus que le souper pour boucler ta journée.");
  });
  it("a first visit at noon or in the evening starts with the meal of the hour", () => {
    expect(dayLine(empty(true, true, true), 12, false)).toBe("Note ton dîner, on s'occupe du reste.");
    expect(dayLine(empty(true, true, true), 19, false)).toBe("Note ton souper, on s'occupe du reste.");
  });
  it("never calls a meal whose time has passed the next meal", () => {
    expect(dayLine(empty(true, true, false), 19, false)).toBe("Pour un bilan juste, note aussi ton déjeuner et ton dîner.");
    expect(dayLine(empty(true, false, false), 20, false)).toBe("Pour un bilan juste, note aussi ton déjeuner.");
    expect(dayLine(empty(true, false, true), 13, false)).toBe("Prochain repas : le souper.");
  });
  it("three meals logged: the day is done, or the session is left", () => {
    expect(dayLine(empty(false, false, false), 20, false)).toBe("Tes trois repas sont notés. Belle journée!");
    expect(dayLine(empty(false, false, false), 20, true)).toBe("Tes trois repas sont notés. Il reste ta séance.");
  });
});

describe("welcomeBack", () => {
  it("says nothing to a new member, to someone active, or while the streak holds", () => {
    expect(welcomeBack(0, null)).toBeNull();
    expect(welcomeBack(0, undefined)).toBeNull();
    expect(welcomeBack(0, 0)).toBeNull();
    expect(welcomeBack(3, 1)).toBeNull();
    expect(welcomeBack(2, 2)).toBeNull(); // yesterday forgiven: the "série protégée" message speaks
    expect(welcomeBack(0, 1)).toBeNull(); // active yesterday, nothing lost
  });
  it("welcomes back once the streak is lost, without blame", () => {
    expect(welcomeBack(0, 2)).toContain("c'était avant-hier");
    expect(welcomeBack(0, 5)).toContain("c'était il y a 5 jours");
    expect(welcomeBack(0, 90)).toContain("c'était il y a plus d'un mois");
    expect(welcomeBack(0, 5)).toContain("ta série redémarre");
  });
});
