import { json, request, type ApiError } from "./api";
import { kgToLb, lbToKg } from "./format";
import { trainingApi, type ExerciseMeasure, type Feeling, type WorkoutEntry, type WorkoutItem } from "./training";

// Guided session (Premium): the state kept in the browser while training, and the calls that save each exercise.

export interface LoggedSet { amount: number; weightKg: number | null }
export interface SessionItem { item: WorkoutItem; entryId: string | null; last: { date: string; sets: LoggedSet[] } | null; best: LoggedSet | null }
export interface GuidedSession { date: string; planId: string | null; planName: string | null; items: SessionItem[]; feelingFor?: string | null }
export interface PersonalRecord { kind: "Weight" | "Reps"; amount: number; weightKg: number | null; previousAmount: number; previousWeightKg: number | null }

/** One day with an exercise: every set, and the best of them (heaviest, then longest). */
export interface ProgressDay { date: string; best: LoggedSet; sets: LoggedSet[] }

export const sessionApi = {
  get: (date: string) => request<GuidedSession>(`/training/session/${date}`),
  progress: (exerciseId: number) => request<ProgressDay[]>(`/training/exercises/${exerciseId}/progress`),
  done: (date: string, planItemId: string, sets: LoggedSet[]) =>
    request<{ entry: WorkoutEntry; record: PersonalRecord | null }>("/training/session/entries", { method: "POST", body: json({ date, planItemId, sets }) }),
};

export interface SessionState {
  date: string; startedAt: number;
  /** Plan row → sets done. */
  sets: Record<string, LoggedSet[]>;
  /** Rows finished (with what was done) or passed. */
  closed: string[];
  /** Rows finished whose sets are not on the server yet: no network in the gym is common. */
  pending: string[];
  /** Resting until this time (ms). The clock is read, not counted: a locked phone changes nothing. */
  rest: { until: number; seconds: number } | null;
  records: Record<string, PersonalRecord>;
  endedAt: number | null;
  /** How it felt, by plan row, and the rows whose answer is not on the server yet. */
  feels?: Record<string, Felt>;
  unfelt?: string[];
}
export interface Felt { feeling: Feeling | null; note: string }

export const start = (date: string, now: number): SessionState => ({ date, startedAt: now, sets: {}, closed: [], pending: [], rest: null, records: {}, endedAt: null });

/** The row to do now: the first of the plan that is neither saved, finished nor passed. */
export const current = (items: SessionItem[], s: SessionState): SessionItem | null => items.find((x) => !x.entryId && !s.closed.includes(x.item.id)) ?? null;

export const restOf = (item: WorkoutItem) => item.restSeconds ?? (item.exercise.measure === "Minutes" ? 0 : 60);

/** One set done. The last one of a row closes it; the last row ends the session. Rest comes between two sets, never after the end. */
export function setDone(items: SessionItem[], s: SessionState, done: LoggedSet, now: number): SessionState {
  const x = current(items, s);
  if (!x) return s;
  const id = x.item.id;
  const sets = { ...s.sets, [id]: [...(s.sets[id] ?? []), done] };
  if (sets[id].length < x.item.sets) return { ...s, sets, rest: resting(restOf(x.item), now) };
  return close(items, { ...s, sets }, id, now, restOf(x.item));
}

const resting = (seconds: number, now: number) => (seconds > 0 ? { until: now + seconds * 1000, seconds } : null);

function close(items: SessionItem[], s: SessionState, id: string, now: number, rest: number): SessionState {
  const next = { ...s, closed: [...s.closed, id], pending: s.sets[id]?.length ? [...s.pending, id] : s.pending };
  return current(items, next) ? { ...next, rest: resting(rest, now) } : { ...next, rest: null, endedAt: now };
}

/** Leaves the row where it is: what was done is kept, nothing done means passed. No rest to wait for. */
export function closeRow(items: SessionItem[], s: SessionState, now: number): SessionState {
  const x = current(items, s);
  return x ? close(items, { ...s, rest: null }, x.item.id, now, 0) : s;
}

/** Takes back the last set of the row under way (a wrong number, a tap too many). */
export function undo(items: SessionItem[], s: SessionState): SessionState {
  const id = current(items, s)?.item.id;
  return id && s.sets[id]?.length ? { ...s, rest: null, sets: { ...s.sets, [id]: s.sets[id].slice(0, -1) } } : s;
}

/** An answer, or a word more: kept at once, sent once the row itself is. */
export const setFelt = (s: SessionState, id: string, felt: Felt): SessionState => ({ ...s, feels: { ...s.feels, [id]: felt }, unfelt: [...(s.unfelt ?? []).filter((x) => x !== id), id] });
/** The next answer to send: its row must be on the server first. */
export const nextFelt = (s: SessionState): string | undefined => s.unfelt?.find((id) => !s.pending.includes(id));
/** Sent. Changed meanwhile: it stays to be sent again. */
export const sentFelt = (s: SessionState, id: string, sent: Felt): SessionState => (s.feels?.[id] === sent ? { ...s, unfelt: s.unfelt?.filter((x) => x !== id) } : s);

/** What the fields start with: the set just done, else the load the pro asked for (shown as the target), else the same set last time. */
export function suggested(x: SessionItem, done: LoggedSet[]): LoggedSet {
  const last = x.last?.sets[Math.min(done.length, x.last.sets.length - 1)];
  return { amount: x.item.amount, weightKg: done.at(-1)?.weightKg ?? x.item.weightKg ?? last?.weightKg ?? null };
}

