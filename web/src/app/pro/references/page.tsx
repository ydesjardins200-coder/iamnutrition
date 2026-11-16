"use client";

import { useState } from "react";
import { Card, ICONS, Ico, PageHead } from "@/components/app/ui";
import { DAILY_INTAKES, FIBRE_INTAKES, GI_HIGH, GI_LOW, KCAL_PER_GRAM, MEASURES, OUNCES, SUBSTITUTES } from "@/lib/references";

const TABS = [["ig", "Index glycémique"], ["mesures", "Mesures"], ["substituts", "Substituts de protéines"], ["apports", "Apports recommandés"]] as const;
type Tab = (typeof TABS)[number][0];
const n = (v: number | null) => (v === null ? "—" : new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 2 }).format(v));
const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Reference tables of the method (Dominic's Excel), searchable and printable. */
export default function ReferencesPage() {
  const [tab, setTab] = useState<Tab>("ig");
  const [q, setQ] = useState("");
  const match = (label: string) => !q.trim() || norm(label).includes(norm(q.trim()));

  return (
    <>
      <PageHead title="Références" sub="Les tableaux de ta méthode, à portée de main pendant tes rencontres."
        action={<button type="button" onClick={() => window.print()} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5 print:hidden"><Ico d={ICONS.print} size={18} />Imprimer</button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
          <div role="tablist" aria-label="Tableaux" className="flex min-w-max gap-1 rounded-2xl bg-white/80 p-1">
            {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${tab === k ? "bg-spruce text-white" : "text-spruce/65"}`}>{l}</button>)}
          </div>
        </div>
        {tab !== "mesures" && (
          <label className="relative w-full max-w-xs">
            <span className="sr-only">Filtrer</span>
            <Ico d={ICONS.search} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-spruce/45" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer…" className="h-11 w-full rounded-xl border border-spruce/15 bg-white pl-10 pr-3 outline-none focus:border-leaf" />
          </label>
        )}
      </div>

      {tab === "ig" && (
        <>
          <p className="mb-3 text-sm text-spruce/65">Index glycémique des aliments (glucose = 100). Plus l&apos;index est bas, plus la glycémie monte lentement.</p>
          <div className="grid gap-4 md:grid-cols-2">
            {([["Index glycémique élevé", GI_HIGH, "#e9a23b"], ["Index glycémique bas", GI_LOW, "#3e8e41"]] as const).map(([title, rows, color]) => (
              <Card key={title} className="!p-0">
                <h2 className="flex items-center gap-2 px-5 pb-2 pt-4 font-display text-lg font-bold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />{title}</h2>
                <Table head={["Aliment", "IG"]} rows={rows.filter(([l]) => match(l)).map(([l, v]) => [l, n(v)])} />
              </Card>
            ))}
          </div>
        </>
      )}

      {tab === "mesures" && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="!p-0"><h2 className="px-5 pb-2 pt-4 font-display text-lg font-bold">Mesures de cuisine</h2><Table head={["Mesure", "ml", "g"]} rows={MEASURES.map(([l, ml, g]) => [l, n(ml), n(g)])} /></Card>
          <div className="space-y-4">
            <Card className="!p-0"><h2 className="px-5 pb-2 pt-4 font-display text-lg font-bold">Onces en grammes</h2><Table head={["Poids", "g"]} rows={OUNCES.map(([l, g]) => [l, n(g)])} /></Card>
            <Card className="!p-0"><h2 className="px-5 pb-2 pt-4 font-display text-lg font-bold">Énergie par gramme</h2><Table head={["Macronutriment", "kcal"]} rows={KCAL_PER_GRAM.map(([l, v]) => [l, n(v)])} /><p className="px-5 pb-4 text-xs text-spruce/55">Valeurs de la méthode. La valeur usuelle pour l&apos;alcool est de 7 kcal par gramme.</p></Card>
          </div>
        </div>
      )}

      {tab === "substituts" && (
        <Card className="!p-0">
          <h2 className="px-5 pb-2 pt-4 font-display text-lg font-bold">Substituts de protéines <span className="font-sans text-sm font-normal text-spruce/55">(grammes pour 100 g)</span></h2>
          <Table compact head={["Aliment", "Prot.", "Lip.", "Gluc."]} rows={SUBSTITUTES.filter(([l]) => match(l)).map(([l, p, f, c]) => [l, n(p), n(f), n(c)])} />
        </Card>
      )}

      {tab === "apports" && (
        <div className="grid gap-4 md:grid-cols-[1.4fr_1fr] md:items-start">
          <Card className="!p-0">
            <h2 className="px-5 pb-2 pt-4 font-display text-lg font-bold">Apport journalier recommandé</h2>
            <Table head={["Nutriment", "Apport"]} rows={DAILY_INTAKES.filter(([l]) => match(l)).map(([l, v]) => [l, v])} />
            <p className="px-5 pb-4 text-xs text-spruce/55">Valeurs de référence de la méthode (normes européennes). Elles peuvent différer des apports nutritionnels de référence de Santé Canada.</p>
          </Card>
          <Card className="!p-0"><h2 className="px-5 pb-2 pt-4 font-display text-lg font-bold">Fibres</h2><Table head={["Groupe", "Par jour"]} rows={FIBRE_INTAKES.map(([l, v]) => [l, v])} /></Card>
        </div>
      )}
    </>
  );
}

/** Fits the card on a phone: tighter cells when there are many columns ("compact"), and a horizontal scroll as a last resort. */
function Table({ head, rows, compact = false }: { head: string[]; rows: string[][]; compact?: boolean }) {
  if (rows.length === 0) return <p className="border-t border-spruce/[0.07] px-5 py-4 text-sm text-spruce/55">Aucun résultat.</p>;
  const cell = (i: number) => (compact ? (i === 0 ? "pl-4 pr-2 sm:px-5" : i === head.length - 1 ? "pl-2 pr-4 sm:px-5" : "px-2 sm:px-5") : "px-5");
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-t border-spruce/[0.07] text-sm">
        <thead><tr className="text-left text-xs uppercase tracking-wide text-spruce/55">{head.map((h, i) => <th key={h} scope="col" className={`${cell(i)} py-2 font-semibold ${i ? "whitespace-nowrap text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-spruce/[0.06]">
              {r.map((c, i) => i === 0 ? <th key={i} scope="row" className={`${cell(i)} py-2.5 text-left font-medium`}>{c}</th> : <td key={i} className={`${cell(i)} py-2.5 text-right tabular-nums`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
