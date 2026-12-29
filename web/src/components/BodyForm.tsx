"use client";

import { useEffect, useState } from "react";
import { api, type ActivityLevel, type ActivityLevelInfo, type Exercise, type ExerciseInfo, type Goal, type Sex } from "@/lib/api";
import { cmToFeetInches, feetInchesToCm, kgToLb, lbToKg } from "@/lib/format";

/** Body measurements (always stored in metric) + activity + exercise. */
export interface BodyValues {
  sex: Sex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  /** Pace chosen within the goal range (null = recommended default). Calculator only for now. */
  goalAdjustmentPct?: number | null;
  exercises: Exercise[];
}

export const emptyBody: BodyValues = { sex: "F", heightCm: 165, weightKg: 65, activityLevel: "Sedentary", goal: "Maintain", exercises: [] };

const GOALS: { id: Goal; label: string }[] = [
  { id: "Lose", label: "Perdre du poids" },
  { id: "Maintain", label: "Maintenir" },
  { id: "Gain", label: "Prendre de la masse" },
];

/** Pace by goal (Dominic's document): loss -10 to -20 %, gain +5 to +15 %. */
const PACES: Partial<Record<Goal, { pct: number; label: string }[]>> = {
  Lose: [{ pct: -0.1, label: "Graduel −10 %" }, { pct: -0.15, label: "Recommandé −15 %" }, { pct: -0.2, label: "Soutenu −20 %" }],
  Gain: [{ pct: 0.05, label: "Graduel +5 %" }, { pct: 0.1, label: "Recommandé +10 %" }, { pct: 0.15, label: "Soutenu +15 %" }],
};

/** Levels if the API does not answer (same labels as /api/meta/activity-levels). */
const LEVELS_FALLBACK: ActivityLevelInfo[] = [
  { code: "Sedentary", label: "Sédentaire : activités normales de la vie de tous les jours", factorMale: 1.2, factorFemale: 1.2 },
  { code: "LightlyActive", label: "Peu actif : marche de 3 à 5 km par jour et tâches quotidiennes", factorMale: 1.375, factorFemale: 1.375 },
  { code: "Active", label: "Actif : plus de 5 km de marche par jour + 60 min d'activité modérée", factorMale: 1.55, factorFemale: 1.55 },
  { code: "VeryActive", label: "Très actif : 10 km de marche par jour + 60 min d'activité vigoureuse", factorMale: 1.725, factorFemale: 1.725 },
  { code: "ExtraActive", label: "Extrêmement actif : entraînement intense quotidien ou travail très physique", factorMale: 1.9, factorFemale: 1.9 },
];

export type BodyPart = "measures" | "activity" | "goal" | "exercises";
const ALL_PARTS: BodyPart[] = ["measures", "activity", "goal", "exercises"];

