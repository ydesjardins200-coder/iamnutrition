"use client";

import { useEffect, useState } from "react";
import { api, type Food, type NutrientTotals } from "@/lib/api";
import { grams, kcal, num1, unitLabel } from "@/lib/format";

interface Line { food: Food; quantity: number }

const GROUP_LABEL = { Protein: "Protéines", Carb: "Glucides", Fat: "Lipides" } as const;

/** Phase 0: search + totals for a meal. Daily logging arrives in phase 1. */
export default function FoodsPage() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Food[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [totals, setTotals] = useState<NutrientTotals | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) { setResults([]); return; }
    const t = setTimeout(() => api.searchFoods(q).then(setResults).catch(() => setResults([])), 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (lines.length === 0) { setTotals(null); return; }
    api.computeFoods(lines.map((l) => ({ foodId: l.food.id, quantity: l.quantity }))).then(setTotals).catch(() => {});
  }, [lines]);

  const add = (food: Food) => { setLines((ls) => [...ls, { food, quantity: food.portion }]); setQ(""); setResults([]); };

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_320px]">
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold">Mon repas</h1>
        <div className="relative">
          <input className="input" placeholder="Rechercher un aliment (ex. : poulet, riz brun, amandes)" value={q} onChange={(e) => setQ(e.target.value)} />
          {results.length > 0 && (
            <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-80 overflow-auto rounded-xl border border-line bg-surface shadow-lg">
              {results.map((f) => (
                <li key={f.id}>
                  <button className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-sm hover:bg-brand-soft" onClick={() => add(f)}>
                    <span>{f.name}<span className="ml-2 text-xs text-muted">{GROUP_LABEL[f.group]}</span></span>
                    <span className="whitespace-nowrap text-xs text-muted">{num1(f.portion)} {unitLabel[f.unit]} · {kcal(f.kcal)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card flex flex-col divide-y divide-line !p-0">
          {lines.length === 0 && <div className="p-5 text-sm text-muted">Ajoute des aliments pour voir les totaux.</div>}
          {lines.map((l, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 text-sm">{l.food.name}</div>
              <input className="input !w-24" type="number" min={0} step="any" value={l.quantity}
                onChange={(e) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, quantity: Number(e.target.value) } : x)))} />
              <span className="w-14 text-xs text-muted">{unitLabel[l.food.unit]}</span>
              <button className="text-muted hover:text-danger" aria-label="Retirer" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
        </div>
      </div>
      <aside className="card h-fit">
        <div className="mb-3 text-sm font-semibold text-muted">Total</div>
        {[
          ["Calories", totals ? kcal(totals.kcal) : "—"],
          ["Protéines", totals ? grams(totals.proteinG) : "—"],
          ["Glucides", totals ? grams(totals.carbG) : "—"],
          ["Lipides", totals ? grams(totals.fatG) : "—"],
          ["Fibres", totals ? grams(totals.fibreG) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between border-b border-line py-2 text-sm last:border-0">
            <span className="text-muted">{k}</span><span className="font-semibold tabular-nums">{v}</span>
          </div>
        ))}
      </aside>
    </div>
  );
}
