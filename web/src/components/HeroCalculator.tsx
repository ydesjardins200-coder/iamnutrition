"use client";

import { useEffect, useRef, useState } from "react";
import { api, type ActivityLevel, type NutritionTargets, type Sex } from "@/lib/api";
import { MacroLegend, MacroPlate } from "./MacroPlate";

const LEVELS: { id: ActivityLevel; label: string }[] = [
  { id: "Sedentary", label: "Sédentaire" },
  { id: "LightlyActive", label: "Peu actif" },
  { id: "Active", label: "Actif" },
  { id: "VeryActive", label: "Très actif" },
];

// Shown until the API answers (or if it is unreachable): man, 35 years, 180 lb, 5'10", sedentary.
const EXAMPLE = { targetKcal: 2109, proteinG: 122, carbG: 290, fatG: 64, waterL: 2.7 };

/** Live calculator in the hero: every change recalculates through the API (debounced). */
export function HeroCalculator() {
  const [sex, setSex] = useState<Sex>("F");
  const [age, setAge] = useState(34);
  const [lb, setLb] = useState(155);
  const [heightIn, setHeightIn] = useState(65);
  const [level, setLevel] = useState<ActivityLevel>("LightlyActive");
  const [t, setT] = useState<NutritionTargets | null>(null);
  const [offline, setOffline] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const id = ++seq.current;
    const timer = setTimeout(async () => {
      try {
        const r = await api.calc({
          age, sex, activityLevel: level, goal: "Maintain", weightLb: lb,
          heightFeet: Math.floor(heightIn / 12), heightInches: heightIn % 12,
        });
        if (id === seq.current) { setT(r); setOffline(false); }
      } catch {
        if (id === seq.current) setOffline(true);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [sex, age, lb, heightIn, level]);

  const v = t
    ? { targetKcal: t.targetKcal, proteinG: t.proteinRefG, carbG: t.carbG.mid, fatG: t.fatG.mid, waterL: t.waterL }
    : EXAMPLE;
  const nf = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 });

  return (
    <div className="rounded-[28px] bg-spruce-2 p-5 text-white shadow-[0_30px_60px_-20px_rgba(0,0,0,0.45)] ring-1 ring-white/10 sm:p-7">
      <div className="grid items-center gap-6 sm:grid-cols-[1fr_auto]">
        <form className="flex flex-col gap-4 text-sm" onSubmit={(e) => e.preventDefault()} aria-label="Calculateur rapide">
          <div className="inline-flex w-fit rounded-full bg-white/10 p-1" role="radiogroup" aria-label="Sexe">
            {(["F", "M"] as Sex[]).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={sex === s} onClick={() => setSex(s)}
                className={`rounded-full px-4 py-1.5 font-semibold transition-colors ${sex === s ? "bg-sprout text-spruce" : "text-sprout/80 hover:text-white"}`}>
                {s === "F" ? "Femme" : "Homme"}
              </button>
            ))}
          </div>
          <Slider label="Âge" value={age} min={16} max={80} onChange={setAge} display={`${age} ans`} />
          <Slider label="Poids" value={lb} min={90} max={330} onChange={setLb} display={`${lb} lb`} />
          <Slider label="Taille" value={heightIn} min={56} max={80} onChange={setHeightIn}
            display={`${Math.floor(heightIn / 12)} pi ${heightIn % 12} po`} />
          <label className="flex flex-col gap-1.5">
            <span className="text-sprout/80">Activité</span>
            <select value={level} onChange={(e) => setLevel(e.target.value as ActivityLevel)}
              className="rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-white outline-none focus:border-sprout [&>option]:text-spruce">
              {LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </label>
        </form>

        <div className="flex flex-col items-center gap-4">
          <MacroPlate proteinG={v.proteinG} carbG={v.carbG} fatG={v.fatG} size={196} stroke={22} className="text-white">
            <span className="font-display text-4xl font-extrabold tabular-nums" aria-live="polite">{nf.format(v.targetKcal)}</span>
            <span className="text-xs text-sprout/80">calories par jour</span>
          </MacroPlate>
        </div>
      </div>
      <div className="mt-6 border-t border-white/10 pt-5">
        <MacroLegend proteinG={v.proteinG} carbG={v.carbG} fatG={v.fatG} light />
        <p className="mt-4 text-xs text-sprout/70">
          {offline || !t
            ? "Exemple : homme de 35 ans, 180 lb, 5 pi 10 po, sédentaire."
            : `Valeurs moyennes pour maintenir ton poids, et ${new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 1 }).format(v.waterL)} L d'eau par jour.`}
        </p>
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, onChange, display }:
  { label: string; value: number; min: number; max: number; onChange: (n: number) => void; display: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex justify-between"><span className="text-sprout/80">{label}</span><span className="font-semibold tabular-nums">{display}</span></span>
      <input type="range" min={min} max={max} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[var(--sprout)]" />
    </label>
  );
}
