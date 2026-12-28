"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ActivityLevel, Goal, NutritionTargets, Sex } from "@/lib/api";
import { SETTINGS } from "@/lib/engine";
import { CALCULATOR_FORM, keepCalculatorAnswers } from "@/lib/carry";
import { track } from "@/lib/measure";
import { calcWithFallback, type CalcInput } from "@/lib/calc";
import { cmToFeetInches, feetInchesToCm, kgToLb, lbToKg } from "@/lib/format";
import { CalculatorSummary } from "./CalculatorSummary";

/* ------------------------------------------------------------------ */
/* Data supported by the engine (lib/engine.ts ↔ NutritionEngine.cs)   */
/* ------------------------------------------------------------------ */

/** The 5 levels (factors 1.2 → 1.9). Daily activity WITHOUT training: training is entered separately (no double counting). */
const LEVELS: { id: ActivityLevel; title: string; desc: string }[] = [
  { id: "Sedentary", title: "Sédentaire", desc: "Activités normales de la vie de tous les jours" },
  { id: "LightlyActive", title: "Peu actif", desc: "Marche de 3 à 5 km par jour et tâches quotidiennes" },
  { id: "Active", title: "Actif", desc: "Plus de 5 km de marche par jour" },
  { id: "VeryActive", title: "Très actif", desc: "Environ 10 km de marche par jour" },
  { id: "ExtraActive", title: "Extrêmement actif", desc: "Travail très physique au quotidien" },
];

/** Activity types → codes in the exercise catalog (Dom's Excel METs). */
const SPORTS: { id: string; label: string; levels: { label: string; code: string }[] }[] = [
  { id: "run", label: "Course", levels: [{ label: "Modérée", code: "jog_moderate" }, { label: "Élevée", code: "run_10_12kmh" }] },
  { id: "walk", label: "Marche rapide", levels: [{ label: "Modérée", code: "walk_5kmh" }] },
  { id: "bike", label: "Vélo", levels: [{ label: "Modérée", code: "bike_moderate" }, { label: "Élevée", code: "bike_intense" }] },
  { id: "weights", label: "Musculation", levels: [{ label: "Modérée", code: "weights" }, { label: "Élevée (circuit)", code: "weights_circuit" }] },
  { id: "elliptical", label: "Elliptique", levels: [{ label: "Légère", code: "elliptical_light" }, { label: "Modérée", code: "elliptical_medium" }, { label: "Élevée", code: "elliptical_vigorous" }] },
  { id: "stairs", label: "Escalier / step", levels: [{ label: "Modérée", code: "step" }, { label: "Élevée", code: "stair_sim" }] },
];

/** Pace by goal (Dominic's document): loss -10 to -20 %, gain +5 to +15 %. */
const PACES: Record<Goal, { pct: number; label: string; hint: string }[]> = {
  Lose: [
    { pct: -0.1, label: "Graduel", hint: "−10 %" },
    { pct: -0.15, label: "Recommandé", hint: "−15 %" },
    { pct: -0.2, label: "Soutenu", hint: "−20 %" },
  ],
  Maintain: [],
  Gain: [
    { pct: 0.05, label: "Graduel", hint: "+5 %" },
    { pct: 0.1, label: "Recommandé", hint: "+10 %" },
    { pct: 0.15, label: "Soutenu", hint: "+15 %" },
  ],
};

const GOALS: { id: Goal; label: string }[] = [
  { id: "Lose", label: "Perdre du poids" },
  { id: "Maintain", label: "Maintenir mon poids" },
  { id: "Gain", label: "Prendre de la masse" },
];

interface Form {
  age: string;
  sex: Sex | null;
  weightKg: number | null;
  heightCm: number | null;
  imperial: boolean;
  level: ActivityLevel | null;
  exerciseOn: boolean;
  sport: string;
  sportLevel: number;
  minutes: number;
  goal: Goal;
  pace: number | null;
  special: boolean;
}

const EMPTY: Form = {
  age: "", sex: null, weightKg: null, heightCm: null, imperial: true, level: null,
  exerciseOn: false, sport: "run", sportLevel: 0, minutes: 30, goal: "Maintain", pace: null, special: false,
};

