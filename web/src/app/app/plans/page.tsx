"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { PlanEditor } from "@/components/app/PlanEditor";
import { BottomAction, Card, EmptyState, ErrorNote, ICONS, Ico, PageHead, Spinner } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { ApiError, linkApi, planApi, sharedPlanApi, type MealPlan, type PlanKind, type PlanSummary, type SharedPlanSummary } from "@/lib/api";

const P = planApi("/meal-plans");

function OwnPlans() {
  const { me } = useMe();
  const grocery = useSearchParams().get("vue") === "epicerie";
  const [plans, setPlans] = useState<PlanSummary[] | null>(null);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = useCallback((id: string) => P.get(id).then(setPlan).catch(() => setError("Impossible d'ouvrir ce plan.")), []);
  useEffect(() => {
    if (!me.hasProfile) return;
    P.list().then((l) => { setPlans(l); if (l[0]) open(l[0].id); })
      .catch((e) => (e instanceof ApiError && e.status === 403 ? setLocked(true) : setError("Impossible de charger tes plans.")));
  }, [me.hasProfile, open]);

  if (!me.hasProfile) return <Welcome />;
  if (locked) return <Upsell />;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!plans) return <Spinner />;

  async function create(kind: PlanKind) {
    try {
      const p = await P.create(kind);
      setPlans(await P.list());
      setPlan(p);
    } catch (e) { setError(e instanceof Error ? e.message : "La création n'a pas fonctionné."); }
  }

  if (plans.length === 0) return (
    <>
      <PageHead title="Plans de repas" />
      <EmptyState icon={ICONS.planMeal} title="Bâtis ton premier plan" className="mx-auto max-w-2xl"
        actions={<>
          <button type="button" onClick={() => create("Weekly")} className="app-press btn-primary min-h-12 !px-6">Plan de la semaine</button>
          <button type="button" onClick={() => create("SingleDay")} className="app-press btn-ghost min-h-12 border-spruce/15 bg-white !px-6">Plan d&apos;une journée</button>
        </>}>
        Chaque repas a ses cases : 2 protéines, 1 lipide et 3 glucides, plus une collation. Les totaux se comparent à tes cibles pendant que tu remplis.
      </EmptyState>
      <TemplatesTeaser />
    </>
  );

  return (
    <>
      <PageHead title="Plans de repas" action={
        <div className="flex flex-wrap items-center gap-2">
          {plans.length > 1 && (
            <label className="text-sm"><span className="sr-only">Choisir un plan</span>
              <select value={plan?.id ?? ""} onChange={(e) => open(e.target.value)} className="h-11 rounded-xl border border-spruce/15 bg-white px-3 font-semibold">
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          )}
          <Link href="/app/plans-types" className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.plan} size={18} />Plans types</Link>
          <button type="button" onClick={() => create("Weekly")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.plus} size={18} />Nouveau plan</button>
        </div>
      } />
      {!plan ? <Spinner /> : <PlanEditor key={plan.id} initialTab={grocery ? "grocery" : "plan"} p={P} plan={plan} setPlan={setPlan} onDeleted={async () => { const l = await P.list(); setPlans(l); setPlan(null); if (l[0]) open(l[0].id); }} />}
      <BottomAction><button type="button" onClick={() => create("Weekly")} className="app-press btn-primary min-h-12"><Ico d={ICONS.plus} size={18} />Nouveau plan</button></BottomAction>
    </>
  );
}

function TemplatesTeaser() {
  return (
    <Link href="/app/plans-types" className="mx-auto mt-4 flex max-w-2xl items-center gap-4 rounded-[24px] border border-leaf/30 bg-white/90 p-5 transition hover:border-leaf">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sprout text-leaf-dark"><Ico d={ICONS.plan} size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-bold">Ou commence avec un plan type</span>
        <span className="block text-sm text-spruce/70">Perte de poids, musculation, cardio, maintien : des plans préparés par I AM NUTRITION, ajustés à tes cibles.</span>
      </span>
      <Ico d={ICONS.chevR} size={18} className="shrink-0 text-leaf" />
    </Link>
  );
}

