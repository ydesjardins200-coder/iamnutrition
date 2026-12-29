"use client";

import { useMemo, useState } from "react";
import { nf0 } from "../hero/shared";
import { BrandPhone } from "../phone/BrandPhone";

/**
 * Food journal demo: search (accent-insensitive) + add + totals updated live.
 * Foods and values: real excerpt of the app's database (aliments_dom.csv, Canadian Nutrient File).
 * Nothing is saved.
 */
type F = { n: string; s: string; k: number; p: number; c: number; l: number };
export const FOODS: F[] = [
  { n: "Saumon de l'Atlantique, au four", s: "75 g", k: 155, p: 17, c: 0, l: 9 },
  { n: "Quinoa, cuit", s: "125 ml", k: 70, p: 2, c: 13, l: 1 },
  { n: "Brocoli, bouilli", s: "125 ml", k: 29, p: 2, c: 6, l: 0 },
  { n: "Poulet, poitrine, rôtie", s: "75 g", k: 119, p: 25, c: 0, l: 2 },
  { n: "Riz brun, cuit", s: "125 ml", k: 115, p: 3, c: 24, l: 1 },
  { n: "Yogourt grec, nature, 2 %", s: "175 ml", k: 115, p: 16, c: 5, l: 3.5 },
  { n: "Gruau, gros flocons", s: "175 ml", k: 99, p: 4, c: 17, l: 2 },
  { n: "Bleuets crus", s: "125 ml", k: 44, p: 1, c: 11, l: 0 },
  { n: "Banane", s: "1 unité", k: 105, p: 1, c: 27, l: 0 },
  { n: "Pomme avec pelure", s: "1 unité", k: 72, p: 0, c: 19, l: 0 },
  { n: "Oeuf cuit dur", s: "1 unité", k: 78, p: 6, c: 1, l: 5 },
  { n: "Amandes séchées", s: "60 ml", k: 208, p: 8, c: 7, l: 18 },
  { n: "Beurre d'arachide naturel", s: "30 ml", k: 184, p: 7, c: 7, l: 16 },
];
const norm = (x: string) => x.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function JournalDemo({ meal, setMeal }: { meal: F[]; setMeal: React.Dispatch<React.SetStateAction<F[]>> }) {
  const [q, setQ] = useState("");

  const results = useMemo(() => (q.trim() ? FOODS.filter((f) => norm(f.n).includes(norm(q.trim()))) : FOODS.slice(2, 7)), [q]);
  const t = meal.reduce((a, f) => ({ k: a.k + f.k, p: a.p + f.p, c: a.c + f.c, l: a.l + f.l }), { k: 0, p: 0, c: 0, l: 0 });

  return (
    <BrandPhone title="Ajouter un aliment" subtitle="Dîner · données d'exemple" tab="today">
      <label className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2 ring-2 ring-leaf/30 focus-within:ring-leaf">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <span className="sr-only">Rechercher un aliment</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Essaie « poulet » ou « bleuets »" className="min-w-0 w-full bg-transparent text-[12px] outline-none placeholder:text-spruce/70" />
      </label>
      <div className="flex min-h-0 flex-col gap-1.5 overflow-hidden">
        {results.length === 0 && <p className="px-1 text-[11px] text-spruce/70">Aucun résultat dans cet aperçu. L&apos;app en compte plus de 1 100.</p>}
        {results.slice(0, 4).map((f) => (
          <div key={f.n} className="flex items-center justify-between rounded-xl bg-white px-3 py-1.5 ring-1 ring-spruce/5">
            <div className="min-w-0"><div className="truncate font-medium">{f.n}</div><div className="text-[9px] text-spruce/70">{f.s} · {f.k} kcal</div></div>
            <button type="button" onClick={() => setMeal((m) => [...m, f])} aria-label={`Ajouter ${f.n}`}
              className="ml-2 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-sprout text-leaf transition hover:bg-leaf hover:text-white active:scale-95">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
            </button>
          </div>
        ))}
      </div>
      <div className="mt-auto rounded-2xl bg-spruce p-3 text-white">
        <div className="flex items-baseline justify-between">
          <span className="text-[10px] text-sprout/80">Ton dîner · {meal.length} aliment{meal.length > 1 ? "s" : ""}</span>
          <button type="button" onClick={() => setMeal([])} className="-my-3 -mr-3 px-4 py-3.5 text-[11px] text-sprout/80 underline hover:text-white">Vider</button>
        </div>
        <div key={meal.length} className="fx-pop font-display text-xl font-bold tabular-nums">{nf0.format(t.k)} kcal</div>
        <div className="mt-1.5 grid grid-cols-3 gap-1 text-[9px] text-white/80">
          <span>P {nf0.format(t.p)} g</span><span>G {nf0.format(t.c)} g</span><span>L {nf0.format(t.l)} g</span>
        </div>
      </div>
    </BrandPhone>
  );
}
