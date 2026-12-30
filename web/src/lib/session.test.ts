import { describe, expect, it } from "vitest";
import { clock, closeRow, current, progressOf, recordText as record, setDone, setsText as sets, start, suggested, undo, unsent, type LoggedSet, type SessionItem } from "./session";
import type { ExerciseInfo } from "./training";

const ex = (id: number, measure: ExerciseInfo["measure"] = "Reps") => ({ id, name: `E${id}`, measure, equipment: "Dumbbells", kind: "Strength" }) as ExerciseInfo;
const row = (id: string, sets: number, over: Partial<SessionItem["item"]> = {}, rest: Partial<SessionItem> = {}): SessionItem =>
  ({ item: { id, dayIndex: 0, position: 0, exercise: ex(1), sets, amount: 10, restSeconds: 90, note: null, minutes: 5, kcal: 20, ...over }, entryId: null, last: null, best: null, ...rest });
const ten = (weightKg: number | null = null): LoggedSet => ({ amount: 10, weightKg });
const T = 1_000_000;

describe("séance guidée", () => {
  it("rests between sets and between exercises, and ends without a rest", () => {
    const items = [row("a", 2), row("b", 1, { restSeconds: null })];
    let s = setDone(items, start("2026-12-29", T), ten(), T);
    expect(s.rest).toEqual({ until: T + 90_000, seconds: 90 });
    expect(current(items, s)?.item.id).toBe("a");
    s = setDone(items, s, ten(), T);
    expect([current(items, s)?.item.id, s.pending, s.rest?.seconds]).toEqual(["b", ["a"], 90]);
    s = setDone(items, s, ten(), T + 5);
    expect([current(items, s), s.pending, s.rest, s.endedAt]).toEqual([null, ["a", "b"], null, T + 5]);
  });

  it("starts at the first row not noted yet, and passing one sends nothing", () => {
    const items = [row("a", 3, {}, { entryId: "x" }), row("b", 3), row("c", 3)];
    let s = start("2026-12-29", T);
    expect(current(items, s)?.item.id).toBe("b");
    s = closeRow(items, s, T);
    expect([current(items, s)?.item.id, s.pending]).toEqual(["c", []]);
    // Stopped after one set of three: that set is kept.
    s = closeRow(items, setDone(items, s, ten(), T), T);
    expect([s.pending, s.sets.c.length, s.rest, s.endedAt]).toEqual([["c"], 1, null, T]);
  });

  it("takes back the last set, never one of a finished row", () => {
    const items = [row("a", 1), row("b", 2)];
    let s = setDone(items, start("2026-12-29", T), ten(), T);
    expect(undo(items, s)).toBe(s);
    s = undo(items, setDone(items, s, ten(), T));
    expect([s.sets.b, s.rest, s.sets.a.length]).toEqual([[], null, 1]);
  });

  it("a session left another day still sends the sets of the row it stopped at, not the rows passed", () => {
    const items = [row("a", 1), row("b", 3), row("c", 3)];
    let s = setDone(items, start("d", T), ten(), T);
    s = closeRow(items, s, T);
    s = setDone(items, s, ten(), T);
    expect(unsent(s)).toEqual(["a", "c"]);
  });

  it("no rest after a walk", () => {
    const items = [row("a", 1, { exercise: ex(2, "Minutes"), restSeconds: null }), row("b", 1)];
    expect(setDone(items, start("d", T), { amount: 20, weightKg: null }, T).rest).toBeNull();
  });

  it("proposes the plan's reps, and the load of the last set, then of last time", () => {
    const x = row("a", 3, {}, { last: { date: "2026-12-22", sets: [ten(18), ten(20)] } });
    expect(suggested(x, [])).toEqual(ten(18));
    expect(suggested(x, [ten(18)])).toEqual(ten(18));
    expect(suggested(x, [ten(null)]).weightKg).toBe(20);
    expect(suggested(row("b", 3), [])).toEqual(ten(null));
    // A load set by the pro comes before last time's, and gives way to what was just lifted.
    const asked = { ...x, item: { ...x.item, weightKg: 25 } };
    expect(suggested(asked, [])).toEqual(ten(25));
    expect(suggested(asked, [ten(22.5)])).toEqual(ten(22.5));
  });

  it("writes sets the way people say them", () => {
    const setsText = (...a: Parameters<typeof sets>) => sets(...a).replaceAll("\u00a0", " "), recordText = (...a: Parameters<typeof record>) => record(...a).replaceAll("\u00a0", " ");
    expect(setsText([ten(18.14), ten(18.14), ten(18.14)], "Reps", false)).toBe("3 × 10 à 40 lb");
    expect(setsText([ten(20), { amount: 8, weightKg: 20 }], "Reps", true)).toBe("10, 8 à 20 kg");
    expect(setsText([ten(20), ten(22.5)], "Reps", true)).toBe("10 à 20 kg, 10 à 22,5 kg");
    expect(setsText([{ amount: 30, weightKg: null }, { amount: 30, weightKg: null }], "Seconds", true)).toBe("2 × 30 s");
    expect(recordText({ kind: "Weight", amount: 10, weightKg: 20.41, previousAmount: 10, previousWeightKg: 18.14 }, "Reps", false)).toBe("45 lb. Avant : 40.");
    expect(recordText({ kind: "Reps", amount: 45, weightKg: null, previousAmount: 40, previousWeightKg: null }, "Seconds", false)).toBe("45 s. Avant : 40.");
    expect([clock(90), clock(5)]).toEqual(["1:30", "0:05"]);
  });

  it("progress: loads once there are some, the record at the best reps, and never a loss", () => {
    const day = (date: string, amount: number, weightKg: number | null = null) => ({ date, best: { amount, weightKg }, sets: [{ amount, weightKg }] });
    expect(progressOf([], true)).toBeNull();
    const p = progressOf([day("2026-12-01", 15), day("2026-12-03", 10, 20), day("2026-12-05", 8, 25), day("2026-12-08", 10, 25), day("2026-12-10", 10, 20)], true)!;
    expect([p.byLoad, p.points.length, p.record.date, p.gain]).toEqual([true, 4, "2026-12-08", 5]);
    const down = progressOf([day("2026-12-01", 40), day("2026-12-03", 30)], true)!;
    expect([down.byLoad, down.record.date, down.gain]).toEqual([false, "2026-12-01", 0]);
  });
});
