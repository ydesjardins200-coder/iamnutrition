import { describe, expect, it } from "vitest";
import { adjustments } from "./followUp";
import type { WatchRow } from "./training";

const row = (over: Partial<WatchRow> = {}): WatchRow => ({ kind: "Hard", planId: "p", exerciseId: 1, name: "Développé couché", measure: "Reps", itemIds: ["a"], days: [0], sets: 3, amount: 8, weightKg: 11.34, note: null, said: null, ...over });
const says = (w: WatchRow, unit: "Imperial" | "Metric" = "Imperial") => adjustments(w, unit).map((a) => `${a.title} (${a.sub})`);

describe("ajustements proposés au pro", () => {
  it("too hard: lighter by a step, or fewer reps at the same load", () => {
    expect(says(row())).toEqual(["Baisser à 20 lb (3 × 8, comme prévu)", "Garder 25 lb, 6 répétitions (Au lieu de 8)"]);
    expect(adjustments(row(), "Imperial")[0].change).toEqual({ weightKg: 9.1 });
    expect(says(row({ weightKg: 25 }), "Metric")[0]).toBe("Baisser à 22,5 kg (3 × 8, comme prévu)");
    // A tenth of a heavy load is more than a step; an odd load comes back to a round one.
    expect(says(row({ weightKg: 90.72 }))[0]).toBe("Baisser à 180 lb (3 × 8, comme prévu)");
    expect(says(row({ weightKg: 12.25 }))[0]).toBe("Baisser à 25 lb (3 × 8, comme prévu)");
  });
  it("too hard at the lightest load, or without any: fewer reps, then one set less", () => {
    expect(says(row({ weightKg: 2.27 }))).toEqual(["Garder 5 lb, 6 répétitions (Au lieu de 8)", "Une série de moins (2 × 8)"]);
    expect(says(row({ weightKg: null, measure: "Seconds", amount: 30 }))).toEqual(["25 secondes (Au lieu de 30)", "Une série de moins (2 × 30 s)"]);
    expect(says(row({ weightKg: null, sets: 1, amount: 1 }))).toEqual([]);
  });
  it("easy or stalled: a step more", () => {
    expect(says(row({ kind: "Easy" }))).toEqual(["Monter à 30 lb (3 × 8, comme prévu)", "Garder 25 lb, 10 répétitions (Au lieu de 8)"]);
    expect(says(row({ kind: "Stalled", weightKg: null }))).toEqual(["10 répétitions (Au lieu de 8)", "Une série de plus (4 × 8)"]);
    expect(says(row({ kind: "Easy", weightKg: 20 }), "Metric")[0]).toBe("Monter à 22,5 kg (3 × 8, comme prévu)");
  });
});