export const unitOf = (m: ExerciseMeasure) => (m === "Seconds" ? "s" : m === "Minutes" ? "min" : "rép.");
/** Whole pounds, half kilos: what is written on the plates. */
export const showLoad = (kg: number, metric: boolean) => (metric ? Math.round(kg * 2) / 2 : Math.round(kgToLb(kg)));
export const loadToKg = (v: number, metric: boolean) => (metric ? v : Math.round(lbToKg(v) * 100) / 100);
/** Hard spaces: "45 lb" is never cut at the end of a line. */
const load = (kg: number | null, metric: boolean) => (kg ? ` à ${showLoad(kg, metric).toLocaleString("fr-CA")}\u00a0${metric ? "kg" : "lb"}` : "");
const count = (n: number, m: ExerciseMeasure) => (m === "Reps" ? `${n}` : `${n}\u00a0${unitOf(m)}`);

/** "3 × 10 à 40 lb", or "10, 10, 8 à 40 lb" when the sets differ, or each with its own load. */
export function setsText(sets: LoggedSet[], m: ExerciseMeasure, metric: boolean): string {
  if (!sets.length) return "";
  const sameLoad = sets.every((s) => (s.weightKg ?? 0) === (sets[0].weightKg ?? 0));
  if (!sameLoad) return sets.map((s) => `${count(s.amount, m)}${load(s.weightKg, metric)}`).join(", ");
  const same = sets.every((s) => s.amount === sets[0].amount);
  return (same ? (sets.length > 1 ? `${sets.length} × ${count(sets[0].amount, m)}` : count(sets[0].amount, m)) : sets.map((s) => count(s.amount, m)).join(", ")) + load(sets[0].weightKg, metric);
}

export function recordText(r: PersonalRecord, m: ExerciseMeasure, metric: boolean): string {
  if (r.kind === "Weight") return `${showLoad(r.weightKg!, metric).toLocaleString("fr-CA")}\u00a0${metric ? "kg" : "lb"}. Avant : ${showLoad(r.previousWeightKg!, metric).toLocaleString("fr-CA")}.`;
  return `${r.amount} ${m === "Reps" ? "répétitions" : unitOf(m)}${load(r.weightKg, metric)}. Avant : ${r.previousAmount}.`;
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

// ---------- Kept in this browser: a call, a locked phone or a reload loses nothing ----------

/** The prefix of lib/offline.ts: erased at logout and when another account signs in, like the rest of what the device keeps. */
const KEY = "iam.off.seance";
function kept(): SessionState | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as SessionState | null;
    return s && typeof s.date === "string" && typeof s.startedAt === "number" && Array.isArray(s.closed) && Array.isArray(s.pending) && s.sets && s.records ? s : null;
  } catch { return null; }
}
export function savedSession(date: string): SessionState | null {
  const s = kept();
  return s?.date === date ? s : null;
}
export function keepSession(s: SessionState | null) {
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* storage blocked: the session lives as long as the page */ }
}
/** Already on the server (sent twice, or noted by hand meanwhile), or a row that is gone from the plan: nothing left to send. */
export const settled = (e: unknown) => [400, 409].includes((e as ApiError)?.status);

/** What a session of another day still has to send: its finished rows, and the sets of the row it stopped at. */
export const unsent = (s: SessionState) => [...s.pending, ...Object.keys(s.sets).filter((id) => s.sets[id].length > 0 && !s.closed.includes(id))];

/** A session finished without network and closed, or left on the way another day: sent when the training pages open. True if something was. */
export async function sendLeftovers(today: string): Promise<boolean> {
  const s = kept();
  if (!s || (s.date === today && !s.endedAt)) return false;
  let sent = false;
  for (const id of unsent(s)) {
    try { await sessionApi.done(s.date, id, s.sets[id]); sent = true; } catch (e) { if (!settled(e)) return sent; }
  }
  for (const id of s.unfelt ?? []) {
    const f = s.feels?.[id];
    try { if (f) { await trainingApi.feel(s.date, id, f.feeling, f.note); sent = true; } } catch (e) { if (!settled(e)) return sent; }
  }
  keepSession(null);
  return sent;
}

// ---------- Progress on one exercise ----------

export interface Progress { byLoad: boolean; points: { date: string; value: number }[]; record: ProgressDay; gain: number }
/**
 * What to draw: the heaviest load of each day once the member uses one, else the most reps, seconds or minutes. Days without a load are left
 * out of a curve of loads: they are not zero. Gain: from the first point to the record, never a loss.
 */
export function progressOf(days: ProgressDay[], metric: boolean): Progress | null {
  if (!days.length) return null;
  const byLoad = days.some((d) => d.best.weightKg);
  const kept = byLoad ? days.filter((d) => d.best.weightKg) : days;
  const points = kept.map((d) => ({ date: d.date, value: byLoad ? showLoad(d.best.weightKg!, metric) : d.best.amount }));
  const i = kept.reduce((top, d, k) => {
    const a = points[k].value - points[top].value;
    return a > 0 || (a === 0 && d.best.amount > kept[top].best.amount) ? k : top;
  }, 0);
  return { byLoad, points, record: kept[i], gain: points[i].value - points[0].value };
}
