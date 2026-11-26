import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bmr, compute, exerciseCatalog, feetInchesToCm, lbToKg, projection, roundPortion, scaleDay, equivalentQuantity, fillQuantity, type TemplateSlot } from "./engine";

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

describe("backup engine: swaps and protein fill, parity with NutritionEngine.Swap.cs", () => {
  const chicken = { portion: 100, kcal: 165, protein: 31, carb: 0, fat: 3.6 };
  const rice = { portion: 100, kcal: 130, protein: 2.7, carb: 28, fat: 0.3 };
  const tuna = { portion: 85, kcal: 99, protein: 22, carb: 0, fat: 0.7 };
  const quinoa = { portion: 100, kcal: 120, protein: 4.4, carb: 21, fat: 1.9 };
  const lettuce = { portion: 100, kcal: 15, protein: 1.4, carb: 2.9, fat: 0.2 };
  const egg = { portion: 1, kcal: 72, protein: 6.3, carb: 0.4, fat: 4.8 };
  it("keeps the key macro and rounds", () => {
    expect(equivalentQuantity("Protein", chicken, 100, tuna, "Gram")).toBe(120);
    expect(equivalentQuantity("Carb", rice, 150, quinoa, "Gram")).toBe(200);
    expect(equivalentQuantity("Protein", egg, 2, egg, "Unit")).toBe(2);
  });
  it("rejects far-off foods", () => {
    expect(equivalentQuantity("Carb", rice, 150, lettuce, "Gram")).toBeNull();
    expect(equivalentQuantity("Protein", chicken, 100, egg, "Unit")).toBeNull();
    expect(equivalentQuantity("Carb", chicken, 100, rice, "Gram")).toBeNull();
  });
  it("fills what is left within the calories", () => {
    expect(fillQuantity(20, 800, chicken, "Gram")).toBe(65);
    expect(fillQuantity(80, 800, chicken, "Gram")).toBe(115);
    expect(fillQuantity(30, 50, chicken, "Gram")).toBeNull();
    expect(fillQuantity(0.5, 800, chicken, "Gram")).toBeNull();
    expect(fillQuantity(35, 2000, egg, "Unit")).toBeNull();
    expect(fillQuantity(12, 800, egg, "Unit")).toBe(2);
  });
});