function Upsell() {
  return (
    <>
      <PageHead title="Plans de repas" />
      <Card className="mx-auto max-w-2xl">
        <span className="inline-flex rounded-full bg-[#fcefd6] px-3 py-1 text-sm font-semibold text-[#7a4c0c]">Premium</span>
        <h2 className="mt-3 font-display text-2xl font-bold">Planifie ta semaine selon tes cibles</h2>
        <ul className="mt-4 space-y-2 text-spruce/80">
          {["Une semaine ou une journée, repas par repas", "Des cases par groupe d'aliments : protéines, lipides, glucides", "Totaux comparés à tes cibles en direct", "Liste d'épicerie générée à partir du plan", "Un jour du plan ajouté à ton journal en un geste"].map((x) => (
            <li key={x} className="flex gap-2"><Ico d={ICONS.check} size={18} className="mt-0.5 shrink-0 text-leaf" />{x}</li>
          ))}
        </ul>
        <Link href="/app/abonnement" className="btn-primary mt-6 min-h-12 !px-6">Voir les forfaits Premium</Link>
      </Card>
    </>
  );
}

/** Plans page: the member's own plans, plus the plans shared by a linked professional (read only, no Premium needed). */
export default function PlansPage() {
  return <Suspense fallback={<Spinner />}><Plans /></Suspense>;
}

function Plans() {
  const { me } = useMe();
  const [shared, setShared] = useState<SharedPlanSummary[] | null>(null);
  const [view, setView] = useState<"shared" | "own">("shared");
  useEffect(() => { linkApi.sharedPlans().then(setShared).catch(() => setShared([])); }, []);
  if (!me.hasProfile) return <Welcome />;
  if (!shared) return <Spinner />;
  if (shared.length === 0) return <OwnPlans />;
  return (
    <>
      <div role="tablist" aria-label="Plans" className="mb-5 inline-grid grid-cols-2 gap-1 rounded-2xl bg-white/80 p-1 shadow-[0_10px_24px_-20px_rgba(18,55,42,.6)]">
        <button type="button" role="tab" aria-selected={view === "shared"} onClick={() => setView("shared")} className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${view === "shared" ? "bg-spruce text-white" : "text-spruce/65"}`}>De mon professionnel</button>
        <button type="button" role="tab" aria-selected={view === "own"} onClick={() => setView("own")} className={`min-h-11 rounded-xl px-4 text-sm font-semibold ${view === "own" ? "bg-spruce text-white" : "text-spruce/65"}`}>Mes plans</button>
      </div>
      {view === "shared" ? <SharedPlans list={shared} /> : <OwnPlans />}
    </>
  );
}

function SharedPlans({ list }: { list: SharedPlanSummary[] }) {
  const [id, setId] = useState(list[0].id);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const grocery = useSearchParams().get("vue") === "epicerie";
  useEffect(() => { setPlan(null); sharedPlanApi.get(id).then(setPlan).catch(() => {}); }, [id]);
  const current = list.find((x) => x.id === id)!;
  return (
    <>
      <PageHead title="Plans de repas" sub={<>Préparé par <b className="text-spruce">{current.proName}</b></>}
        action={list.length > 1 ? (
          <select aria-label="Choisir un plan" value={id} onChange={(e) => setId(e.target.value)} className="h-11 rounded-xl border border-spruce/15 bg-white px-3 font-semibold">
            {list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>) : undefined} />
      {!plan ? <Spinner /> : <PlanEditor key={plan.id} initialTab={grocery ? "grocery" : "plan"} p={sharedPlanApi} plan={plan} setPlan={setPlan} onDeleted={() => {}} readOnly />}
    </>
  );
}
