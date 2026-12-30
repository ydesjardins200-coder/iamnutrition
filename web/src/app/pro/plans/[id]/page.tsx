"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { PlanEditor } from "@/components/app/PlanEditor";
import { Card, ErrorNote, ICONS, Ico, Sheet, Spinner, nf0 } from "@/components/app/ui";
import { SharePanel } from "@/components/pro/ProPlans";
import { Editable } from "@/components/pro/ProTraining";
import { WorkoutPlanEditor } from "@/components/training/WorkoutPlanEditor";
import { ApiError, planApi, type MealPlan } from "@/lib/api";
import { proPlansApi, type ProPlan, type WorkoutPlan } from "@/lib/training";

const MEALS = planApi("/pro/plan-content/meals");
type Side = "exercice" | "nutrition";

/** One of the pro's plans: its name, the word sent with it, and its one or two sides. */
export default function ProPlanPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [plan, setPlan] = useState<ProPlan | null>(null);
  const [week, setWeek] = useState<WorkoutPlan | null>(null);
  const [meals, setMeals] = useState<MealPlan | null>(null);
  const [side, setSide] = useState<Side | null>(null);
  const [sharing, setSharing] = useState(false);
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  const content = useCallback(async (p: ProPlan) => {
    const [w, m] = await Promise.all([p.workoutPlanId ? proPlansApi.week(p.workoutPlanId) : null, p.mealPlanId ? MEALS.get(p.mealPlanId) : null]);
    setWeek(w); setMeals(m); setPlan(p);
  }, []);
  useEffect(() => { proPlansApi.get(id).then(content).catch(() => setMissing(true)); }, [id, content]);

  async function run(p: () => Promise<ProPlan>, after?: (p: ProPlan) => Promise<void> | void) {
    setError(null);
    try { const r = await p(); if (after) await after(r); else setPlan(r); } catch (e) { setError(e instanceof ApiError ? e.message : "Impossible d'enregistrer. Réessaie."); }
  }
  async function remove() {
    if (!armed) { setArmed(true); return; }
    try { await proPlansApi.remove(id); router.replace("/pro/plans"); } catch { setError("Impossible de supprimer le plan."); }
  }

  const back = <Link href="/pro/plans" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Mes plans</Link>;
  if (missing) return <>{back}<ErrorNote>Plan introuvable.</ErrorNote></>;
  if (!plan) return <Spinner />;
  const at: Side = side ?? (plan.workoutPlanId ? "exercice" : "nutrition");
  const has = at === "exercice" ? !!plan.workoutPlanId : !!plan.mealPlanId;
  return (
    <>
      {back}
      <h1 className="sr-only">{plan.name}</h1>
      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <Editable label="Nom du plan" value={plan.name} max={150} big onSave={(v) => v.trim() && run(() => proPlansApi.update(id, { name: v.trim() }))} />
          {/* The sizes shown when sharing come from the server: read again after the edits. */}
          <button type="button" onClick={() => run(() => proPlansApi.get(id), (p) => { setPlan(p); setSharing(true); })} className="btn-primary min-h-12 !px-6">Partager</button>
        </div>
        <div className="mt-3"><Editable label="Ton mot, envoyé avec le plan" value={plan.notes ?? ""} max={600} placeholder="Ex. on commence doucement. Arrête si quelque chose fait mal." onSave={(v) => run(() => proPlansApi.update(id, { notes: v.trim() }))} /></div>
        {plan.sharedWith.length > 0 && <p className="mt-3 text-sm text-spruce/70">Partagé avec {plan.sharedWith.map((c) => c.name).join(", ")}. Ce que tu changes ici ne change pas leurs copies.</p>}
      </Card>
      {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
      <div role="group" aria-label="Volets du plan" className="my-5 flex gap-1.5">
        {([["exercice", "Exercice"], ["nutrition", "Nutrition"]] as [Side, string][]).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={at === k} onClick={() => setSide(k)}
            className={`min-h-11 rounded-full px-5 text-sm font-semibold ${at === k ? (k === "exercice" ? "bg-[#1d4f7a] text-white" : "bg-spruce text-white") : "bg-white ring-1 ring-spruce/12"}`}>{l}</button>
        ))}
      </div>
      {!has ? (
        <Card className="text-center">
          <p className="font-display text-xl font-bold">Ce plan n&apos;a pas de volet {at === "exercice" ? "exercice" : "nutrition"}</p>
          <button type="button" onClick={() => run(() => proPlansApi.addSide(id, { nutrition: at === "nutrition", training: at === "exercice" }), content)} className="btn-primary mt-4 min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />L&apos;ajouter</button>
        </Card>
      ) : at === "exercice" ? week && <Card><WorkoutPlanEditor key={week.id} plan={week} setPlan={setWeek} rows={proPlansApi.rows} loads="Imperial" /></Card>
        : meals && <PlanEditor key={meals.id} plan={{ ...meals, name: plan.name }} setPlan={setMeals} p={MEALS} journal={false} onDeleted={() => {}} aside={(d) => (
          <Card>
            <h2 className="font-display text-lg font-bold">Macros du jour</h2>
            <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-sm">
              {([["Protéines", d.totals.proteinG], ["Glucides", d.totals.carbG], ["Lipides", d.totals.fatG]] as const).map(([l, v]) => <div key={l} className="contents"><dt className="text-spruce/65">{l}</dt><dd className="text-right font-semibold tabular-nums">{nf0.format(v)} g</dd></div>)}
            </dl>
            <p className="mt-3 text-xs text-spruce/60">Les quantités sont copiées telles quelles. Dans le dossier d&apos;un client, tu les compares à ses cibles.</p>
          </Card>)} />}
      <button type="button" onClick={remove} className={`mt-6 min-h-11 rounded-full px-5 text-sm font-semibold ${armed ? "bg-[#a3321f] text-white" : "text-[#a3321f] ring-1 ring-[#e7b4ac]"}`}>{armed ? "Confirmer : supprimer ce plan" : "Supprimer ce plan"}</button>
      {armed && <p className="mt-2 text-sm text-spruce/70">Tes clients gardent leur copie.</p>}
      <Sheet open={sharing} onClose={() => setSharing(false)} title={`Partager « ${plan.name} »`}>{sharing && <SharePanel plan={plan} onShared={setPlan} />}</Sheet>
    </>
  );
}
