"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { PhotoCard } from "@/components/app/PhotoCard";
import { ErrorNote, ICONS, Ico, PageHead, Sheet, Skeleton, Spinner, nf0 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { LockLink } from "@/components/app/PremiumPrompts";
import { GOAL_ICON, TONE, expectedText } from "@/components/plans/templates";
import {
  ApiError, api, assistApi, can, linkApi, planApi, templateApi,
  type PlanKind, type PlanProgram, type PlanSummary, type PlannedDay, type SharedPlanSummary, type TemplateCard, type TemplateGoal, type UnitSystem,
} from "@/lib/api";
import { TEMPLATE_GOAL_LABEL } from "@/lib/labels";
import { upgradeHref } from "@/lib/carry";

const P = planApi("/meal-plans");
const MEAL_ORDER = ["Breakfast", "Lunch", "Dinner", "Snack"] as const;

/** Goal, then what stands out in the macros (at most 3 tags). */
function templateTags(t: TemplateCard) {
  const tags = [TEMPLATE_GOAL_LABEL[t.goal]];
  if (t.proteinPct >= 30) tags.push("Protéines+");
  if (t.carbPct <= 30) tags.push("Faible en glucides");
  else if (t.carbPct >= 50) tags.push("Riche en glucides");
  if (t.fatPct >= 35) tags.push("Bons gras");
  return tags.slice(0, 3);
}

/**
 * Plans: a showcase. The plan you follow on top, then the plan types (ready to follow, scaled to your targets),
 * then your own plans and "Créer mon plan" (from a plan type, or from scratch). The editor has its own page.
 */
function Plans() {
  const { me } = useMe();
  const router = useRouter();
  const params = useSearchParams();
  const [templates, setTemplates] = useState<TemplateCard[] | null>(null);
  const [program, setProgram] = useState<PlanProgram | null>(null);
  const [planned, setPlanned] = useState<PlannedDay | null>(null);
  const [mine, setMine] = useState<PlanSummary[] | null>(null);
  const [locked, setLocked] = useState(false);
  const [shared, setShared] = useState<SharedPlanSummary[]>([]);
  const [unit, setUnit] = useState<UnitSystem>("Imperial");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!me.hasProfile) return;
    templateApi.list().then(setTemplates).catch(() => { setTemplates([]); setError("Impossible de charger les plans types."); });
    assistApi.planned(new Date().toLocaleDateString("en-CA")).then(setPlanned).catch(() => {});
    linkApi.sharedPlans().then(setShared).catch(() => {});
    api.getProfile().then((p) => setUnit(p.unitSystem ?? "Imperial")).catch(() => {});
    if (can(me, "plan-templates")) templateApi.current().then((p) => setProgram(p ?? null)).catch(() => {});
    // Without the "meal-plans" access, don't ask (the API would answer 403): show the lock right away.
    if (!can(me, "meal-plans")) { setLocked(true); setMine([]); }
    else P.list().then(setMine).catch((e) => { if (e instanceof ApiError && e.status === 403) setLocked(true); setMine([]); });
  }, [me]);

  // Old deep link (menu "Liste d'épicerie"): the grocery list of the plan you follow, else your latest plan.
  useEffect(() => {
    if (params.get("vue") !== "epicerie" || mine === null || planned === null) return;
    const id = planned.planId ?? mine[0]?.id;
    if (id) router.replace(`/app/plans/${id}?vue=epicerie`);
  }, [params, mine, planned, router]);
  // Came for the grocery list but has no plan yet: say why this page shows instead (the list is built from a plan).
  const noGroceryYet = params.get("vue") === "epicerie" && mine !== null && planned !== null && !(planned.planId ?? mine[0]?.id);

  if (!me.hasProfile) return <Welcome />;

  const followedId = planned?.planId ?? null;
  return (
    <>
      <PageHead title="Plans" sub="Des plans prêts à suivre, ajustés à tes calories et à tes macros." />
      {error && <ErrorNote>{error}</ErrorNote>}
      {noGroceryYet && (
        <p role="status" className="app-rise mb-4 flex items-start gap-3 rounded-2xl bg-[#e3f0fa] px-4 py-3 text-sm text-[#143a5c]">
          <Ico d={ICONS.cart} size={18} className="mt-0.5 shrink-0" />
          <span><strong>Pas encore de liste d&apos;épicerie.</strong> Elle se construit à partir d&apos;un plan de repas : choisis un plan ci-dessous, et ta liste se remplira toute seule.</span>
        </p>
      )}

      {shared.length > 0 && (
        <Link href="/app/plans/partage" className="app-rise mb-4 flex items-center gap-3 rounded-[22px] bg-white/90 p-3.5 pr-4 ring-1 ring-spruce/[0.05] hover:ring-leaf/30">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#eef5fb] text-[#1d4f7a]"><Ico d={ICONS.pro} size={20} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">De ton professionnel</span>
            <span className="block truncate text-[13px] text-spruce/60">{shared.length} plan{shared.length > 1 ? "s" : ""} préparé{shared.length > 1 ? "s" : ""} par {shared[0].proName}</span>
          </span>
          <Ico d={ICONS.chevR} size={17} className="shrink-0 text-spruce/35" />
        </Link>
      )}

      {(program?.mealPlanId || followedId) && (
        // The plan in the journal is the one followed, even when a plan type was started before it.
        <Current program={followedId && program?.mealPlanId !== followedId ? null : program} planned={planned} templates={templates ?? []} />
      )}

      <Gallery templates={templates} unit={unit} premium={can(me, "plan-templates")} following={!!(program?.mealPlanId || followedId)} />

      <MyPlans mine={mine} locked={locked} followedId={followedId} onCreate={() => setCreating(true)} />

      <Sheet open={creating} onClose={() => setCreating(false)} title="Créer mon plan">
        {creating && <Create templates={templates ?? []} onDone={(id) => router.push(`/app/plans/${id}`)} />}
      </Sheet>
    </>
  );
}