/** `pace`: shows the pace choice (calculator; not yet saved in the profile). */
export function BodyForm({ value, onChange, parts = ALL_PARTS, pace = false, metric = false, unitToggle = true }: { value: BodyValues; onChange: (v: BodyValues) => void; parts?: BodyPart[]; pace?: boolean; metric?: boolean; unitToggle?: boolean }) {
  const show = (p: BodyPart) => parts.includes(p);
  const [imperial, setImperial] = useState(!metric);
  useEffect(() => setImperial(!metric), [metric]);
  const [levels, setLevels] = useState<ActivityLevelInfo[]>(LEVELS_FALLBACK);
  const [catalog, setCatalog] = useState<ExerciseInfo[]>([]);

  useEffect(() => {
    api.activityLevels().then(setLevels).catch(() => {});
    api.exercises().then(setCatalog).catch(() => {});
  }, []);

  const set = <K extends keyof BodyValues>(k: K, v: BodyValues[K]) => onChange({ ...value, [k]: v });
  const fi = cmToFeetInches(value.heightCm);

  const minutes = (code: string) => value.exercises.find((e) => e.activityCode === code)?.minutesPerDay ?? 0;
  const setMinutes = (code: string, m: number) =>
    set("exercises", [...value.exercises.filter((e) => e.activityCode !== code), ...(m > 0 ? [{ activityCode: code, minutesPerDay: m }] : [])]);

  return (
    <div className="flex flex-col gap-5">
      {show("measures") && <>
      <div className="flex items-center justify-between">
        <div className="inline-flex rounded-xl border border-line bg-surface p-1 text-sm">
          {(["F", "M"] as Sex[]).map((s) => (
            <button key={s} type="button" onClick={() => set("sex", s)}
              aria-pressed={value.sex === s} className={`min-h-10 rounded-lg px-4 ${value.sex === s ? "bg-leaf-dark text-white" : "text-muted"}`}>
              {s === "F" ? "Femme" : "Homme"}
            </button>
          ))}
        </div>
        {unitToggle && (
        <label className="flex items-center gap-2 text-sm text-muted">
          <input type="checkbox" checked={imperial} onChange={(e) => setImperial(e.target.checked)} className="accent-[var(--brand)]" />
          lb / pi-po
        </label>
        )}
      </div>

      {imperial ? (
        <div className="grid grid-cols-3 gap-3">
          <label className="field"><span>Poids (lb)</span>
            <input className="input" type="number" inputMode="decimal" min={50} max={700} step="any"
              value={Math.round(kgToLb(value.weightKg) * 10) / 10}
              onChange={(e) => set("weightKg", lbToKg(Number(e.target.value)))} />
          </label>
          <label className="field"><span>Taille (pi)</span>
            <input className="input" type="number" inputMode="numeric" min={3} max={8} value={fi.feet}
              onChange={(e) => set("heightCm", feetInchesToCm(Number(e.target.value), fi.inches))} />
          </label>
          <label className="field"><span>(po)</span>
            <input className="input" type="number" inputMode="decimal" min={0} max={11.9} step="any" value={fi.inches}
              onChange={(e) => set("heightCm", feetInchesToCm(fi.feet, Number(e.target.value)))} />
          </label>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <label className="field"><span>Poids (kg)</span>
            <input className="input" type="number" inputMode="decimal" min={25} max={350} step="any" value={Math.round(value.weightKg * 10) / 10}
              onChange={(e) => set("weightKg", Number(e.target.value))} />
          </label>
          <label className="field"><span>Taille (cm)</span>
            <input className="input" type="number" inputMode="decimal" min={100} max={250} step="any" value={Math.round(value.heightCm * 10) / 10}
              onChange={(e) => set("heightCm", Number(e.target.value))} />
          </label>
        </div>
      )}
      </>}

      {show("activity") && <label className="field"><span>Niveau d&apos;activité</span>
        <select className="input" value={value.activityLevel} onChange={(e) => set("activityLevel", e.target.value as ActivityLevel)}>
          {levels.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
      </label>}

      {show("goal") && <div className="field"><span>Objectif</span>
        <div className="grid grid-cols-3 gap-2">
          {GOALS.map((g) => (
            <button key={g.id} type="button" onClick={() => onChange({ ...value, goal: g.id, goalAdjustmentPct: null })}
              className={`rounded-xl border px-2 py-2 text-xs sm:text-sm ${value.goal === g.id ? "border-brand bg-brand-soft font-semibold text-brand-strong" : "border-line bg-surface text-muted"}`}>
              {g.label}
            </button>
          ))}
        </div>
        {pace && PACES[value.goal] && (
          <div className="mt-3">
            <span className="text-sm text-muted">Rythme</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {PACES[value.goal]!.map((p) => {
                const on = (value.goalAdjustmentPct ?? (value.goal === "Lose" ? -0.15 : 0.1)) === p.pct;
                return (
                  <button key={p.pct} type="button" onClick={() => set("goalAdjustmentPct", p.pct)} aria-pressed={on}
                    className={`min-h-11 rounded-xl border px-2 py-2 text-xs sm:text-sm ${on ? "border-brand bg-brand-soft font-semibold text-brand-strong" : "border-line bg-surface text-muted"}`}>
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>}

      {show("exercises") && <details open={parts.length === 1} className="rounded-xl border border-line bg-surface p-4">
        <summary className="cursor-pointer text-sm font-medium">Tes entraînements de la semaine</summary>
        <p className="mt-2 text-[13px] text-muted">Combien de fois par semaine, et combien de minutes chaque fois. On en fait la moyenne par jour pour tes calories.</p>
        <div className="mt-3 flex flex-col gap-2">
          <div aria-hidden className="grid grid-cols-[1fr_76px_76px] gap-2 text-center text-[11px] text-muted"><span /><span>Fois / sem.</span><span>Minutes</span></div>
          {catalog.map((x) => <WeeklyExercise key={x.code} label={x.label} minutesPerDay={minutes(x.code)} onChange={(m) => setMinutes(x.code, m)} />)}
        </div>
      </details>}
    </div>
  );
}

/**
 * One activity of the weekly routine: sessions per week × minutes per session. The engine (Dom's Excel) takes an
 * average in minutes per day, so that is what is stored: sessions × minutes / 7.
 */
function WeeklyExercise({ label, minutesPerDay, onChange }: { label: string; minutesPerDay: number; onChange: (m: number) => void }) {
  const week = minutesPerDay * 7;
  const initSessions = week > 0 ? Math.min(7, Math.max(1, Math.round(week / 45))) : 0;
  const [sessions, setSessions] = useState(initSessions ? String(initSessions) : "");
  const [each, setEach] = useState(initSessions ? String(Math.round(week / initSessions)) : "");
  const update = (s: string, m: string) => {
    setSessions(s); setEach(m);
    const n = Number(s) || 0, mm = Number(m) || 0;
    onChange(n > 0 && mm > 0 ? Math.round((n * mm / 7) * 100) / 100 : 0);
  };
  return (
    <div className="grid grid-cols-[1fr_76px_76px] items-center gap-2">
      <span className="text-sm">{label}</span>
      <input className="input !px-2 text-center" type="number" min={0} max={14} inputMode="numeric" aria-label={`${label} : fois par semaine`} value={sessions} placeholder="0" onChange={(e) => update(e.target.value, each)} />
      <input className="input !px-2 text-center" type="number" min={0} max={300} inputMode="numeric" aria-label={`${label} : minutes chaque fois`} value={each} placeholder="0" onChange={(e) => update(sessions, e.target.value)} />
    </div>
  );
}
