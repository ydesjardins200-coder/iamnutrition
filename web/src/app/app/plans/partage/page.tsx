"use client";

import { ConsultationWeek } from "@/components/app/ConsultationWeek";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { LockedProPlan, mealSize } from "@/components/app/ProPlans";
import { PlanEditor } from "@/components/app/PlanEditor";
import { ErrorNote, ICONS, Ico, PageHead, Spinner } from "@/components/app/ui";
import { assistApi, linkApi, sharedPlanApi, type MealPlan, type SharedPlanSummary } from "@/lib/api";

/** Plans shared by a linked professional, read only. Seeing that one is ready is free; opening it is Premium (Yan, 29 December 2026). */
function Shared() {
  const [list, setList] = useState<SharedPlanSummary[] | null>(null);
  useEffect(() => { linkApi.sharedPlans().then(setList).catch(() => setList([])); }, []);
  if (!list) return <Spinner />;
  if (list.length === 0) return <><Back /><PageHead title="Plan partagé" sub="Aucun plan partagé pour l'instant. Quand ton professionnel t'en prépare un, il apparaît ici." /></>;
  return <><Back /><SharedPlans list={list} /></>;
}

function Back() {
  return <Link href="/app/plans" className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Plans</Link>;
}

function SharedPlans({ list }: { list: SharedPlanSummary[] }) {
  const params = useSearchParams();
  const wanted = params.get("id");
  const [id, setId] = useState((list.find((x) => x.id === wanted) ?? list.find((x) => x.followed) ?? list[0]).id);
  const [followed, setFollowed] = useState(list.find((x) => x.followed)?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const grocery = params.get("vue") === "epicerie";
  const current = list.find((x) => x.id === id)!;
  const locked = !!current.locked;
  useEffect(() => { setPlan(null); if (!locked) sharedPlanApi.get(id).then(setPlan).catch(() => {}); }, [id, locked]);
  async function toggle() {
    const next = followed !== id;
    setError(null);
    try { await assistApi.follow(id, next); setFollowed(next ? id : null); }
    catch { setError("Impossible de changer le plan suivi. Réessaie dans un instant."); }
  }
  if (locked) return <LockedProPlan name={current.name} proName={current.proName} size={mealSize(current)} notes={current.notes} back="/app/plans/partage"
    what="Ses repas prévus chaque jour dans ta journée, à noter en une touche, et ta liste d'épicerie toute faite." />;
  return (
    <>
      <PageHead title="Plans de repas" sub={<>Préparé par <b className="text-spruce">{current.proName}</b></>}
        action={list.length > 1 ? (
          <select aria-label="Choisir un plan" value={id} onChange={(e) => setId(e.target.value)} className="h-11 rounded-xl border border-spruce/15 bg-white px-3 font-semibold">
            {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>) : undefined} />
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {plan?.id === id && (
        <button type="button" onClick={toggle} aria-pressed={followed === id}
          className={`mb-5 inline-flex min-h-12 items-center gap-2 rounded-full px-5 font-semibold ${followed === id ? "bg-white text-spruce ring-1 ring-spruce/15" : "bg-[#1d4f7a] text-white"}`}>
          <Ico d={ICONS.check} size={17} />{followed === id ? "Suivi dans ma journée" : "Suivre ce plan"}
        </button>
      )}
      {plan?.id === id && !grocery && <ConsultationWeek key={`semaine-${id}`} />}
      {!plan ? <Spinner /> : <PlanEditor key={plan.id} initialTab={grocery ? "grocery" : "plan"} p={sharedPlanApi} plan={plan} setPlan={setPlan} onDeleted={() => {}} readOnly />}
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<Spinner />}><Shared /></Suspense>;
}