const STEPS = [
  { n: "01", title: "Nutrition", sub: "Tes informations de base" },
  { n: "02", title: "Activité physique", sub: "Ton mode de vie et ton exercice" },
  { n: "03", title: "Objectifs", sub: "Ce que tu veux atteindre" },
];

/**
 * /calculateur page: 3 steps (Nutrition, Activité, Objectifs) then the summary.
 * Desktop ≥1280: 3 panels side by side; below: one step at a time (Précédent / Suivant).
 * The calculation goes through calcWithFallback (API, otherwise identical backup engine).
 * The form is kept for the duration of the tab (sessionStorage), never sent elsewhere.
 */
export function CalculatorExperience() {
  const [f, setF] = useState<Form>(EMPTY);
  const [restored, setRestored] = useState(false);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<NutritionTargets | null>(null);
  const [stale, setStale] = useState(false);
  /** The answers the shown result was computed from (what "send me my results" sends back to be computed again). */
  const [asked, setAsked] = useState<CalcInput | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const formTop = useRef<HTMLDivElement>(null);

  // Temporary save for the tab (sessionStorage: cleared when the tab closes).
  useEffect(() => {
    try { const raw = sessionStorage.getItem(CALCULATOR_FORM); if (raw) setF({ ...EMPTY, ...(JSON.parse(raw) as Partial<Form>) }); } catch { /* ignore */ }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    try { sessionStorage.setItem(CALCULATOR_FORM, JSON.stringify(f)); } catch { /* ignore */ }
  }, [f, restored]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setF((x) => ({ ...x, [k]: v })); if (result) setStale(true); };

  const age = Number(f.age);
  const issues = useMemo(() => {
    const e: Partial<Record<"age" | "sex" | "weight" | "height" | "level", string>> = {};
    if (!f.age) e.age = "Indique ton âge.";
    else if (!Number.isFinite(age) || age > 100) e.age = "Âge invalide.";
    if (!f.sex) e.sex = "Choisis une option.";
    if (f.weightKg === null) e.weight = "Indique ton poids.";
    else if (f.weightKg < 25 || f.weightKg > 350) e.weight = "Poids hors limites.";
    if (f.heightCm === null) e.height = "Indique ta taille.";
    else if (f.heightCm < 100 || f.heightCm > 250) e.height = "Taille hors limites.";
    if (!f.level) e.level = "Choisis ton niveau d'activité.";
    return e;
  }, [f, age]);

  const minor = f.age !== "" && Number.isFinite(age) && age < 18;
  const blocked = minor || f.special;
  const stepValid = [!issues.age && !issues.sex && !issues.weight && !issues.height, !issues.level, true];
  const sport = SPORTS.find((s) => s.id === f.sport)!;
  const sportCode = sport.levels[Math.min(f.sportLevel, sport.levels.length - 1)].code;

  async function calculate() {
    setTouched(true);
    setError(null);
    if (blocked) { setResult(null); return; }
    if (Object.keys(issues).length) {
      const first = !stepValid[0] ? 0 : 1;
      setStep(first);
      formTop.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    setBusy(true);
    try {
      const input: CalcInput = {
        age, sex: f.sex!, activityLevel: f.level!, goal: f.goal,
        weightKg: f.weightKg!, heightCm: f.heightCm!,
        exercises: f.exerciseOn && f.minutes > 0 ? [{ activityCode: sportCode, minutesPerDay: f.minutes }] : [],
        goalAdjustmentPct: f.goal === "Maintain" ? null : f.pace,
      };
      const t = await calcWithFallback(input);
      setAsked(input);
      setResult(t);
      setStale(false);
      track("calculator_result"); // the fact only: none of the answers nor the result
      // For the first profile, if this visitor signs up: the same answers, not typed twice (kept in this tab only).
      keepCalculatorAnswers({ sex: f.sex!, heightCm: f.heightCm!, weightKg: f.weightKg!, activityLevel: f.level!, goal: f.goal, imperial: f.imperial,
        exercises: input.exercises ?? [], customPace: hasCustomPace(input) });
      requestAnimationFrame(() => summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Le calcul n'a pas pu être fait. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  const err = (k: keyof typeof issues) => (touched ? issues[k] : undefined);

  return (
    <>
      {/* ---------- Step navigation ---------- */}
      <div ref={formTop} className="scroll-mt-24">
        <ol className="relative grid grid-cols-3 gap-2 sm:gap-6" aria-label="Étapes du calculateur">
          <svg aria-hidden viewBox="0 0 1200 60" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-[8%] top-3 hidden h-12 w-[84%] sm:block">
            <path d="M0 30 C200 0 330 60 600 30 S1000 0 1200 30" fill="none" stroke="#3e8e41" strokeOpacity=".35" strokeWidth="2" strokeDasharray="4 8" vectorEffect="non-scaling-stroke" />
          </svg>
          {STEPS.map((s, i) => {
            const done = stepValid[i] && (i < 2 ? touched || i < step : !!result);
            const on = i === step;
            return (
              <li key={s.n} className="relative flex justify-center xl:justify-start">
                <button type="button" onClick={() => setStep(i)} aria-current={on ? "step" : undefined}
                  className={`group flex items-center gap-3 rounded-full py-1 pr-3 text-left transition xl:pointer-events-none ${on ? "" : "hover:opacity-100"}`}>
                  <span className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-full font-display text-lg font-bold ring-4 ring-paper transition-colors sm:h-14 sm:w-14 ${
                    on ? "bg-spruce text-white shadow-[0_12px_22px_-12px_rgba(18,55,42,.7)]" : done ? "bg-leaf-dark text-white" : "border border-line bg-surface text-spruce"}`}>
                    {done && !on ? <Check /> : s.n}
                  </span>
                  <span className="hidden sm:block">
                    <span className="block font-display text-base font-bold leading-tight text-spruce">{s.title}</span>
                    <span className="block text-sm text-spruce/70">{s.sub}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-center font-display text-lg font-bold text-spruce sm:hidden">{STEPS[step].title}</p>
      </div>

      {/* ---------- 3 panels ---------- */}
      <form onSubmit={(e) => { e.preventDefault(); void calculate(); }} noValidate className="mt-6">
        <div className="grid gap-5 xl:grid-cols-3">
          {/* 1. Nutrition */}
          <Panel hidden={step !== 0} icon={<UserIcon />} title="Parle-nous de toi" lead="Ces informations servent à calculer ton métabolisme de base.">
            <Field label="Âge" error={err("age")} id="age">
              <div className="relative">
                <input id="age" className={inputCls(!!err("age"))} type="number" inputMode="numeric" min={18} max={100} placeholder="Ex. 34"
                  value={f.age} onChange={(e) => set("age", e.target.value)} aria-invalid={!!err("age")} />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-spruce/60">ans</span>
              </div>
            </Field>
            <Field label="Sexe" error={err("sex")}>
              <Seg value={f.sex} onChange={(v) => set("sex", v)} options={[{ id: "F", label: "Femme" }, { id: "M", label: "Homme" }]} label="Sexe" />
            </Field>
            <Field label="Poids" error={err("weight")} id="poids">
              <div className="flex gap-2">
                <NumberInput id="poids" invalid={!!err("weight")} placeholder={f.imperial ? "Ex. 150" : "Ex. 68"}
                  value={f.weightKg === null ? "" : String(Math.round((f.imperial ? kgToLb(f.weightKg) : f.weightKg) * 10) / 10)}
                  onChange={(v) => set("weightKg", v === "" ? null : f.imperial ? lbToKg(Number(v)) : Number(v))} />
                <UnitToggle a="lb" b="kg" first={f.imperial} onChange={(imp) => set("imperial", imp)} />
              </div>
            </Field>
            <Field label="Taille" error={err("height")}>
              <div className="flex gap-2">
                {f.imperial ? (
                  <HeightImperial cm={f.heightCm} onChange={(cm) => set("heightCm", cm)} invalid={!!err("height")} />
                ) : (
                  <NumberInput id="taille" invalid={!!err("height")} placeholder="Ex. 168" value={f.heightCm === null ? "" : String(Math.round(f.heightCm))}
                    onChange={(v) => set("heightCm", v === "" ? null : Number(v))} label="Taille en centimètres" />
                )}
                <UnitToggle a="pi" b="cm" first={f.imperial} onChange={(imp) => set("imperial", imp)} />
              </div>
            </Field>
            <label className="mt-1 flex items-start gap-3 rounded-2xl bg-white/60 p-3 text-sm text-spruce ring-1 ring-spruce/10">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--leaf)]" checked={f.special} onChange={(e) => set("special", e.target.checked)} />
              <span>Je suis enceinte ou j&apos;allaite, ou j&apos;ai une condition médicale qui touche mon alimentation.</span>
            </label>
          </Panel>

          {/* 2. Activity */}
          <Panel hidden={step !== 1} icon={<RunIcon />} title="Ton activité physique" lead="Ton niveau au quotidien, sans compter tes entraînements.">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-spruce">Niveau d&apos;activité quotidienne</legend>
              <div className="flex flex-col gap-2" role="radiogroup" aria-invalid={!!err("level")}>
                {LEVELS.map((l) => {
                  const on = f.level === l.id;
                  return (
                    <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => set("level", l.id)}
                      className={`flex min-h-12 items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left ring-1 transition ${on ? "bg-sprout/70 ring-leaf/50" : "bg-white/75 ring-spruce/10 hover:ring-leaf/40"}`}>
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${on ? "border-leaf bg-leaf text-white" : "border-spruce/30"}`}>{on && <Check small />}</span>
                      <span>
                        <span className="block font-semibold leading-tight text-spruce">{l.title}</span>
                        <span className="block text-[13px] leading-snug text-spruce/70">{l.desc}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {err("level") && <p className="mt-1.5 text-sm font-medium text-[#b23a2b]">{err("level")}</p>}
            </fieldset>

            <div className="rounded-2xl bg-white/60 p-3.5 ring-1 ring-spruce/10">
              <div className="flex items-center justify-between gap-3">
                <span>
                  <span className="block text-sm font-semibold text-spruce">Exercice physique <span className="font-normal text-spruce/60">(optionnel)</span></span>
                  <span className="block text-[13px] text-spruce/70">Ajouté à ta dépense quotidienne</span>
                </span>
                <Toggle on={f.exerciseOn} onChange={(v) => set("exerciseOn", v)} label="Ajouter un exercice" />
              </div>
              {f.exerciseOn && (
                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <label className="col-span-2 flex flex-col gap-1 text-sm font-medium text-spruce">Activité
                    <select className={inputCls(false)} value={f.sport} onChange={(e) => { set("sport", e.target.value); set("sportLevel", 0); }}>
                      {SPORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-medium text-spruce">Minutes par jour
                    <input className={inputCls(false)} type="number" inputMode="numeric" min={0} max={300} step={5} value={f.minutes}
                      onChange={(e) => set("minutes", Math.max(0, Math.min(300, Number(e.target.value) || 0)))} />
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-medium text-spruce">Intensité
                    <select className={inputCls(false)} value={f.sportLevel} onChange={(e) => set("sportLevel", Number(e.target.value))}>
                      {sport.levels.map((l, i) => <option key={l.code} value={i}>{l.label}</option>)}
                    </select>
                  </label>
                  <p className="col-span-2 text-[13px] text-spruce/70">Moyenne par jour : 3 séances de 45 min par semaine ≈ 20 min par jour.</p>
                </div>
              )}
            </div>
          </Panel>

          {/* 3. Goals */}
          <Panel hidden={step !== 2} icon={<TargetIcon />} title="Ton objectif" lead="On ajuste tes calories selon ce que tu veux atteindre.">
            <div className="grid grid-cols-3 gap-1 rounded-2xl bg-spruce/[0.06] p-1" role="radiogroup" aria-label="Objectif">
              {GOALS.map((g) => (
                <button key={g.id} type="button" role="radio" aria-checked={f.goal === g.id} onClick={() => { set("goal", g.id); set("pace", null); }}
                  className={`min-h-12 rounded-xl px-1.5 text-[13px] font-semibold leading-tight transition sm:text-sm ${f.goal === g.id ? "bg-spruce text-white shadow" : "text-spruce/70 hover:text-spruce"}`}>
                  {g.label}
                </button>
              ))}
            </div>
            {f.goal === "Maintain" ? (
              <p className="rounded-2xl bg-white/60 p-3.5 text-sm text-spruce ring-1 ring-spruce/10">
                Tes calories visent le maintien de ton poids. Ton plan mise sur la qualité : protéines à chaque repas, fibres, eau et légumes.
              </p>
            ) : (
              <fieldset>
                <legend className="mb-2 text-sm font-semibold text-spruce">Rythme</legend>
                <div className="grid grid-cols-3 gap-2">
                  {PACES[f.goal].map((p) => {
                    const on = (f.pace ?? (f.goal === "Lose" ? -0.15 : 0.1)) === p.pct;
                    return (
                      <button key={p.pct} type="button" aria-pressed={on} onClick={() => set("pace", p.pct)}
                        className={`flex min-h-14 flex-col items-center justify-center rounded-2xl px-1 ring-1 transition ${on ? "bg-sprout/70 ring-leaf/50" : "bg-white/75 ring-spruce/10 hover:ring-leaf/40"}`}>
                        <span className="text-sm font-semibold text-spruce">{p.label}</span>
                        <span className="text-[13px] tabular-nums text-spruce/70">{p.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <PaceVisual goal={f.goal} pace={f.pace} />
            <p className="flex gap-2.5 rounded-2xl bg-white/60 p-3.5 text-[13px] text-spruce ring-1 ring-spruce/10">
              <span className="mt-0.5 text-leaf"><InfoIcon /></span>
              Un rythme graduel est plus facile à maintenir. Si ta cible devient très basse, on te le signale.
            </p>
          </Panel>
        </div>

        {/* Mobile / tablet navigation */}
        <div className="mt-5 flex items-center gap-3 xl:hidden">
          {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="btn-ghost min-h-12 flex-1 bg-white/70">Précédent</button>}
          {/* Keep distinct buttons so a Next click cannot become a submit during React reconciliation. */}
          {step < 2 ? (
            <button key="next" type="button" onClick={() => { if (stepValid[step]) setStep(step + 1); else setTouched(true); }} className="btn-primary min-h-12 flex-[2]">
              Suivant <Arrow />
            </button>
          ) : (
            <button key="calculate" type="submit" disabled={busy} className="btn-primary min-h-12 flex-[2]">{busy ? "Calcul…" : "Calculer mes besoins"} {!busy && <Arrow />}</button>
          )}
        </div>
        {touched && step < 2 && !stepValid[step] && <p className="mt-2 text-center text-sm font-medium text-[#b23a2b] xl:hidden" role="alert">Complète les champs de cette étape pour continuer.</p>}

        {/* Desktop main action */}
        <div className="mt-8 hidden justify-center xl:flex">
          <button type="submit" disabled={busy} className="btn-primary min-h-14 !px-10 text-lg shadow-[0_18px_36px_-14px_rgba(62,142,65,.85)]">
            {busy ? "Calcul de tes besoins…" : result && stale ? "Recalculer mes besoins" : "Calculer mes besoins"} {!busy && <Arrow />}
          </button>
        </div>
        <div aria-live="polite" className="mt-3 text-center">
          {error && <p className="error inline-block" role="alert">{error}</p>}
          {touched && Object.keys(issues).length > 0 && !blocked && <p className="text-sm font-medium text-[#b23a2b] max-xl:hidden">Il manque des informations : vérifie les champs indiqués.</p>}
          {result && stale && !busy && <p className="text-sm text-spruce/70">Tes informations ont changé : recalcule pour mettre ton bilan à jour.</p>}
        </div>
      </form>

      {/* ---------- Orientation (minors, pregnancy, medical condition) ---------- */}
      {blocked && (
        <div className="mx-auto mt-8 max-w-3xl rounded-[28px] border border-line bg-surface p-6 shadow-[0_24px_50px_-40px_rgba(18,55,42,.5)] sm:p-8" role="status">
          <h2 className="font-display text-2xl font-bold text-spruce">Parlons-en avec un professionnel</h2>
          <p className="mt-2 text-spruce/80">
            {minor
              ? "Le calcul est offert à partir de 18 ans. Avant cet âge, les besoins changent avec la croissance : un professionnel de la santé pourra t'accompagner."
              : "Pendant une grossesse, l'allaitement ou avec une condition médicale, les besoins sont différents. Une nutritionniste ou ton médecin pourra établir des cibles adaptées à ta situation."}
          </p>
          <p className="mt-2 text-sm text-spruce/70">Tu peux quand même explorer l&apos;application : le journal alimentaire et le suivi de tes habitudes restent disponibles.</p>
        </div>
      )}

      {/* ---------- Summary ---------- */}
      <div ref={summaryRef} className="scroll-mt-24">
        {result && !blocked && (
          <CalculatorSummary t={result} stale={stale} answers={asked} customPace={asked !== null && hasCustomPace(asked)} exerciseOn={f.exerciseOn && f.minutes > 0}
            onEdit={() => formTop.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />
        )}
      </div>

      {!result && !blocked && (
        <p className="mx-auto mt-6 max-w-xl text-center text-sm text-spruce/70">
          Ton bilan apparaîtra ici après le calcul. Cet onglet garde tes réponses en mémoire pour t’éviter de les retaper.{" "}
          <Link href="/confidentialite" className="underline">Confidentialité</Link>
        </p>
      )}
    </>
  );
}

function hasCustomPace(input: CalcInput) {
  return input.goalAdjustmentPct != null && input.goalAdjustmentPct !== SETTINGS.goalAdjustmentPct[input.goal];
}

/* ---------------------------- UI pieces ---------------------------- */

const inputCls = (invalid: boolean) =>
  `min-h-12 w-full rounded-2xl border bg-white/90 px-4 text-[1rem] text-spruce outline-none transition placeholder:text-spruce/40 focus:border-leaf focus:ring-4 focus:ring-leaf/15 ${invalid ? "border-[#b23a2b]/60" : "border-spruce/15"}`;

function Panel({ hidden, icon, title, lead, children }: { hidden: boolean; icon: React.ReactNode; title: string; lead: string; children: React.ReactNode }) {
  return (
    <section className={`calc-panel relative flex-col gap-4 rounded-[28px] p-5 sm:p-6 ${hidden ? "hidden xl:flex" : "flex"}`}>
      <span aria-hidden className="glass-3d-surface absolute inset-0 -z-10 rounded-[28px] [--glass-a:.72]" />
      <header className="flex items-start gap-3.5">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sprout-2 text-spruce">{icon}</span>
        <div>
          <h2 className="font-display text-xl font-bold leading-tight text-spruce">{title}</h2>
          <p className="mt-0.5 text-sm text-spruce/70">{lead}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

function Field({ label, error, id, children }: { label: string; error?: string; id?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      {id ? <label htmlFor={id} className="text-sm font-semibold text-spruce">{label}</label> : <span className="text-sm font-semibold text-spruce">{label}</span>}
      {children}
      {error && <p className="text-sm font-medium text-[#b23a2b]">{error}</p>}
    </div>
  );
}

function NumberInput({ id, value, onChange, placeholder, invalid, label }:
  { id?: string; value: string; onChange: (v: string) => void; placeholder?: string; invalid: boolean; label?: string }) {
  return (
    <input id={id} aria-label={label} className={inputCls(invalid)} type="number" inputMode="decimal" step="any" placeholder={placeholder}
      value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} />
  );
}

function HeightImperial({ cm, onChange, invalid }: { cm: number | null; onChange: (cm: number | null) => void; invalid: boolean }) {
  const fi = cm === null ? null : cmToFeetInches(cm);
  const [ft, setFt] = useState(fi ? String(fi.feet) : "");
  const [inch, setInch] = useState(fi ? String(Math.round(fi.inches)) : "");
  useEffect(() => { const x = cm === null ? null : cmToFeetInches(cm); setFt(x ? String(x.feet) : ""); setInch(x ? String(Math.round(x.inches)) : ""); }, [cm]);
  const push = (a: string, b: string) => onChange(a === "" ? null : feetInchesToCm(Number(a), Number(b || 0)));
  return (
    <div className="grid flex-1 grid-cols-2 gap-2">
      <div className="relative">
        <input aria-label="Taille, pieds" className={inputCls(invalid)} type="number" inputMode="numeric" min={3} max={8} placeholder="5"
          value={ft} onChange={(e) => { setFt(e.target.value); push(e.target.value, inch); }} />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-spruce/60">pi</span>
      </div>
      <div className="relative">
        <input aria-label="Taille, pouces" className={inputCls(invalid)} type="number" inputMode="numeric" min={0} max={11} placeholder="6"
          value={inch} onChange={(e) => { setInch(e.target.value); push(ft, e.target.value); }} />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm text-spruce/60">po</span>
      </div>
    </div>
  );
}

function UnitToggle({ a, b, first, onChange }: { a: string; b: string; first: boolean; onChange: (first: boolean) => void }) {
  return (
    <div className="grid shrink-0 grid-cols-2 gap-1 rounded-2xl bg-spruce/[0.06] p-1" role="group" aria-label="Unités">
      {[a, b].map((u, i) => {
        const on = (i === 0) === first;
        return (
          <button key={u} type="button" aria-pressed={on} onClick={() => onChange(i === 0)}
            className={`min-h-10 min-w-11 rounded-xl px-2.5 text-sm font-semibold transition ${on ? "bg-spruce text-white shadow" : "text-spruce/65 hover:text-spruce"}`}>{u}</button>
        );
      })}
    </div>
  );
}

function Seg<T extends string>({ value, onChange, options, label }: { value: T | null; onChange: (v: T) => void; options: { id: T; label: string }[]; label: string }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-2xl bg-spruce/[0.06] p-1" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={`min-h-11 rounded-xl text-sm font-semibold transition ${value === o.id ? "bg-spruce text-white shadow" : "text-spruce/70 hover:text-spruce"}`}>{o.label}</button>
      ))}
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-leaf" : "bg-spruce/20"}`}>
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] ${on ? "left-7" : "left-1"}`} />
    </button>
  );
}

/** Visual of the chosen pace: % adjustment of calories (no weight prediction). */
function PaceVisual({ goal, pace }: { goal: Goal; pace: number | null }) {
  const pct = goal === "Maintain" ? 0 : pace ?? (goal === "Lose" ? -0.15 : 0.1);
  const pos = 50 + (pct / 0.2) * 40; // -20 % → 10 %, +20 % → 90 %
  return (
    <figure className="rounded-2xl bg-white/60 p-3.5 ring-1 ring-spruce/10">
      <figcaption className="text-sm font-semibold text-spruce">Tes calories par rapport au maintien</figcaption>
      <div className="relative mt-4 h-3 rounded-full bg-[linear-gradient(90deg,#e9a23b33,#3e8e4133_50%,#7d5a8633)]">
        <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-spruce/30" />
        <span className="absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-leaf shadow-md transition-[left] duration-500 motion-reduce:transition-none" style={{ left: `${pos}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-[12px] text-spruce/65"><span>−20 %</span><span>Maintien</span><span>+20 %</span></div>
      <p className="mt-1 text-center font-display text-lg font-bold tabular-nums text-spruce">{pct === 0 ? "0 %" : `${pct > 0 ? "+" : "−"}${Math.round(Math.abs(pct) * 100)} %`}</p>
    </figure>
  );
}

/* Icons */
const ic = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const UserIcon = () => <svg {...ic}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
const RunIcon = () => <svg {...ic}><circle cx="14" cy="4.5" r="1.8" /><path d="m6 21 3.5-5.5 3 2.5V22M9.5 15.5 11 10l-3 1-2 3M11 10l3.5 1 2 3.5 3 .5" /></svg>;
const TargetIcon = () => <svg {...ic}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></svg>;
const InfoIcon = () => <svg {...ic} width={18} height={18}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>;
const Arrow = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
const Check = ({ small = false }: { small?: boolean }) => <svg width={small ? 11 : 20} height={small ? 11 : 20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={small ? 4 : 3} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg>;

