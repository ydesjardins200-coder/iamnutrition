"use client";

import { PlanCover } from "@/components/training/TrainingVisual";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { LockedProPlan, TRAINING_HREF, trainingSize } from "@/components/app/ProPlans";
import { ErrorNote, ICONS, Ico, PageHead, Spinner } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { WorkoutPlanEditor } from "@/components/training/WorkoutPlanEditor";
import { ApiError, api, type UnitSystem } from "@/lib/api";
import { todayISO } from "@/lib/day";
import { dayIndexOf, sharedTrainingApi, trainingApi, type SharedTraining, type WorkoutPlan } from "@/lib/training";

/** The training plan a linked pro prepared: read it, and follow it in "Ma journée". Only the pro changes it. */
function Shared() {
  const { me } = useMe();
  const wanted = useSearchParams().get("id");
  const [list, setList] = useState<SharedTraining[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [unit, setUnit] = useState<UnitSystem>("Imperial");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    sharedTrainingApi.list().then(setList).catch(() => { setList([]); setError("Impossible de charger ton plan. Réessaie dans un instant."); });
    api.getProfile().then((p) => setUnit(p.unitSystem ?? "Imperial")).catch(() => {});
  }, []);
  const cur = list?.find((p) => p.id === (picked ?? wanted)) ?? list?.find((p) => p.followed) ?? list?.[0];
  const id = cur?.id, locked = cur?.locked;
  useEffect(() => {
    if (!id || locked) return;
    setPlan(null);
    sharedTrainingApi.get(id).then(setPlan).catch(() => setError("Impossible de charger ton plan. Réessaie dans un instant."));
  }, [id, locked]);
  if (!me.hasProfile) return <Welcome />;

  async function toggle() {
    if (!plan) return;
    setError(null);
    try {
      if (plan.followed) await trainingApi.unfollow(); else await sharedTrainingApi.follow(plan.id);
      setPlan({ ...plan, followed: !plan.followed });
    } catch (e) { setError(e instanceof ApiError ? e.message : "Impossible de changer le plan suivi."); }
  }

  const back = <Link href="/app/entrainement" className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#1d4f7a]"><Ico d={ICONS.chevL} size={16} />Entraînement</Link>;
  if (!list) return <Spinner />;
  if (!cur) return <>{back}<PageHead title="Plan de ton professionnel" sub={error ?? "Aucun plan pour l'instant. Quand ton professionnel t'en envoie un, il apparaît ici."} /></>;
  if (cur.locked) return <>{back}<PlanCover plan={cur} /><LockedProPlan name={cur.name} proName={cur.proName} size={trainingSize(cur)} notes={cur.notes} back={TRAINING_HREF(cur.id)}
    what={`Tes séances du jour, la séance guidée, et les ajustements de ${cur.proName} dès qu'ils sont faits.`} /></>;
  return (
    <>
      {back}
      <PlanCover plan={cur} />
      <PageHead title={cur.name} sub={<>Préparé par <b className="text-spruce">{cur.proName}</b></>}
        action={list.length > 1 ? (
          <select aria-label="Choisir un plan" value={cur.id} onChange={(e) => setPicked(e.target.value)} className="h-11 max-w-full rounded-xl border border-spruce/15 bg-white px-3 font-semibold">
            {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>) : undefined} />
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {!plan ? (!error && <Spinner />) : (
        <>
          {plan.notes && <p className="mb-4 rounded-2xl bg-[#e3f0fa] px-4 py-3 text-[#143a5c]"><b>Son mot :</b> {plan.notes}</p>}
          <button type="button" onClick={toggle} aria-pressed={plan.followed}
            className={`mb-5 inline-flex min-h-12 items-center gap-2 rounded-full px-5 font-semibold ${plan.followed ? "bg-white text-spruce ring-1 ring-spruce/15" : "bg-[#1d4f7a] text-white"}`}>
            <Ico d={ICONS.check} size={17} />{plan.followed ? "Suivi dans ma journée" : "Suivre ce plan"}
          </button>
          <WorkoutPlanEditor key={plan.id} plan={plan} readOnly unit={unit} initialDay={dayIndexOf(todayISO())} />
        </>
      )}
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<Spinner />}><Shared /></Suspense>;
}
