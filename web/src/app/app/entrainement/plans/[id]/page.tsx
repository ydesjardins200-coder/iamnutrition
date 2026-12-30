"use client";

import { PlanCover } from "@/components/training/TrainingVisual";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, Spinner } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { WorkoutPlanEditor } from "@/components/training/WorkoutPlanEditor";
import { ApiError } from "@/lib/api";
import { todayISO } from "@/lib/day";
import { dayIndexOf, trainingApi, type WorkoutPlan } from "@/lib/training";

/** One of my training plans: rename, follow it in "Ma journée", edit day by day. */
export default function TrainingPlanPage() {
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const router = useRouter();
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!me.hasProfile) return;
    trainingApi.plan(id).then((p) => { setPlan(p); setName(p.name); })
      .catch((e) => setError(e instanceof ApiError && e.status === 403 ? "Tes propres plans d'entraînement font partie de Premium." : "Plan introuvable."));
  }, [id, me.hasProfile]);
  if (!me.hasProfile) return <Welcome />;

  async function rename() {
    if (!plan || !name.trim() || name.trim() === plan.name) { setName(plan?.name ?? ""); return; }
    try { setPlan(await trainingApi.updatePlan(plan.id, { name: name.trim() })); } catch (e) { setError(e instanceof ApiError ? e.message : "Nom invalide."); }
  }
  async function toggleFollow() {
    if (!plan) return;
    try {
      if (plan.followed) await trainingApi.unfollow(); else await trainingApi.follow(plan.id);
      setPlan({ ...plan, followed: !plan.followed });
    } catch { setError("Impossible de changer le plan suivi."); }
  }
  async function remove() {
    if (!plan || !confirm(`Supprimer « ${plan.name} »? Ce que tu as déjà noté reste dans ta journée.`)) return;
    try { await trainingApi.removePlan(plan.id); router.push("/app/entrainement?vue=plans"); } catch { setError("Impossible de supprimer le plan."); }
  }

  return (
    <>
      <Link href="/app/entrainement?vue=plans" className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#1d4f7a]"><Ico d={ICONS.chevL} size={16} />Mes plans</Link>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {!plan ? (!error && <Spinner />) : (
        <>
          <PlanCover plan={plan} />
          <h1 className="sr-only">{plan.name}</h1>
          <label className="block">
            <span className="sr-only">Nom du plan</span>
            <input value={name} maxLength={150} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="w-full rounded-xl bg-transparent font-display text-[2rem] font-bold leading-tight outline-none focus:bg-white focus:px-2" />
          </label>
          <div className="mb-5 mt-2 flex flex-wrap items-center gap-2">
            <button type="button" onClick={toggleFollow} aria-pressed={plan.followed}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ${plan.followed ? "bg-[#1d4f7a] text-white" : "bg-white text-spruce ring-1 ring-spruce/10"}`}>
              <Ico d={ICONS.check} size={16} />{plan.followed ? "Suivi dans ma journée" : "Suivre ce plan"}
            </button>
            <button type="button" onClick={remove} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold text-[#a3321f] hover:bg-[#fbeceb]"><Ico d={ICONS.trash} size={16} />Supprimer</button>
          </div>
          {plan.notes && <p className="mb-4 rounded-2xl bg-white/70 px-4 py-3 text-sm text-spruce/75 ring-1 ring-spruce/[0.06]">{plan.notes}</p>}
          <WorkoutPlanEditor plan={plan} setPlan={setPlan} rows={trainingApi.rows} initialDay={dayIndexOf(todayISO())} />
        </>
      )}
    </>
  );
}
