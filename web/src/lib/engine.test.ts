import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compute, exerciseCatalog, feetInchesToCm, lbToKg } from "./engine";

// Same fixture as the C# tests (ExcelParityTests): 8 profiles recalculated in Dom's Excel.
const cases = JSON.parse(
  readFileSync(join(__dirname, "../../../api/tests/IamNutrition.Tests/Fixtures/excel-parity-cases.json"), "utf8"),
) as { input: Record<string, never>; expected: Record<string, number> }[];

describe("backup engine: parity with Dom's Excel", () => {
  cases.forEach((c, i) => {
    it(`case ${i}`, () => {
      const inp = c.input as unknown as {
        age: number; sex: "M" | "F"; weightLb: number; heightFeet: number; heightInches: number; activityFactor: number; exerciseMinutes: Record<string, number>;
      };
      const kg = lbToKg(inp.weightLb);
      const t = compute(
        { age: inp.age, sex: inp.sex, weightKg: kg, heightCm: feetInchesToCm(inp.heightFeet, inp.heightInches), activityLevel: "Sedentary", activityFactorOverride: inp.activityFactor },
        Object.entries(inp.exerciseMinutes).map(([activityCode, minutesPerDay]) => ({ activityCode, minutesPerDay })),
      );
      const e = c.expected;
      const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(0.01);
      close(t.exerciseKcal, e.exerciseKcal);
      close(t.maintenanceKcal, e.tdee);
      close(t.proteinG.min, e.proteinMinG); close(t.proteinG.max, e.proteinMaxG);
      close(t.fatG.min, e.fatMinG); close(t.fatG.max, e.fatMaxG);
      close(t.carbG.min, e.carbMinG); close(t.carbG.max, e.carbMaxG);
      close(t.waterL, e.waterL);
    });
  });
});

describe("backup engine: same values as the C# tests", () => {
  it("sedentary man, 35 years, 180 lb, 5'10\" = 2109 kcal (standard factors)", () => {
    const t = compute({ age: 35, sex: "M", weightKg: lbToKg(180), heightCm: feetInchesToCm(5, 10), activityLevel: "Sedentary" });
    expect(Math.round(t.bmrKcal)).toBe(1758);
    expect(Math.round(t.targetKcal)).toBe(2109);
  });
  it("weight training 1 h at 180 lb = 300.05 kcal", () => {
    const w = exerciseCatalog(180).find((x) => x.code === "weights")!;
    expect(w.kcalPerHour).toBeCloseTo(300.05, 2);
  });
});
