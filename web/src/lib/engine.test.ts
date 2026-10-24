import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bmr, compute, exerciseCatalog, feetInchesToCm, lbToKg, projection, roundPortion, scaleDay, type TemplateSlot } from "./engine";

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

describe("backup engine: Dominic's rules (B2B/B2C document)", () => {
  const base = { age: 35, sex: "M" as const, weightKg: lbToKg(180), heightCm: feetInchesToCm(5, 10), activityLevel: "Sedentary" as const };
  it("loss -15 %, gain +10 % by default", () => {
    const m = compute(base).maintenanceKcal;
    expect(compute({ ...base, goal: "Lose" }).targetKcal).toBeCloseTo(m * 0.85, 6);
    expect(compute({ ...base, goal: "Gain" }).targetKcal).toBeCloseTo(m * 1.1, 6);
  });
  it("choice within the range, refused outside", () => {
    expect(compute({ ...base, goal: "Lose", goalAdjustmentPct: -0.1 }).goalAdjustmentPct).toBe(-0.1);
    expect(() => compute({ ...base, goal: "Lose", goalAdjustmentPct: -0.25 })).toThrow();
  });
  it("factor 1.9, alert under 1,500 kcal (M), minors refused", () => {
    expect(compute({ ...base, activityLevel: "ExtraActive" }).activityFactor).toBe(1.9);
    expect(compute({ ...base, activityFactorOverride: 1499 / bmr(base) }).lowKcalAlert).toBe(true);
    expect(compute({ ...base, activityFactorOverride: 1500 / bmr(base) }).lowKcalAlert).toBe(false);
    expect(() => compute({ ...base, age: 17 })).toThrow();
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

describe("backup engine: plan templates, parity with NutritionEngine.Templates.cs", () => {
  const tcases = JSON.parse(
    readFileSync(join(__dirname, "../../../api/tests/IamNutrition.Tests/Fixtures/template-scaling-cases.json"), "utf8"),
  ) as { name: string; targets: { protein: number; carb: number; fat: number }; slots: TemplateSlot[]; expected: number[] }[];
  tcases.forEach((c) => {
    it(c.name, () => {
      expect(scaleDay(c.slots, c.targets.protein, c.targets.carb, c.targets.fat)).toEqual(c.expected);
    });
  });

  it("rounds portions and projects a weekly range", () => {
    expect(roundPortion(122.5, "Gram")).toBe(125);
    expect(roundPortion(0.1, "Unit")).toBe(0.5);
    const p = projection(2200, 2200 * 0.85)!;
    expect(p.weeklyMinKg).toBeCloseTo((-330 * 7) / 7700, 9);
    expect(p.weeklyMaxKg).toBeCloseTo((-330 * 7) / 7700 / 2, 9);
    expect(projection(2200, 2200)).toBeNull();
  });
});
