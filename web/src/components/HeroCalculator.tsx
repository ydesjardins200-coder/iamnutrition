"use client";

import { useEffect, useRef, useState } from "react";
import { api, type ActivityLevel, type NutritionTargets, type Sex } from "@/lib/api";
import { MACRO_COLORS, MacroPlate } from "./MacroPlate";

const LEVELS: { id: ActivityLevel; label: string }[] = [
  { id: "Sedentary", label: "Sédentaire" },
  { id: "LightlyActive", label: "Peu actif" },
  { id: "Active", label: "Actif" },
  { id: "VeryActive", label: "Très actif" },
];

// Shown until the API answers (or if it is unreachable): man, 35 years, 180 lb, 5'10", sedentary.
const EXAMPLE = { targetKcal: 2109, proteinG: 122, carbG: 290, fatG: 64 };

/** Live calculator (hero card): every change recalculates through the API, debounced. */
export function HeroCalculator() {
  const [sex, setSex] = useState<Sex>("F");
  const [age, setAge] = useState(32);
  const [lb, setLb] = useState(150);
  const [feet, setFeet] = useState(5);
  const [inches, setInches] = useState(6);
  const [level, setLevel] = useState<ActivityLevel>("LightlyActive");
  const [t, setT] = useState<NutritionTargets | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const id = ++seq.current;
    const valid = age >= 14 && age <= 100 && lb >= 60 && lb <= 700 && feet >= 3 && feet <= 8 && inches >= 0 && inches < 12;
    if (!valid) return;
    const timer = setTimeout(async () => {
      try {
        const r = await api.calc({ age, sex, activityLevel: level, goal: "Maintain", weightLb: lb, heightFeet: feet, heightInches: inches });
        if (id === seq.current) setT(r);
      } catch { /* API unreachable: the example stays displayed */ }
    }, 350);
    return () => clearTimeout(timer);
  }, [sex, age, lb, feet, inches, level]);

  const v = t ? { targetKcal: t.targetKcal, proteinG: t.proteinRefG, carbG: t.carbG.mid, fatG: t.fatG.mid } : EXAMPLE;
  const nf = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 });
  const num = (set: (n: number) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(Number(e.target.value));

  return (
    <div className="rounded-3xl bg-surface/95 p-5 shadow-[0_24px_60px_-20px_rgba(18,55,42,0.35)] ring-1 ring-line backdrop-blur sm:p-6">
      <h2 className="font-display text-lg font-bold">Calcule tes besoins maintenant</h2>
      <form className="mt-4 flex flex-col gap-2.5 text-sm" onSubmit={(e) => e.preventDefault()} aria-label="Calculateur rapide">
        <div className="grid grid-cols-2 rounded-xl bg-paper p-1" role="radiogroup" aria-label="Sexe">
          {(["F", "M"] as Sex[]).map((s) => (
            <button key={s} type="button" role="radio" aria-checked={sex === s} onClick={() => setSex(s)}
              className={`rounded-lg py-1.5 font-semibold transition-colors ${sex === s ? "bg-leaf text-white" : "text-muted hover:text-spruce"}`}>
              {s === "F" ? "Femme" : "Homme"}
            </button>
          ))}
        </div>
        <Row label="Âge"><Input value={age} onChange={num(setAge)} min={14} max={100} suffix="ans" label="Âge en années" /></Row>
        <Row label="Poids (lb)"><Input value={lb} onChange={num(setLb)} min={60} max={700} suffix="lb" label="Poids en livres" /></Row>
        <Row label="Taille">
          <div className="flex gap-1.5">
            <Input value={feet} onChange={num(setFeet)} min={3} max={8} suffix="pi" label="Taille, pieds" />
            <Input value={inches} onChange={num(setInches)} min={0} max={11} suffix="po" label="Taille, pouces" />
          </div>
        </Row>
        <Row label="Activité">
          <select value={level} onChange={(e) => setLevel(e.target.value as ActivityLevel)} aria-label="Niveau d'activité"
            className="w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 outline-none focus:border-leaf">
            {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </Row>
      </form>

      <div className="mt-4 flex justify-center">
        <MacroPlate proteinG={v.proteinG} carbG={v.carbG} fatG={v.fatG} size={150} stroke={16}>
          <span className="font-display text-3xl font-extrabold tabular-nums" aria-live="polite">{nf.format(v.targetKcal)}</span>
          <span className="text-[11px] leading-tight text-muted">calories<br />par jour</span>
        </MacroPlate>
      </div>
      <dl className="mt-4 grid grid-cols-3 text-center">
        {[["Protéines", v.proteinG, MACRO_COLORS.protein], ["Glucides", v.carbG, MACRO_COLORS.carb], ["Lipides", v.fatG, MACRO_COLORS.fat]].map(([label, g, color]) => (
          <div key={label as string}>
            <dd className="font-display text-xl font-bold tabular-nums" style={{ color: color as string }}>{Math.round(g as number)} g</dd>
            <dt className="text-xs text-muted">{label}</dt>
          </div>
        ))}
      </dl>
      {!t && <p className="mt-3 text-center text-[11px] text-muted">Exemple : homme de 35 ans, 180 lb, 5 pi 10 po</p>}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-center gap-2">
      <span className="font-medium">{label}</span>
      {children}
    </div>
  );
}

function Input({ value, onChange, min, max, suffix, label }:
  { value: number; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; min: number; max: number; suffix: string; label: string }) {
  return (
    <label className="flex w-full items-center rounded-lg border border-line bg-surface pr-2.5 focus-within:border-leaf">
      <input type="number" inputMode="numeric" value={value} min={min} max={max} onChange={onChange} aria-label={label}
        className="w-full min-w-0 bg-transparent px-2.5 py-1.5 text-right tabular-nums outline-none" />
      <span className="text-muted">{suffix}</span>
    </label>
  );
}
