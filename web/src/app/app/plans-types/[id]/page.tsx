"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PlanEditor } from "@/components/app/PlanEditor";
import { Card, ErrorNote, ICONS, Ico, Spinner, nf0 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { PlanByline } from "@/components/plans/PlanByline";
import { SplitBar } from "@/components/plans/SplitBar";
import { DURATION_LABEL, DURATION_WEEKS, GOAL_ICON, TONE, rangeText, stableText } from "@/components/plans/templates";
import { PhotoCard } from "@/components/app/PhotoCard";
import { ApiError, api, can, planApi, templateApi, type MealPlan, type PlanProgram, type ProgramDuration, type TemplateDetail, type UnitSystem } from "@/lib/api";
import { TEMPLATE_GOAL_LABEL } from "@/lib/labels";
import { upgradeHref } from "@/lib/carry";

/** Grocery list of the scaled template: GET /api/plan-templates/{id}/grocery (other routes unused, read only). */
const P = planApi("/plan-templates");
const DURATIONS: ProgramDuration[] = ["Day", "Week", "Month"];

export default function TemplateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const router = useRouter();
  const [data, setData] = useState<TemplateDetail | null>(null);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [current, setCurrent] = useState<PlanProgram | null>(null);
  const [unit, setUnit] = useState<UnitSystem>("Imperial");
  const [duration, setDuration] = useState<ProgramDuration>("Month");
  const [error, setError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!me.hasProfile) return;
    templateApi.get(id).then((d) => { setData(d); setPlan(d.plan); if (d.card.kind === "SingleDay") setDuration("Day"); })
      .catch((e) => setError(e instanceof ApiError && e.status === 403 ? "Les plans types font partie de Premium." : "Plan introuvable."));
    if (can(me, "plan-templates")) templateApi.current().then((p) => setCurrent(p ?? null)).catch(() => {});
    api.getProfile().then((p) => setUnit(p.unitSystem ?? "Imperial")).catch(() => {});
  }, [id, me]);

  if (!me.hasProfile) return <Welcome />;
  if (error) return <><Back /><ErrorNote>{error}</ErrorNote></>;
  if (!data || !plan) return <Spinner />;

  const { card } = data;
  const personal = card.personal;
  const weeks = DURATION_WEEKS[duration];
  const range = duration === "Day" ? null : rangeText(personal?.weeklyMinKg ?? null, personal?.weeklyMaxKg ?? null, weeks, unit);
  const durations = card.kind === "SingleDay" ? (["Day"] as ProgramDuration[]) : DURATIONS;

  async function start() {
    setBusy(true); setStartError(null);
    try { await templateApi.start(id, duration); router.push("/app/plans"); }
    catch (e) { setStartError(e instanceof Error ? e.message : "Le démarrage n'a pas fonctionné."); setBusy(false); }
  }
  async function copy() {
    setBusy(true); setStartError(null);
    try { const r = await templateApi.copy(id); router.push(`/app/plans/${r.planId}`); }
    catch (e) { setStartError(e instanceof Error ? e.message : "La copie n'a pas fonctionné."); setBusy(false); }
  }

  return (
    <>
      <Back />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        <div>
          <div className="app-rise">
            <PhotoCard eager heading="h1" image={card.imageUrl} tone={TONE[card.goal]} icon={GOAL_ICON[card.goal]} title={card.name}
              tags={[TEMPLATE_GOAL_LABEL[card.goal]]}
              meta={[
                { icon: ICONS.planMeal, text: card.kind === "Weekly" ? "Semaine type de 7 jours" : "1 journée type" },
                ...(personal ? [{ icon: ICONS.flame, text: `${nf0.format(personal.targetKcal)} kcal/jour pour toi` }] : []),
              ]} />
          </div>
          <PlanByline />
          <p className="mt-3 max-w-2xl text-[15px] text-spruce/75">{card.summary}{data.description && data.description !== card.summary ? ` ${data.description}` : ""}</p>

          <h2 className="mt-5 font-display text-xl font-bold">{durations.length > 1 ? "Combien de temps veux-tu le suivre ?" : "Durée du plan"}</h2>
          <div role="radiogroup" aria-label="Durée" className={`mt-2 grid w-full max-w-md gap-1 rounded-full border border-spruce/10 bg-white p-1 ${durations.length === 3 ? "grid-cols-3" : "grid-cols-1"}`}>
            {durations.map((d) => (
              <button key={d} type="button" role="radio" disabled={busy} aria-checked={duration === d} onClick={() => setDuration(d)}
                className={`min-h-11 rounded-full px-1 text-[15px] font-semibold ${duration === d ? "bg-spruce text-white" : "text-spruce/70 hover:text-spruce"}`}>{DURATION_LABEL[d]}</button>
            ))}
          </div>

          <section className="mt-4 rounded-[24px] bg-spruce p-5 text-white sm:p-6" aria-live="polite">
            <p className="text-sm font-semibold text-[#d6ebc4]">À quoi t&apos;attendre</p>
            <p className="mt-1 font-display text-3xl font-extrabold">
              {duration === "Day" ? "1 journée type" : range ?? stableText(card.goal)}
            </p>
            <p className="mt-1 text-sm text-[#d6ebc4]">
              {duration === "Day" ? "À répéter : idéal pour essayer le plan." : duration === "Week" ? "En 1 semaine · 7 journées" : "En 4 semaines · la semaine type répétée"}
            </p>
            {range && <Band weeks={weeks} up={(personal?.weeklyMaxKg ?? 0) > 0} />}
            <p className="mt-3 text-xs leading-relaxed text-[#c9e3b8]">Estimation basée sur ton écart de calories, pas une garantie. La perte ou le gain ralentit avec le temps; l&apos;app compare la prévision à tes pesées.</p>
          </section>
        </div>

        <div className="space-y-4 lg:sticky lg:top-8">
          {personal ? (
            <Card>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-display text-lg font-bold">Ajusté pour toi</h2>
                <span className="text-sm font-semibold tabular-nums">{nf0.format(personal.targetKcal)} kcal / jour</span>
              </div>
              <SplitBar className="mt-3" protein={card.proteinPct} carb={card.carbPct} fat={card.fatPct} labels={false} />
              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                {([["Protéines", personal.proteinG], ["Glucides", personal.carbG], ["Lipides", personal.fatG]] as const).map(([l, g]) => (
                  <div key={l}><dt className="text-spruce/60">{l}</dt><dd className="font-semibold tabular-nums">{nf0.format(g)} g</dd></div>
                ))}
              </dl>
              {personal.lowKcalAlert && <p className="mt-3 rounded-xl bg-[#fcefd6] px-3 py-2 text-sm text-[#7a4c0c]">Ces calories sont sous le seuil recommandé pour un suivi sans professionnel. Parles-en à un professionnel de la santé avant de commencer.</p>}
            </Card>
          ) : <Card><p className="text-sm text-spruce/70">Complète ton profil pour voir les portions ajustées à tes cibles.</p></Card>}

          <Card>
            <h2 className="mb-2 font-display text-xl font-bold">Ton départ</h2>
            <p aria-live="polite" className="mb-3 text-sm font-semibold text-leaf-dark">{duration === "Day" ? "1 journée" : duration === "Week" ? "7 jours" : "4 semaines · 28 jours"} dès aujourd&apos;hui</p>
            {current && <p className="mb-3 rounded-xl bg-[#fcefd6] p-3 text-sm text-[#7a4c0c]">Tu suis déjà <b className="text-spruce">{current.templateName}</b>. Commencer ce plan remplacera ce suivi.</p>}
            {can(me, "plan-templates") ? (
              <>
                <button type="button" onClick={start} disabled={busy || !personal} className="btn-primary min-h-12 w-full justify-center text-base">
                  {busy ? "…" : `Commencer ce plan · ${DURATION_LABEL[duration].toLowerCase()}`}
                </button>
                <p className="mt-2 text-xs text-spruce/60">Ses repas apparaissent dans ton journal dès aujourd&apos;hui, avec tes portions.</p>
                <button type="button" onClick={copy} disabled={busy || !personal} className="btn-ghost mt-3 min-h-11 w-full justify-center border-spruce/15 bg-white"><Ico d={ICONS.copy} size={17} />Le copier pour l&apos;adapter</button>
                <p className="mt-1 text-center text-xs text-spruce/70">La copie laisse ton suivi intact.</p>
              </>
            ) : (
              <>
                <Link href={upgradeHref("plan-type", `/app/plans-types/${id}`)} className="btn-primary min-h-12 w-full justify-center text-base"><Ico d={ICONS.lock} size={18} />Débloquer avec Premium</Link>
                <p className="mt-2 text-xs text-spruce/60">Avec Premium, ce plan s&apos;ajuste à tes cibles et s&apos;affiche dans ton journal chaque jour.</p>
              </>
            )}
            {startError && <div className="mt-3"><ErrorNote>{startError}</ErrorNote></div>}
          </Card>
        </div>
      </div>

      <h2 id="detail-plan" tabIndex={-1} className="scroll-mt-24 mb-3 mt-8 font-display text-2xl font-bold">Aperçu du plan</h2>
      <PlanEditor floatingTotals={false} key={plan.id} p={P} plan={plan} setPlan={setPlan} onDeleted={() => {}} journal={false} readOnly aside={() => null} groceryTab={can(me, "plan-templates")} />
      <p className="mt-5 max-w-2xl text-sm text-spruce/60">Les résultats sont des estimations et varient d&apos;une personne à l&apos;autre. Ce plan ne remplace pas un suivi pour une condition médicale.</p>
    </>
  );
}