/** The plan you follow: photo, day X of Y, today's meals, quick actions. */
function Current({ program, planned, templates }: { program: PlanProgram | null; planned: PlannedDay | null; templates: TemplateCard[] }) {
  const t = program?.templateId ? templates.find((x) => x.id === program.templateId) : undefined;
  const planId = program?.mealPlanId ?? planned?.planId ?? "";
  const name = program?.templateName ?? planned?.planName ?? "Mon plan";
  const pro = planned?.planId === planId ? planned.proName : null;
  const items = planned?.planId === planId ? planned.items : [];
  const done = items.filter((i) => i.logged).length;
  const meals = MEAL_ORDER.filter((m) => items.some((i) => i.meal === m));
  const pct = program ? Math.min(1, program.day / Math.max(1, program.totalDays)) : 0;
  return (
    <section aria-labelledby="current" className="app-rise relative mb-7 overflow-hidden rounded-[30px] bg-spruce text-white shadow-[0_30px_60px_-36px_rgba(18,55,42,.8)]">
      {t?.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={t.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(12,38,29,.15)_0%,rgba(12,38,29,.55)_30%,rgba(12,38,29,.9)_60%,rgba(12,38,29,.97)_100%)]" aria-hidden />
      <div className={`relative p-5 sm:p-6 ${t?.imageUrl ? "pt-24" : ""}`}>
        <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#c9e3b8]">Ton plan</p>
        <h2 id="current" className="mt-1 font-display text-[1.7rem] font-bold leading-tight">{name}</h2>
        {pro && <p className="mt-1 text-sm text-white/80">Préparé par <b className="text-white">{pro}</b></p>}
        {program && (
          <div className="mt-3 max-w-sm">
            <div className="flex justify-between text-[13px] text-white/80"><span>Jour {Math.min(program.day, program.totalDays)} sur {program.totalDays}</span>{program.changeKg !== null && <span>{program.changeKg > 0 ? "+" : ""}{program.changeKg.toFixed(1).replace(".", ",")} kg</span>}</div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#a6dc8c]" style={{ width: `${pct * 100}%` }} /></div>
          </div>
        )}
        {items.length > 0 && (
          <div className="mt-4 rounded-2xl bg-white/[0.08] p-3 ring-1 ring-white/10 backdrop-blur">
            <p className="text-[13px] text-white/75">Aujourd&apos;hui · <b className="text-white">{done} sur {items.length}</b> aliments notés</p>
            <ul className="mt-2 grid grid-cols-4 gap-1.5">
              {meals.map((m) => {
                const list = items.filter((i) => i.meal === m);
                const kcal = list.reduce((a, i) => a + i.nutrients.kcal, 0);
                const ok = list.every((i) => i.logged);
                return (
                  <li key={m} className={`rounded-xl px-2 py-1.5 text-center ${ok ? "bg-[#a6dc8c]/20" : "bg-white/[0.06]"}`}>
                    <span className="flex items-center justify-center gap-0.5 truncate text-[11.5px] font-bold text-white/80">{ok && <Ico d={ICONS.check} size={12} className="text-[#a6dc8c]" />}{MEAL_NAME[m]}</span>
                    <span className="block text-[12px] tabular-nums text-white/60">{nf0.format(kcal)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <div className="mt-4 flex gap-2">
          <Link href="/app/journal" className="app-press inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#a6dc8c] px-5 text-[15px] font-bold text-spruce sm:flex-none"><Ico d={ICONS.journal} size={18} />Ma journée</Link>
          <Link href={`/app/plans/${planId}`} aria-label="Voir le plan" title="Voir le plan" className="app-press grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/15"><Ico d={ICONS.planMeal} size={19} /></Link>
          <Link href={`/app/plans/${planId}?vue=epicerie`} aria-label="Liste d'épicerie" title="Liste d'épicerie" className="app-press grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/15"><Ico d={ICONS.cart} size={19} /></Link>
        </div>
      </div>
    </section>
  );
}
const MEAL_NAME = { Breakfast: "Déjeuner", Lunch: "Dîner", Dinner: "Souper", Snack: "Collations" } as const;

/** Plan types: goal filter, big photo cards (swipe on phones). */
function Gallery({ templates, unit, premium, following }: { templates: TemplateCard[] | null; unit: UnitSystem; premium: boolean; following: boolean }) {
  const [goal, setGoal] = useState<TemplateGoal | "all">("all");
  const goals = useMemo(() => [...new Set((templates ?? []).map((t) => t.goal))], [templates]);
  const list = (templates ?? []).filter((t) => goal === "all" || t.goal === goal);
  return (
    <section aria-labelledby="types" className="mb-8">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id="types" className="font-display text-[1.35rem] font-bold">{following ? "Changer de plan" : "Choisis ton plan"}</h2>
          <p className="text-sm text-spruce/60">Préparés par I AM NUTRITION. Les portions s&apos;ajustent à toi.</p>
        </div>
        {!premium && <Link href={upgradeHref("plans", "/app/plans")} className="shrink-0 rounded-full bg-citrus px-3 py-1 text-[12px] font-bold text-[#3a2204]">Premium</Link>}
      </div>
      {goals.length > 1 && (
        <div role="group" aria-label="Objectif" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {(["all", ...goals] as const).map((g) => (
            <button key={g} type="button" aria-pressed={goal === g} onClick={() => setGoal(g)}
              className={`app-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${goal === g ? "bg-spruce text-white" : "border border-spruce/12 bg-white text-spruce hover:border-leaf/40"}`}>
              {g !== "all" && <Ico d={GOAL_ICON[g]} size={15} />}{g === "all" ? "Tous" : TEMPLATE_GOAL_LABEL[g]}
            </button>
          ))}
        </div>
      )}
      {!templates ? (
        <div className="flex gap-4 overflow-hidden">{[0, 1].map((i) => <Skeleton key={i} className="aspect-[16/11] w-[82%] shrink-0 !rounded-[28px] md:w-1/3" />)}</div>
      ) : list.length === 0 ? (
        <p className="rounded-2xl bg-white px-4 py-5 text-sm text-spruce/65">Les plans types arrivent bientôt.</p>
      ) : (
        <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:px-0 xl:grid-cols-3">
          {list.map((t, i) => (
            <li key={t.id} className="app-rise w-[84%] shrink-0 snap-center sm:w-[60%] md:w-auto" style={{ animationDelay: `${i * 0.05}s` }}>
              <PhotoCard eager={i < 2} href={`/app/plans-types/${t.id}`} image={t.imageUrl} tone={TONE[t.goal]} icon={GOAL_ICON[t.goal]} tags={templateTags(t)} title={t.name}
                meta={[
                  { icon: ICONS.planMeal, text: t.kind === "Weekly" ? "7 jours" : "1 journée" },
                  { icon: GOAL_ICON[t.goal], text: expectedText(t.goal, t.personal, unit) },
                  ...(t.personal ? [{ icon: ICONS.flame, text: `${nf0.format(t.personal.targetKcal)} kcal/jour` }] : []),
                ]} />
              <p className="mt-2 line-clamp-2 px-1 text-sm text-spruce/65">{t.summary}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Your own plans (copies of plan types, from scratch), with "Créer mon plan". */
function MyPlans({ mine, locked, followedId, onCreate }: { mine: PlanSummary[] | null; locked: boolean; followedId: string | null; onCreate: () => void }) {
  return (
    <section aria-labelledby="mine">
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 id="mine" className="font-display text-[1.35rem] font-bold">Mes plans</h2>
        {!locked && <button type="button" onClick={onCreate} className="app-press inline-flex min-h-10 items-center gap-1.5 rounded-full bg-sprout px-4 text-sm font-bold text-leaf-dark"><Ico d={ICONS.plus} size={16} />Créer mon plan</button>}
      </div>
      {locked ? (
        <LockLink moment="meal-planning" href={upgradeHref("plans", "/app/plans")} className="flex items-center gap-4 rounded-[24px] border border-dashed border-spruce/20 bg-white/70 p-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#fcefd6] text-[#8a5410]"><Ico d={ICONS.lock} size={20} /></span>
          <span className="min-w-0 flex-1"><span className="block font-bold">Suis un plan et crée les tiens</span><span className="block text-sm text-spruce/60">Avec Premium : plans ajustés, épicerie, plan du jour dans ton journal.</span></span>
          <Ico d={ICONS.chevR} size={17} className="shrink-0 text-spruce/40" />
        </LockLink>
      ) : !mine ? <Spinner /> : mine.length === 0 ? (
        <button type="button" onClick={onCreate} className="flex w-full items-center gap-4 rounded-[24px] border-[1.5px] border-dashed border-[#c5d9b9] bg-[#f8fbf5] p-4 text-left">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-leaf-dark"><Ico d={ICONS.plus} size={22} /></span>
          <span className="min-w-0 flex-1"><span className="block font-bold">Bâtis ton propre plan</span><span className="block text-sm text-spruce/60">À partir d&apos;un plan type, ou d&apos;une page blanche.</span></span>
        </button>
      ) : (
        <ul className="overflow-hidden rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
          {mine.map((p) => (
            <li key={p.id} className="border-b border-spruce/[0.06] last:border-0">
              <Link href={`/app/plans/${p.id}`} className="flex min-h-[68px] items-center gap-3 px-4 py-2.5 hover:bg-sprout/25">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sprout-2 text-leaf-dark"><Ico d={ICONS.planMeal} size={20} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5"><span className="truncate font-bold">{p.name}</span>
                    {p.id === followedId && <span className="shrink-0 rounded-full bg-sprout px-1.5 py-0.5 text-[11px] font-bold text-[#235c26]">Dans mon journal</span>}</span>
                  <span className="block text-[13px] text-spruce/60">{p.kind === "Weekly" ? "Semaine" : "Journée"} · {p.filledSlots} aliment{p.filledSlots > 1 ? "s" : ""}</span>
                </span>
                <Ico d={ICONS.chevR} size={17} className="shrink-0 text-spruce/35" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Créer mon plan": from a plan type (recommended: already balanced, adjust the foods) or from scratch. */
function Create({ templates, onDone }: { templates: TemplateCard[]; onDone: (planId: string) => void }) {
  const [step, setStep] = useState<"choose" | "template" | "blank">("choose");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(key: string, f: () => Promise<string>) {
    setBusy(key); setError(null);
    try { onDone(await f()); } catch (e) { setError(e instanceof Error ? e.message : "La création n'a pas fonctionné."); setBusy(null); }
  }
  const copy = (t: TemplateCard) => run(t.id, async () => (await templateApi.copy(t.id)).planId);
  const blank = (k: PlanKind) => run(k, async () => (await P.create(k)).id);
  return (
    <div>
      {step === "choose" && (
        <div className="grid gap-3">
          {templates.length > 0 && (
            <button type="button" onClick={() => setStep("template")} className="app-press relative flex items-center gap-4 overflow-hidden rounded-[22px] bg-[linear-gradient(120deg,#123a2c,#1f5a47_70%,#2f7a4f)] p-4 text-left text-white">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15 text-[#a6dc8c]"><Ico d={ICONS.plan} size={22} /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-bold">Partir d&apos;un plan type <span className="rounded-full bg-[#a6dc8c] px-2 py-0.5 text-[11px] font-bold text-spruce">Recommandé</span></span>
                <span className="block text-[13px] text-white/70">Déjà équilibré et ajusté à toi. Tu changes ce que tu veux.</span>
              </span>
            </button>
          )}
          <button type="button" onClick={() => setStep("blank")} className="app-press flex items-center gap-4 rounded-[22px] bg-white p-4 text-left ring-1 ring-spruce/[0.08]">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-sprout-2 text-leaf-dark"><Ico d={ICONS.note} size={22} /></span>
            <span className="min-w-0 flex-1"><span className="block font-bold">Page blanche</span><span className="block text-[13px] text-spruce/60">Tu remplis chaque case : 2 protéines, 1 lipide, 3 glucides par repas.</span></span>
          </button>
        </div>
      )}
      {step === "template" && (
        <ul className="grid gap-2">
          {templates.map((t) => (
            <li key={t.id}>
              <button type="button" disabled={busy !== null} onClick={() => copy(t)} className="app-press flex w-full items-center gap-3 rounded-[20px] bg-white p-2.5 pr-4 text-left ring-1 ring-spruce/[0.06] disabled:opacity-60">
                {t.imageUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={t.imageUrl} alt="" className="h-14 w-20 shrink-0 rounded-[14px] object-cover" />
                  : <span className="grid h-14 w-20 shrink-0 place-items-center rounded-[14px] bg-sprout-2 text-leaf-dark"><Ico d={GOAL_ICON[t.goal]} size={22} /></span>}
                <span className="min-w-0 flex-1"><span className="block truncate font-bold">{t.name}</span><span className="block text-[13px] text-spruce/60">{TEMPLATE_GOAL_LABEL[t.goal]} · {t.kind === "Weekly" ? "7 jours" : "1 journée"}</span></span>
                {busy === t.id ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-leaf/25 border-t-leaf" aria-hidden /> : <Ico d={ICONS.chevR} size={17} className="text-spruce/35" />}
              </button>
            </li>
          ))}
        </ul>
      )}
      {step === "blank" && (
        <div className="grid grid-cols-2 gap-3">
          {([["Weekly", "Une semaine", "7 jours à remplir"], ["SingleDay", "Une journée", "À répéter chaque jour"]] as const).map(([k, l, s]) => (
            <button key={k} type="button" disabled={busy !== null} onClick={() => blank(k)} className="app-press flex min-h-[110px] flex-col items-start justify-end rounded-[22px] bg-white p-4 text-left ring-1 ring-spruce/[0.08] disabled:opacity-60">
              <Ico d={ICONS.planMeal} size={22} className="mb-auto text-leaf-dark" />
              <span className="font-bold">{busy === k ? "…" : l}</span><span className="text-[13px] text-spruce/60">{s}</span>
            </button>
          ))}
        </div>
      )}
      {step !== "choose" && <button type="button" onClick={() => setStep("choose")} className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Retour</button>}
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
    </div>
  );
}

export default function PlansPage() {
  return <Suspense fallback={<Spinner />}><Plans /></Suspense>;
}
