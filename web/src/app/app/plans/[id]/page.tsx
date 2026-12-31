"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ShoppingList } from "@/components/plans/ShoppingList";
import { PlanEditor } from "@/components/app/PlanEditor";
import { ErrorNote, ICONS, Ico, Spinner } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { ApiError, assistApi, linkApi, planApi, type MealPlan } from "@/lib/api";
import { todayISO } from "@/lib/day";

const P = planApi("/meal-plans");

/** One of my plans, full page: follow it in the journal, edit day by day, grocery list. */
function PlanPage() {
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const router = useRouter();
  const grocery = useSearchParams().get("vue") === "epicerie";
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!me.hasProfile) return;
    P.get(id).then(setPlan).catch(async (e) => {
      // The plan followed can be a pro's: it has its own page, read only.
      const pros = await linkApi.sharedPlans().catch(() => []);
      if (pros.some((x) => x.id === id)) { router.replace(`/app/plans/partage?id=${id}${grocery ? "&vue=epicerie" : ""}`); return; }
      setError(e instanceof ApiError && e.status === 403 ? "Les plans de repas font partie de Premium." : "Plan introuvable.");
    });
  }, [id, me.hasProfile, grocery, router]);
  if (!me.hasProfile) return <Welcome />;
  return (
    <>
      <Link href="/app/plans" className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Plans</Link>
      {error ? <ErrorNote>{error}</ErrorNote> : !plan ? <Spinner /> : (
        <>
          <h1 className="mb-4 font-display text-[2rem] font-bold leading-tight">{plan.name}</h1>
          <FollowToggle planId={plan.id} />
          <PlanEditor key={plan.id} groceryView={<ShoppingList planId={plan.id} />} initialTab={grocery ? "grocery" : "plan"} p={P} plan={plan} setPlan={setPlan} onDeleted={() => router.push("/app/plans")} />
        </>
      )}
    </>
  );
}

/** "Afficher dans mon journal": the plan's foods show as "prévu" rows in the journal, one tap to note them. */
function FollowToggle({ planId }: { planId: string }) {
  const [followed, setFollowed] = useState<string | null | undefined>(undefined);
  useEffect(() => { assistApi.planned(todayISO()).then((d) => setFollowed(d.planId)).catch(() => setFollowed(null)); }, [planId]);
  if (followed === undefined) return null;
  const on = followed === planId;
  async function toggle() {
    const next = !on;
    setFollowed(next ? planId : null);
    try { await assistApi.follow(planId, next); } catch { setFollowed(on ? planId : followed ?? null); }
  }
  return (
    <button type="button" role="switch" aria-checked={on} onClick={toggle}
      className={`app-press mb-4 flex w-full items-center gap-3 rounded-[22px] p-3.5 pr-4 text-left ring-1 transition-colors ${on ? "bg-[linear-gradient(120deg,#123a2c,#1f5a47)] text-white ring-transparent" : "bg-white/90 ring-spruce/[0.06]"}`}>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${on ? "bg-white/15 text-[#a6dc8c]" : "bg-sprout text-leaf-dark"}`}><Ico d={ICONS.journal} size={20} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{on ? "Ce plan est dans ton journal" : "Afficher ce plan dans mon journal"}</span>
        <span className={`block text-[13px] ${on ? "text-white/70" : "text-spruce/60"}`}>{on ? "Ses repas apparaissent comme « prévus » : un tap pour les noter." : "Chaque repas prévu, prêt à noter d'un tap."}</span>
      </span>
      <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-[#a6dc8c]" : "bg-spruce/15"}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] ${on ? "left-[22px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

export default function Page() {
  return <Suspense fallback={<Spinner />}><PlanPage /></Suspense>;
}
