import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GUIDES } from ".";
import { PROTEIN_FOODS, caloriesByAge, caloriesByLevel, macrosForFour, proteinByWeight } from "./numbers";

const csv = readFileSync(join(__dirname, "../../../../api/src/IamNutrition.Api/Data/Seed/aliments_dom.csv"), "utf8").split(/\r?\n/)
  .map((l) => [...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2] ?? "").replace(/""/g, '"')));

describe("guides", () => {
  it("protein values are those of the food list, for the portion shown", () => {
    for (const f of PROTEIN_FOODS) {
      const row = csv.find((r) => r[1] === f.food);
      expect(row, f.food).toBeDefined();
      expect(Number(row![5]) * (f.times ?? 1), f.food).toBe(f.g);
      expect(f.portion.startsWith(String(Number(row![3]) * (f.times ?? 1))), f.food).toBe(true);
    }
  });

  it("examples stay above the low-calorie alert and go the expected way", () => {
    const levels = caloriesByLevel(), ages = caloriesByAge();
    for (let i = 1; i < levels.length; i++) expect(levels[i].F).toBeGreaterThan(levels[i - 1].F);
    for (let i = 1; i < ages.length; i++) expect(ages[i].M).toBeLessThan(ages[i - 1].M);
    expect(macrosForFour().every((m) => !m.t.lowKcalAlert)).toBe(true);
    expect(proteinByWeight().every((p) => p.min > p.rda && p.max > p.min)).toBe(true);
  });

  it("descriptions fit in a search result", () => {
    for (const g of GUIDES) expect(g.description.length, g.slug).toBeLessThanOrEqual(160);
  });
});