function Back() {
  return <Link href="/app/plans" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Plans</Link>;
}

/** Expected range drawn as a widening band (shape only, the numbers are above). */
function Band({ weeks, up }: { weeks: number; up: boolean }) {
  const ticks = weeks >= 4 ? ["Auj.", "Sem. 1", "Sem. 2", "Sem. 3", "Sem. 4"] : ["Auj.", "Sem. 1"];
  return (
    <svg viewBox="0 0 350 110" className="mt-4 block w-full max-w-[480px]" role="img" aria-label={up ? "Courbe prévue : une fourchette qui monte doucement" : "Courbe prévue : une fourchette qui descend doucement"}>
      <g transform={up ? "translate(0 104) scale(1 -1)" : undefined}>
        <path d="M20 20 L330 48 L330 84 Z" fill="#3e8e41" fillOpacity="0.5" />
        <path d="M20 20 L330 66" stroke="#d6ebc4" className="ring-track" strokeWidth="2" strokeDasharray="5 5" fill="none" />
        <circle cx="20" cy="20" r="5" fill="#fff" />
      </g>
      <line x1="20" y1="94" x2="330" y2="94" stroke="#d6ebc4" className="ring-track" strokeOpacity="0.35" />
      {ticks.map((t, i) => (
        <text key={t} x={20 + (310 * i) / (ticks.length - 1)} y="108" fill="#d6ebc4" fontSize="11" textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}>{t}</text>
      ))}
    </svg>
  );
}
