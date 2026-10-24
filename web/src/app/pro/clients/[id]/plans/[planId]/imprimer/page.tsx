"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DAYS } from "@/components/app/PlanEditor";
import { GROUP } from "@/components/app/FoodPicker";
import { MEAL_LABEL, Spinner, nf0, nf1 } from "@/components/app/ui";
import { proApi, type Client, type GroceryGroup, type MealPlan, type NutrientTotals, type PlanSlot } from "@/lib/api";
import { unitLabel } from "@/lib/format";

/**
 * Print layout of a client's meal plan (browser "Save as PDF").
 * One page per day for a weekly plan, then the grocery list.
 */
export default function PrintPlan() {
  const { id, planId } = useParams<{ id: string; planId: string }>();
  const P = useMemo(() => proApi.plans(id), [id]);
  const [client, setClient] = useState<Client | null>(null);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [grocery, setGrocery] = useState<GroceryGroup[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    Promise.all([proApi.client(id), P.get(planId), P.grocery(planId)])
      .then(([c, p, g]) => { setClient(c); setPlan(p); setGrocery(g); })
      .catch(() => setError(true));
  }, [id, planId, P]);
  useEffect(() => {
    if (!plan) return;
    document.title = `Plan de repas - ${client?.firstName ?? ""} ${client?.lastName ?? ""}`.trim();
    const t = setTimeout(() => window.print(), 600);
    return () => clearTimeout(t);
  }, [plan, client]);

  if (error) return <p>Plan introuvable.</p>;
  if (!plan || !client || !grocery) return <Spinner />;
  const t = plan.targets;
  const weekly = plan.kind === "Weekly";
  // Only days with at least one food (an empty day would print a blank page).
  const filled = plan.days.filter((d) => d.meals.some((m) => [...m.slots, ...m.snacks].some((x) => x.food)));
  const days = filled.length ? filled : plan.days.slice(0, 1);

  return (
    <div className="print-plan mx-auto w-full max-w-[820px] bg-white p-6 text-[13px] text-spruce print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sprout/50 p-4 print:hidden">
        <p className="text-sm">Choisis « Enregistrer en PDF » comme imprimante pour obtenir le fichier.</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => window.print()} className="btn-primary min-h-11 !px-5">Imprimer ou enregistrer en PDF</button>
          <Link href={`/pro/clients/${id}?onglet=plans`} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5">Retour au dossier</Link>
        </div>
      </div>

      {days.map((d) => (
        <section key={d.dayIndex} className="print-page">
          <header className="mb-4 flex items-end justify-between border-b-2 border-spruce pb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-leaf">I AM NUTRITION · Plan alimentaire</p>
              <h1 className="font-display text-2xl font-extrabold">{client.firstName} {client.lastName}</h1>
              <p className="text-spruce/70">{plan.name}{weekly ? ` · ${DAYS[d.dayIndex]}` : ""}</p>
            </div>
            {t && <p className="text-right text-xs text-spruce/70">Cible : <b className="text-spruce">{nf0.format(t.targetKcal)} kcal</b><br />P {nf0.format(t.proteinRefG)} g · G {nf0.format(t.carbG.mid)} g · L {nf0.format(t.fatG.mid)} g</p>}
          </header>
          {d.meals.map((m) => (
            <div key={m.meal} className="mb-4 break-inside-avoid">
              <h2 className="mb-1 font-display text-base font-bold">{MEAL_LABEL[m.meal]} <span className="font-sans text-xs font-normal text-spruce/60">· {nf0.format(m.totals.kcal)} kcal</span></h2>
              <Rows slots={[...m.slots, ...m.snacks.map((s) => ({ ...s, snack: true }))]} />
            </div>
          ))}
          <Totals totals={d.totals} target={t ? { kcal: t.targetKcal, p: t.proteinRefG, c: t.carbG.mid, f: t.fatG.mid } : null} />
          {plan.notes && d.dayIndex === days[0].dayIndex && <p className="mt-4 whitespace-pre-wrap rounded-xl bg-spruce/[0.04] p-3 text-xs"><b>Notes : </b>{plan.notes}</p>}
        </section>
      ))}

      <section className="print-page">
        <h2 className="mb-3 border-b-2 border-spruce pb-2 font-display text-xl font-bold">Liste d&apos;épicerie · {client.firstName}</h2>
        <div className="grid grid-cols-3 gap-4">
          {grocery.map((g) => (
            <div key={g.group}>
              <h3 className="mb-1 font-bold">{GROUP[g.group]}</h3>
              <ul className="space-y-1">
                {g.items.map((i) => <li key={i.food.id} className="flex gap-2"><span className="mt-1 h-3 w-3 shrink-0 rounded-sm border border-spruce/40" /><span className="flex-1">{i.food.name}</span><span className="tabular-nums text-spruce/70">{nf1.format(i.totalQuantity)} {unitLabel[i.food.unit]}</span></li>)}
                {g.items.length === 0 && <li className="text-spruce/50">—</li>}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-8 text-[10px] text-spruce/50">Valeurs nutritives : Fichier canadien sur les éléments nutritifs, Santé Canada. Ce plan ne remplace pas l&apos;avis d&apos;un professionnel de la santé.</p>
      </section>
    </div>
  );
}

function Rows({ slots }: { slots: (PlanSlot & { snack?: boolean })[] }) {
  const filled = slots.filter((s) => s.food);
  if (filled.length === 0) return <p className="text-xs text-spruce/50">—</p>;
  return (
    <table className="w-full border-collapse">
      <thead><tr className="text-left text-[10px] uppercase tracking-wide text-spruce/55"><th className="py-1 font-semibold">Aliment</th><th className="w-20 font-semibold">Quantité</th><th className="w-12 text-right font-semibold">kcal</th><th className="w-12 text-right font-semibold">P</th><th className="w-12 text-right font-semibold">G</th><th className="w-12 text-right font-semibold">L</th></tr></thead>
      <tbody>
        {filled.map((s, i) => (
          <tr key={i} className="border-t border-spruce/10">
            <td className="py-1">{s.food!.name}{s.snack && <span className="ml-1 text-[10px] text-spruce/55">(collation)</span>}</td>
            <td>{nf1.format(s.quantity ?? 0)} {unitLabel[s.food!.unit]}</td>
            <td className="text-right tabular-nums">{nf0.format(s.nutrients?.kcal ?? 0)}</td>
            <td className="text-right tabular-nums">{nf0.format(s.nutrients?.proteinG ?? 0)}</td>
            <td className="text-right tabular-nums">{nf0.format(s.nutrients?.carbG ?? 0)}</td>
            <td className="text-right tabular-nums">{nf0.format(s.nutrients?.fatG ?? 0)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Totals({ totals, target }: { totals: NutrientTotals; target: { kcal: number; p: number; c: number; f: number } | null }) {
  const cells: [string, number, number | undefined, string][] = [["Calories", totals.kcal, target?.kcal, "kcal"], ["Protéines", totals.proteinG, target?.p, "g"], ["Glucides", totals.carbG, target?.c, "g"], ["Lipides", totals.fatG, target?.f, "g"]];
  return (
    <div className="mt-2 grid grid-cols-4 gap-2 rounded-xl bg-spruce p-3 text-center text-white break-inside-avoid">
      {cells.map(([l, v, tg, u]) => <div key={l}><div className="font-display text-base font-bold tabular-nums">{nf0.format(v)}{tg ? ` / ${nf0.format(tg)}` : ""} {u}</div><div className="text-[10px] text-white/70">{l} de la journée</div></div>)}
    </div>
  );
}
