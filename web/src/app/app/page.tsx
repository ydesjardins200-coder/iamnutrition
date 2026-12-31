"use client";

import { SportCard } from "@/components/training/SportCard";
import "./today.css";
import { CoachMeals, CoachWeek, UpcomingSession } from "@/components/app/Coach";
import { dailyCoach } from "@/lib/dailyCoach";
import Link from "next/link";
import { ProgramCard } from "@/components/plans/ProgramCard";
import { AdSpace } from "@/components/app/AdSpace";
import { FirstWeekCard, useFirstWeek } from "@/components/app/FirstWeek";
import { InstallCard } from "@/components/app/InstallCard";
import { WeekRecapCard } from "@/components/app/WeekRecap";
import { NotificationsPrompt } from "@/components/app/Notifications";
import { ProPlanCard } from "@/components/app/ProPlans";
import { PremiumPromptCard } from "@/components/app/PremiumPrompts";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Card, ErrorNote, ICONS, Ico, MEAL_LABEL, Skeleton, fmtWeight, fmtWeightDelta, nf0, useMounted } from "@/components/app/ui";
import { PlannedMeal, signature, useTodayPlan, type TodayPlan } from "@/components/app/TodayPlan";
import { FoodStack } from "@/components/app/FoodVisual";
import { useSynced } from "@/components/app/Offline";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { offline } from "@/lib/offline";
import { api, ApiError, can, linkApi, type Dashboard, type Habits, type JournalDay, type MealType, type Badge, type SharedSupplement, type WeekRecap, type WeightHistory } from "@/lib/api";
import { addDays, fromISO, longDate, todayISO } from "@/lib/day";
import { DUMBBELL } from "@/components/training/ExercisePicker";
import { doseText, trainingApi, type TrainingDay } from "@/lib/training";
import { storyEnd, storyReady } from "@/lib/storyImage";
import { dayLine, mealMoment, welcomeBack, type MainMeal } from "@/lib/todayMeals";
import { BadgeMedal, CHEER } from "@/components/app/Badges";

export default function TodayPage() {
  const { me } = useMe();
  const date = todayISO();
  // Opens on the day as last seen on this device; the server's answer replaces it a moment later.
  const [d, setD] = useState<Dashboard | null>(() => (me.hasProfile ? offline.start(date) : null));
  const [fresh, setFresh] = useState(false);
  const [yesterday, setYesterday] = useState<JournalDay | null>(null);
  const [copyNotice, setCopyNotice] = useState("");
  /** The training side of the day; undefined while loading, null if it could not be read (the page still works). */
  const [training, setTraining] = useState<TrainingDay | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => api.dashboard(date).then((x) => { setD(x); setFresh(true); }).catch(() => setError("Impossible de charger ta journée. Réessaie dans un instant.")), [date]);
  const actions = useTodayPlan(date, me.hasProfile, load);
  const { refresh } = actions;
  const resync = useCallback(() => { load(); refresh(); }, [load, refresh]);
  useSynced(resync);
  useEffect(() => {
    if (!me.hasProfile) return;
    load();
    api.journal(addDays(date, -1)).then(setYesterday).catch(() => {});
    trainingApi.day(date).then(setTraining).catch(() => setTraining(null));
  }, [me.hasProfile, load, date]);

  const { week, ready, hide } = useFirstWeek(date, me.hasProfile, fresh ? d : null);
  const opened = useRef(d !== null);

  /** No plan: one touch notes the 30 minutes of walking Dom recommends for a day without a program. */
  async function walk() {
    const ex = (await trainingApi.exercises({ q: "marche", kind: "Cardio" })).find((e) => e.measure === "Minutes" && e.equipment === "None");
    if (!ex) { window.location.assign("/app/entrainement"); return; }
    await trainingApi.addEntry({ date, exerciseId: ex.id, minutes: MOVE_MINUTES });
    setTraining(await trainingApi.day(date).catch(() => null));
    load(); // the streak counts a day with movement
  }

  if (!me.hasProfile) return <Welcome />;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  // A page opened on what was last seen does not wait for the first-week card: that member had none (see offline.start).
  if (!d || (fresh && !ready && !opened.current)) return <TodaySkeleton />;
  opened.current = true;

  const t = d.targets;
  const sameAsYesterday = async (meal: MealType) => {
    setCopyNotice("");
    try {
      await api.copyJournal({ fromDate: addDays(date, -1), fromMeal: meal, toDate: date, onlyIfEmpty: true });
    } catch (error) {
      setCopyNotice(error instanceof ApiError && error.status === 409
        ? "Ce repas est déjà noté."
        : "Ajout non confirmé. Vérifie ton journal avant de réessayer.");
    }
    await Promise.all([load(), refresh()]);
  };

  const hour = new Date().getHours();
  const m = moment(hour);
  const move = moveOf(training);
  // The meal the page points to follows the hour: supper in the evening, not the first empty meal of the day.
  const sub = dayLine(emptyMeals(d), hour, move.state === "todo");
  // Back after an absence (streak lost): one line of welcome, no reproach. Hidden as soon as something is logged today.
  const back = welcomeBack(d.streak, d.daysSinceActive);
  // Someone back in their first week reads the word of welcome first; the card returns with the first thing noted. The recap does not wait.
  const firstWeek = week && (!back || week.step === "recap") ? week : null;

  return (
    <div className="relative isolate">
      <Sky m={m} />
      <div className="iam-salute app-rise mb-5 sm:mb-7">
        <div className="flex min-h-9 items-center justify-between gap-3">
          <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-spruce/60">{longDate(d.date)}</p>
          {d.streak > 0 && (
            <span title="Ta série : un jour compte si tu notes un repas ou si tu bouges. Un jour manqué par semaine est pardonné."
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-spruce/[0.08] bg-white/75 px-3 text-sm font-bold text-[#8a5410] backdrop-blur">
              <FlameIcon />{d.streak} jour{d.streak > 1 ? "s" : ""}<span className="sr-only"> de suite</span>
              {d.streakFrozenYesterday && <Ico d={ICONS.shield} size={15} className="text-[#1d4f7a]" />}
            </span>
          )}
        </div>
        <div>
          <h1 className="mt-1 font-display text-[clamp(1.6rem,7.4vw,2.1rem)] font-bold leading-[1.05] tracking-[-0.02em] sm:text-[2.6rem]"><span className="whitespace-nowrap">{GREETING[m]},</span> <span className="break-words text-leaf-dark">{d.firstName}.</span></h1>
          <p className="mt-1.5 text-[15px] text-spruce/70 sm:text-base">{sub}</p>
        </div>
      </div>

      {d.streakFrozenYesterday && d.streak > 0 && d.meals.every((x) => x.entries.length === 0) && (
        <p role="status" className="app-rise mb-5 flex items-start gap-3 rounded-2xl bg-[#e3f0fa] px-4 py-3 text-sm text-[#143a5c]">
          <Ico d={ICONS.shield} size={18} className="mt-0.5 shrink-0" />
          <span><strong>Série protégée.</strong> Hier n&apos;a pas été noté, mais ta série de {d.streak} jour{d.streak > 1 ? "s" : ""} tient encore : un jour manqué par semaine est pardonné. Note un repas ou fais ta séance aujourd&apos;hui pour la garder.</span>
        </p>
      )}

      {back && (
        <p role="status" className="app-rise mb-5 flex items-start gap-3 rounded-2xl bg-sprout-2 px-4 py-3 text-sm text-spruce">
          <Ico d={ICONS.redo} size={18} className="mt-0.5 shrink-0 text-leaf-dark" />
          <span><strong>Bon retour, {d.firstName}.</strong> {back}</span>
        </p>
      )}

      {t?.lowKcalAlert && (
        <p className="mb-5 rounded-2xl bg-[#fcefd6] px-4 py-3 text-sm text-[#5c3a0a]">Ta cible est basse. Avant de suivre un apport aussi bas, parles-en à un professionnel de la santé.</p>
      )}

      <ProPlanCard dismissible />

      {firstWeek && <FirstWeekCard week={firstWeek} onHide={hide} />}

      <div className="iam-today-grid">
        <DayHero plan={actions.plan} d={d} move={move} hour={hour} />
        <SessionCard training={training} move={move} onWalk={walk} guided={can(me, "guided-session")} />
        {!firstWeek && <RecentDays key={d.date} d={d} training={training} />}
        <MealsGrid copyNotice={copyNotice} actions={actions} d={d} yesterday={yesterday} onSame={sameAsYesterday} hour={hour} />
        <div className="iam-guidance">
          <CoachCard key={date} date={date} next={mealMoment(emptyMeals(d), hour).next} actions={actions}
            premium={me.premium} training={training} reload={resync} d={d} move={move} guided={can(me, "guided-session")} quiet={!!firstWeek} />
        </div>
      </div>

      <SportCard view="today" free={move.state === "free" && !training?.planId && !move.minutes} />
      {/* What brings a member back tomorrow: the reminders, or the install card when they cannot be offered here. */}
      <NotificationsPrompt fallback={<InstallCard dismissible />} />

      {!me.premium && <PremiumPromptCard date={date} />}

      {storyReady() && <StoryCard />}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:mt-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-5">
        <div id="habitudes" className="grid scroll-mt-24" inert={!fresh}><HabitsCard key={date} date={date} initial={d.habits} wait={!fresh} onChange={(habits) => setD(current => current?.date === date ? { ...current, habits } : current)} /></div>
        <WeightCard d={d} wait={!fresh} />
      </div>

      {can(me, "plan-templates") && <ProgramCard unit={d.unitSystem} compact />}
      {[0, 1].includes(new Date().getDay()) && !week && <WeekRecapCard unit={d.unitSystem} compact />}
      <ProRecommendations />
      <AdSpace slot="Today" className="mt-4" />
      {fresh && <Celebrate d={d} />}

      {!me.premium && (
        <p className="mt-6 text-center text-sm text-spruce/60">Planifie ta semaine selon tes cibles avec les <Link href="/app/plans" className="font-semibold text-spruce underline">plans de repas Premium</Link>.</p>
      )}
    </div>
  );
}

/** Which of the three main meals have nothing logged today. */
function emptyMeals(d: Dashboard): Record<MainMeal, boolean> {
  const empty = (meal: MainMeal) => (d.meals.find((x) => x.meal === meal)?.entries.length ?? 0) === 0;
  return { Breakfast: empty("Breakfast"), Lunch: empty("Lunch"), Dinner: empty("Dinner") };
}

type Moment = "matin" | "midi" | "soir";
const moment = (h: number): Moment => (h >= 5 && h < 12 ? "matin" : h >= 12 && h < 17 ? "midi" : "soir");
const GREETING: Record<Moment, string> = { matin: "Bon matin", midi: "Bon après-midi", soir: "Bonsoir" };
const SKY: Record<Moment, { band: string; glow: string }> = {
  matin: { band: "from-[#fbe9d2] via-[#f7f1e6]", glow: "bg-[#ffd59a]" },
  midi: { band: "from-[#d9eee3] via-[#edf5ee]", glow: "bg-[#bfe6c8]" },
  soir: { band: "from-[#e7dcec] via-[#f1edf2]", glow: "bg-[#f3b9a0]" },
};

/** Soft tint at the top of the page that follows the time of day (morning peach, afternoon mint, evening lilac). */
function Sky({ m }: { m: Moment }) {
  return (
    <div aria-hidden className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-[520px] overflow-hidden sm:-inset-x-6 lg:-inset-x-10 lg:-top-10 lg:rounded-b-[48px]">
      <div className={`absolute inset-0 bg-gradient-to-b ${SKY[m].band} to-transparent`} />
      <div className={`sky-glow absolute -right-16 -top-16 h-72 w-72 rounded-full opacity-50 blur-3xl ${SKY[m].glow}`} />
    </div>
  );
}

const FlameIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="#e9a23b" stroke="#c97f15" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
    <path d="M12 2c1 3.5 5 6 5 11a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.8.3 1.6 1.2 2.6 2.2 2.8C10.5 8 11.2 4.6 12 2z" />
  </svg>
);

const MACRO = { protein: "#cff792", carb: "#ffc180", fat: "#bfbaff" };
/** With no plan, a day of movement is 30 minutes. */
const MOVE_MINUTES = 30;

type Move = {
  /** todo: a planned session is not finished; done: finished, or enough free activity; rest: the plan has nothing today; free: no plan. */
  state: "loading" | "todo" | "done" | "rest" | "free";
  pct: number; done: number; planned: number; minutes: number; kcal: number; label: string;
};

/** What "Bouger" means today. A rest day of the plan counts as done: rest is part of the plan. */
function moveOf(t: TrainingDay | null | undefined): Move {
  if (!t) return { state: "loading", pct: 0, done: 0, planned: 0, minutes: 0, kcal: 0, label: t === null ? "Indisponible" : "…" };
  const planned = t.planned.length, done = t.planned.filter((x) => x.entryId).length;
  const base = { done, planned, minutes: Math.round(t.minutes), kcal: Math.round(t.kcal) };
  if (planned > 0) return { ...base, state: done >= planned ? "done" : "todo", pct: done / planned, label: `${done} / ${planned} exercice${planned > 1 ? "s" : ""}` };
  if (t.minutes > 0) return { ...base, state: t.planId || t.minutes >= MOVE_MINUTES ? "done" : "free", pct: t.planId ? 1 : t.minutes / MOVE_MINUTES, label: `${base.minutes} min` };
  if (t.planId) return { ...base, state: "rest", pct: 1, label: "Repos" };
  return { ...base, state: "free", pct: 0, label: `0 / ${MOVE_MINUTES} min` };
}

/** The training side of the day, at the same level as the meals: the planned session, what is done, or a way to start. */
function SessionCard({ training, move, onWalk, guided }: { training: TrainingDay | null | undefined; move: Move; onWalk: () => Promise<void>; guided: boolean }) {
  const [walking, setWalking] = useState(false);
  const [walkError, setWalkError] = useState(false);
  if (training === undefined) return <Skeleton className="h-[132px] !rounded-[28px]" />;
  if (training === null) return <section className="glass-card p-5" aria-label="Entraînement du jour">
    <p role="status">Impossible de charger tes activités. Vérifie ton journal avant de noter une séance.</p>
    <Link className="mt-2 inline-flex min-h-11 items-center font-bold underline" href="/app/entrainement">Ouvrir mes entraînements</Link>
  </section>;
  const next = training.planned.filter((x) => !x.entryId);
  const shown = next.slice(0, 3);
  const more = next.length - shown.length;
  if (move.state === "todo") return (
    <section aria-label="Entraînement du jour" className="iam-workout app-rise">
      <div className="iam-workout-photo">
        <span><Ico d={DUMBBELL} size={17}/> {move.done ? "En cours" : "À faire"}</span>
        <h2>{!move.done && training.planName && <span className="sr-only">Ta séance du jour · </span>}{training.planName || "Ta séance du jour"}</h2>
        <p>{move.done} sur {move.planned} exercice{move.planned > 1 ? "s" : ""}{training.proName ? ` · par ${training.proName}` : ""}</p>
      </div>
      <ul>
        {shown.map((x,i) => <li key={x.item.id}>
          <span>{String(i+1).padStart(2,"0")}</span>
          <strong>{x.item.exercise.name}</strong>
          <span>{doseText(x.item.exercise.measure, x.item.sets, x.item.amount)}</span>
        </li>)}
      </ul>
      {more > 0 && <p className="px-5 pb-2 text-sm">+ {more} autre{more > 1 ? "s" : ""}</p>}
      <Link href={guided ? "/app/entrainement/seance" : "/app/entrainement"}>{move.done > 0 ? "Continuer ma séance" : "Commencer ma séance"}<Ico d={ICONS.chevR} size={18}/></Link>
    </section>
  );
  const title = move.state === "done" ? (move.planned > 0 ? "Séance terminée. Bravo!" : "Tu as bougé aujourd'hui")
    : move.state === "rest" ? "Jour de repos" : "Bouge un peu aujourd'hui";
  return (
    <section aria-label="Entraînement du jour" className="iam-session app-rise rounded-[28px] border border-spruce/[0.07] bg-white/90 p-5 [animation-delay:.06s]">
      <div className="flex items-start gap-3.5">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${move.state === "done" ? "bg-leaf text-white" : "bg-[#e3f0fa] text-[#1d4f7a]"}`}>
          <Ico d={move.state === "done" ? ICONS.check : DUMBBELL} size={21} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words text-[12px] font-bold uppercase tracking-[0.12em] text-spruce/60">Entraînement{training.planName ? ` · ${training.planName}` : ""}{training.proName ? ` · par ${training.proName}` : ""}</p>
          <h2 className="mt-0.5 font-display text-xl font-bold leading-tight">{title}</h2>
          {move.state === "done" && <p className="mt-1 text-sm text-spruce/70">{move.minutes} min · environ {nf0.format(move.kcal)} kcal dépensées</p>}
          {move.state === "rest" && <p className="mt-1 text-sm text-spruce/70">Rien de prévu à ton plan aujourd&apos;hui. Le repos fait partie de l&apos;entraînement.</p>}
          {move.state === "free" && <p className="mt-1 text-sm text-spruce/70">{move.minutes > 0 ? `${move.minutes} min notées. Vise ${MOVE_MINUTES} minutes.` : `Sans programme, vise ${MOVE_MINUTES} minutes de marche par jour.`}</p>}
          {walkError && <p role="alert" className="mt-1 text-sm font-semibold text-[#a3321f]">La marche n&apos;a pas été notée. Réessaie.</p>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {move.state === "done" && <Link href="/app/entrainement" className="btn-ghost min-h-11 flex-1 justify-center border-spruce/15 bg-white !px-5">Voir ma journée</Link>}
        {move.state === "rest" && <Link href="/app/entrainement" className="btn-ghost min-h-11 flex-1 justify-center border-spruce/15 bg-white !px-5">Ajouter une activité</Link>}
        {move.state === "free" && (
          <>
            <button type="button" disabled={walking} onClick={async () => { setWalking(true); setWalkError(false); try { await onWalk(); } catch { setWalkError(true); } finally { setWalking(false); } }}
              className="btn-primary min-h-12 w-full justify-center !px-5 disabled:opacity-60">{walking ? "…" : `J'ai marché ${MOVE_MINUTES} min`}</button>
            <Link href="/app/entrainement" className="btn-ghost min-h-12 flex-1 justify-center whitespace-nowrap border-spruce/15 bg-white !px-4">Autre activité</Link>
            {!training.planId && <Link href="/app/entrainement?vue=programmes" className="btn-ghost min-h-12 flex-1 justify-center whitespace-nowrap border-spruce/15 bg-white !px-4">Programmes</Link>}
          </>
        )}
      </div>
    </section>
  );
}

function DayHero({ plan, d, move, hour }: { plan: TodayPlan["plan"]; d: Dashboard; move: Move; hour: number }) {
  const next = mealMoment(emptyMeals(d), hour).next;
  const t = d.targets;
  const left = t ? Math.round(t.targetKcal - d.consumed.kcal) : 0;
  const mounted = useMounted();
  if (!t) return <section className="glass-card app-rise p-6"><p>Tes cibles ne peuvent pas être calculées avec ton profil actuel.</p></section>;
  const over = left < 0;
  const rows = [
    { label: "Protéines", v: d.consumed.proteinG, target: t.proteinRefG, color: MACRO.protein },
    { label: "Glucides", v: d.consumed.carbG, target: t.carbG.mid, color: MACRO.carb },
    { label: "Lipides", v: d.consumed.fatG, target: t.fatG.mid, color: MACRO.fat },
  ];
  const progress = (value: number, target: number) => mounted && target > 0 ? Math.min(1, Math.max(0, value / target)) : 0;
  const pct = progress(d.consumed.kcal, t.targetKcal);
  return (
    <section aria-label="Calories, macronutriments et activité" className="iam-day app-rise">
      <svg className="iam-contour" aria-hidden viewBox="0 0 320 260">
        {Array.from({length:18},(_,i)=><ellipse key={i} cx="76" cy="117" rx={90+i*6} ry={67+i*6} transform={`rotate(${i*3-55} 76 117)`} />)}
      </svg>
      <div className="iam-day-main">
        <div className="iam-day-dial">
          <svg aria-hidden="true" viewBox="0 0 160 160" fill="none">
            <circle cx="80" cy="80" r="77" stroke="currentColor" strokeOpacity=".4" strokeWidth="3" strokeDasharray="1 7.063" />
            <circle cx="80" cy="80" r="67" stroke="#ffffff20" strokeWidth="10" />
            <circle cx="80" cy="80" r="67" stroke={over ? "#ffc180" : "#cef88b"} strokeWidth="10" pathLength="100"
              strokeDasharray="100" strokeDashoffset={100 - pct * 100} strokeLinecap={pct ? "round" : "butt"} transform="rotate(-90 80 80)" />
          </svg>
          <div>
            <span>{over ? "En surplus" : left === 0 ? "Cible atteinte" : "Restant"}</span>
            <strong>{nf0.format(Math.abs(left))}</strong>
            <span>kcal</span>
          </div>
        </div>
        <div className="iam-day-stats">
          <h2>Nutrition</h2>
          <p>{nf0.format(d.consumed.kcal)} sur {nf0.format(t.targetKcal)} kcal</p>
          <ul>
            {rows.map(x => <li key={x.label}>
              <div><span>{x.label}</span><span><b>{nf0.format(x.v)}</b> / {nf0.format(x.target)} g</span></div>
              <div className="iam-day-track" aria-hidden><i style={{background: x.color, transform: "scaleX(" + progress(x.v,x.target) + ")"}} /></div>
            </li>)}
          </ul>
        </div>
      </div>
      <div className="iam-day-actions">
        {next && (plan?.items.some(i => i.meal === next && !i.logged) && !d.meals.find(m => m.meal === next)?.entries.some(e => e.pending) ? <a href={`#plan-${next}`}>Voir mon {MEAL_LABEL[next].toLowerCase()} prévu</a> : <Link href={`/app/journal?repas=${next}&ajouter=1`}><Ico d={ICONS.plus} size={18} />Noter mon {MEAL_LABEL[next].toLowerCase()}</Link>)}
        <a href="#habitudes" aria-label={`Eau, ${d.habits.waterCups} verres sur ${d.habits.waterTargetCups}. Voir mes habitudes`}><Ico d={ICONS.water} size={18} />{d.habits.waterCups} / {d.habits.waterTargetCups} verres</a>
      </div>
      <div className="iam-day-links">
        <Link href="/app/journal"><Ico d={ICONS.planMeal} size={19} />Journal alimentaire</Link>
        <Link href="/app/entrainement"><Ico d={DUMBBELL} size={19} /><span>{move.state === "free" ? "Bouger" : "Entraînement"}<small>{move.label}</small></span></Link>
      </div>
    </section>
  );
}

/** The weekly coach tip and the protein challenge (days at the protein target over the last 7 days). */
function CoachCard({ date, d, move, quiet, guided, next, actions, training, premium, reload }: {
  next: MainMeal | null; actions: TodayPlan; training: TrainingDay | null | undefined; premium: boolean; reload: () => void;
  date: string; d: Dashboard; move: Move; guided: boolean; quiet: boolean }) {
  const [w, setW] = useState<WeekRecap | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    api.weekRecap(date).then(v => { if (live) setW(v); }).catch(() => { if (live) setW(null); });
    return () => { live = false; };
  }, [date, d]);
  const goal = 5, done = Math.min(w?.daysProteinOk ?? 0, goal);
  const planned = training !== undefined && next && actions.plan?.items.some(i => i.meal === next && !i.logged);
  const upcoming = training?.planned.find(x => !x.entryId)?.item;
  const last = training?.entries.at(-1);
  const available = d.targets && !d.targets.lowKcalAlert && d.targets.targetKcal > d.consumed.kcal;
  const showMeals = training !== undefined && next && !quiet && available && actions.plan && !planned;
  const finished = move.state === "done" && !quiet && last;
  // The first-week card already says what to do next: one voice at a time. A session planned today is still worth its line.
  const focus = dailyCoach({
    state: training === null ? "unavailable" : move.state, remaining: move.planned - move.done, started: move.done > 0, guided, quiet,
    logged: d.meals.some(m => m.entries.length > 0),
    kcal: d.targets && available ? Math.round(d.targets.targetKcal - d.consumed.kcal) : null,
    protein: d.targets ? Math.round(d.targets.proteinRefG - d.consumed.proteinG) : null,
  });
  return (
    <>
      <section aria-label="Ton coach" className="iam-coach app-rise">
        <div className="iam-coach-top">
          <div className="iam-kicker"><Ico d={ICONS.bulb} size={17} /> Ton coach <span>Aujourd’hui</span></div>
          {focus && <>
            <h2>{focus.title}</h2>
            {upcoming && move.state === "todo"
              ? <p>{focus.detail} À suivre : {upcoming.exercise.name} · {doseText(upcoming.exercise.measure, upcoming.sets, upcoming.amount)}</p>
              : !finished || focus.href !== "/app/progres" ? <p>{focus.detail}</p> : null}
          </>}
          {training !== undefined && !focus && <h2>{planned && !quiet ? "Ton menu est prêt" : showMeals ? "Qu’est-ce qu’on mange?" : "Ta semaine en bref"}</h2>}
          {finished && <p>{move.minutes > 0 ? move.minutes + " min d’activité. " : ""}Retrouve {finished.exercise.name} dans le détail de ta séance.</p>}
          {focus && focus.href !== "#repas-du-jour" && <Link className="iam-action" href={finished && focus.href === "/app/progres" ? "/app/entrainement" : focus.href}>
            {finished && focus.href === "/app/progres" ? "Revoir ma séance" : focus.label} <span aria-hidden>→</span>
          </Link>}
          {planned && next && !quiet ? <a className="iam-idea" href={`#plan-${next}`}>Mon {MEAL_LABEL[next].toLowerCase()} prévu <span aria-hidden>↓</span></a>
            : showMeals && next ? <CoachMeals key={next} d={d} next={next} reload={reload} />
            : focus?.href === "#repas-du-jour" && <a className="iam-idea" href={focus.href}>{focus.label} ↓</a>}
          {finished && focus?.href !== "/app/progres" && <Link className="iam-session" href="/app/entrainement">Revoir ma séance →</Link>}
          {!quiet && training?.planId && (move.state === "done" || move.state === "rest") &&
            <UpcomingSession key={training.planId} date={date} planId={training.planId} />}
        </div>
        {w ? <CoachWeek key={w.from + "-" + w.daysLogged} week={w} premium={premium} /> : w === null
          ? <Link href="/app/semaine" className="block p-5 font-semibold">Bilan indisponible · Revoir ma semaine →</Link>
          : <Skeleton className="h-24" />}
      </section>
      {w && <section aria-label="Défi protéines" className="app-rise rounded-[28px] border border-spruce/[0.07] bg-white/90 p-5 [animation-delay:.1s]">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#8a5410]">Défi de la semaine</p>
          <b className="text-sm tabular-nums text-leaf-dark">{done}/{goal}</b>
        </div>
        <p className="mt-1 font-semibold">{goal} jours à ta cible de protéines</p>
        <div className="mt-3 flex gap-1.5" aria-hidden>
          {Array.from({ length: goal }, (_, i) => (
            <span key={i} className={`h-2 flex-1 rounded-full ${i < done ? "bg-leaf" : "bg-spruce/[0.08]"}`} />
          ))}
        </div>
        <p className="mt-2 text-[13px] text-spruce/60">{done >= goal ? "Défi réussi! Badge « Costaud » en route." : `Sur les 7 derniers jours. Encore ${goal - done} jour${goal - done > 1 ? "s" : ""}.`}</p>
      </section>}
    </>
  );
}

/** History is read-only. Remount the detail for each date so a slow response cannot replace another day. */
function RecentDays({ d, training }: { d: Dashboard; training: TrainingDay | null | undefined }) {
  const [selected, select] = useState(d.date);
  return (
    <section className="iam-history" aria-label="Mes 7 derniers jours">
      <header>
        <h2>Mes 7 derniers jours</h2>
        <Link href="/app/progres">Progrès <Ico d={ICONS.chevR} size={15}/></Link>
      </header>
      <div role="group" aria-label="Choisir une journée">
        {Array.from({length:7},(_,i)=>{
          const date = addDays(d.date,i-6);
          const local = fromISO(date);
          return <button key={date} type="button" aria-label={longDate(date)} aria-pressed={selected === date}
            aria-current={date === d.date ? "date" : undefined} onClick={()=>select(date)}>
            {local.toLocaleDateString("fr-CA",{weekday:"short"}).replace(".","")}
            <b>{local.getDate()}</b>
          </button>;
        })}
      </div>
      <div aria-live="polite" aria-atomic="true">
        {selected === d.date
          ? <DayDetail date={selected} meals={d.meals} kcal={d.consumed.kcal} training={training} />
          : <PreviousDay key={selected} date={selected} />}
      </div>
    </section>
  );
}

function PreviousDay({date}: {date:string}) {
  const [journal,setJournal] = useState<JournalDay | null>();
  const [activity,setActivity] = useState<TrainingDay | null>();
  useEffect(()=>{
    let active = true;
    api.journal(date).then(j=>{if(active)setJournal(j.date===date ? j : null);}).catch(()=>{if(active)setJournal(null);});
    trainingApi.day(date).then(t=>{if(active)setActivity(t.date===date ? t : null);}).catch(()=>{if(active)setActivity(null);});
    return ()=>{active=false;};
  },[date]);
  return <DayDetail date={date} meals={journal ? journal.meals : journal} kcal={journal?.totals.kcal} training={activity}/>;
}

function DayDetail({date,meals,kcal,training}: {
  date:string; meals:Dashboard["meals"] | null | undefined; kcal?:number; training:TrainingDay | null | undefined;
}) {
  const logged = meals?.some(m=>m.entries.length>0);
  return <div className="iam-history-detail">
    <p>{date === todayISO() ? "Aujourd’hui" : longDate(date)}</p>
    <div><Ico d={ICONS.planMeal} size={17}/>{meals === undefined ? "Chargement…" : !meals ? "Journal indisponible" :
      logged ? nf0.format(kcal ?? 0)+" kcal" : "Aucun repas noté"}</div>
    <div><Ico d={DUMBBELL} size={17}/>{training === undefined ? "Chargement…" : !training ? "Activité indisponible" :
      training.minutes > 0 ? nf0.format(training.minutes)+" min" : training.entries.length ? "Activité notée" : "Aucune activité notée"}</div>
    <Link href={`/app/journal?date=${date}`}>Journal du jour <Ico d={ICONS.chevR} size={15}/></Link>
  </div>;
}

/** Two columns on mobile, four on desktop. The next empty meal is highlighted with the protein to aim for. */
function MealsGrid({ copyNotice, actions, d, yesterday, onSame, hour }: { copyNotice: string; actions: TodayPlan; d: Dashboard; yesterday: JournalDay | null; onSame: (m: MealType) => void; hour: number }) {
  const plan = actions.plan;
  const main = d.meals.filter((x) => x.meal !== "Snack");
  const next = mealMoment(emptyMeals(d), hour).next;
  const t = d.targets;
  const emptyMain = main.filter((x) => x.entries.length === 0).length;
  const aim = t && emptyMain > 0 ? Math.max(0, Math.round((t.proteinRefG - d.consumed.proteinG) / emptyMain)) : 0;
  return (
    <section id="repas-du-jour" aria-label="Repas" className="scroll-mt-24 mt-2 lg:mt-1">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="font-display text-[1.2rem] font-bold tracking-[-0.01em]">Repas d’aujourd’hui</h2>
        <Link href="/app/journal" className="text-sm font-semibold text-leaf hover:underline">Voir le journal</Link>
      </div>
      {plan?.planId && <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sprout px-4 py-3 text-sm">
        <Link href="/app/plans" className="min-w-0 font-bold underline underline-offset-4 [overflow-wrap:anywhere]">{plan.planName || "Mon plan"}</Link>
        <span>{plan.items.length ? `${plan.items.filter(i => i.logged).length} / ${plan.items.length} aliments notés` : "Aucun aliment prévu aujourd’hui"}</span>
      </div>}
      {copyNotice && <p role="status" className="mb-3 text-sm font-semibold">{copyNotice}</p>}
      {actions.notice && <p role="status" className="mb-3 text-sm font-semibold">{actions.notice}</p>}
      <ul className={plan?.items.length ? "grid grid-cols-2 gap-3" : "grid grid-cols-2 gap-3 md:grid-cols-4"}>
        {d.meals.map((m, i) => {
          const prev = yesterday?.meals.find((x) => x.meal === m.meal);
          const label = MEAL_LABEL[m.meal];
          const add = `/app/journal?repas=${m.meal}&ajouter=1`;
          const isNext = m.meal === next;
          const items = plan?.items.filter(item => item.meal === m.meal) ?? [];
          const remaining = items.filter(item => !item.logged);
          if (remaining.length && !m.entries.some(e => e.pending)) return (
            <PlannedMeal key={m.meal + plan?.planId + signature(remaining)} day={m} items={items} next={isNext} actions={actions} />
          );
          const cls = "app-rise flex min-h-[148px] min-w-0 flex-col rounded-[22px] p-3 sm:p-4" +
            (plan?.items.length && d.meals.filter(x => !plan.items.some(i => i.meal === x.meal && !i.logged)).length !== 2 ? " col-span-2 md:col-span-1" : "");
          return (
            <li key={m.meal} data-next={isNext ? "" : undefined} className={`${cls} ${isNext ? "bg-spruce text-white" : m.entries.length ? "border border-spruce/[0.07] bg-white" : "border border-dashed border-spruce/15 bg-white/60"}`} style={{ animationDelay: `${0.05 * i}s` }}>
              <p className={`text-[11px] font-bold uppercase tracking-[0.12em] ${isNext ? "text-[#b6e59e]" : "text-spruce/60"}`}>{label}</p>
              {!!items.length && !remaining.length && <p className="mt-1 text-xs font-bold">Plan noté ✓</p>}
              {isNext && <p className="mt-0.5 text-[12px] font-semibold text-white/70">À venir</p>}
              {m.entries.length > 0 ? (
                <>
                  <p className="mt-2 font-display text-[1.6rem] font-bold leading-none tabular-nums">{nf0.format(m.totals.kcal)}</p>
                  <p className="text-[12px] text-spruce/60">kcal · {m.entries.length} aliment{m.entries.length > 1 ? "s" : ""}</p>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-1 pt-2">
                    <FoodStack size={24} foods={m.entries.map((e) => e.food)} />
                    <Link href={add} aria-label={`Ajouter au ${label.toLowerCase()}`} className="app-press ml-auto grid h-11 w-11 place-items-center rounded-full bg-sprout-2 text-leaf-dark"><Ico d={ICONS.plus} size={16} /></Link>
                  </div>
                </>
              ) : (
                <>
                  <p className={`mt-2 text-[14px] leading-snug ${isNext ? "" : "text-spruce/65"}`}>
                    {isNext && aim > 0 ? <>Vise <b>{aim} g</b> de protéines</> : m.meal === "Snack" ? "Une petite faim?" : "Rien encore"}
                  </p>
                  <div className="mt-auto flex flex-col items-start gap-1.5 pt-3">
                    {prev && prev.entries.length > 0 && (
                      <button type="button" onClick={() => onSame(m.meal)} className={`app-press inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 text-[13px] font-bold ${isNext ? "bg-white/10 text-white" : "bg-sprout-2 text-leaf-dark"}`}>
                        <Ico d={ICONS.redo} size={14} />Comme hier
                      </button>
                    )}
                    <Link href={add} aria-label={`Ajouter au ${label.toLowerCase()}`} className={`app-press inline-flex min-h-11 items-center gap-1 text-sm font-bold ${isNext ? "text-[#b6e59e]" : "text-leaf-dark"}`}>
                      <Ico d={ICONS.plus} size={16} />Ajouter
                    </Link>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Sunday evening to Tuesday: the week as a story to watch and share. Only when that week has at least one
 * day logged: "Ta semaine est prête" over an empty week was a promise the story could not keep.
 */
function StoryCard() {
  const [ready, setReady] = useState(false);
  useEffect(() => { api.weekStory(storyEnd()).then((s) => setReady(s.daysLogged > 0)).catch(() => {}); }, []);
  if (!ready) return null;
  return (
    <Link href="/app/semaine" className="app-rise app-press relative mt-4 flex items-center gap-4 overflow-hidden rounded-[28px] bg-[#5e3f68] p-5 text-white lg:mt-5">
      <span aria-hidden className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-[#7d5a86]" />
      <span aria-hidden className="absolute right-16 top-10 h-12 w-12 rounded-full bg-[#f2b75a]" />
      <span className="relative flex shrink-0 gap-1" aria-hidden>
        <span className="h-14 w-2.5 rounded-full bg-[#b6e59e]" /><span className="h-14 w-2.5 rounded-full bg-[#f2b75a]" /><span className="h-14 w-2.5 rounded-full bg-white/40" />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block text-[12px] font-bold uppercase tracking-[0.14em] text-[#e7cdef]">Nouveau</span>
        <span className="block font-display text-[1.35rem] font-bold leading-tight">Ta semaine est prête</span>
        <span className="block text-sm text-[#e7cdef]">Ton résumé en 5 écrans, à partager en story.</span>
      </span>
      <Ico d={ICONS.chevR} size={20} className="relative shrink-0" />
    </Link>
  );
}

type Moment2 = { kicker: string; title: string; text: string; badge?: Badge };

/**
 * Full-screen moment: a badge just unlocked (compared with the badges already seen on this device), else the
 * first time today the protein target or all habits are reached. One per visit.
 */
function Celebrate({ d }: { d: Dashboard }) {
  const [m, setM] = useState<Moment2 | null>(null);
  useEffect(() => {
    let cancelled = false;
    const store = (k: string, v?: string) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private mode */ } return null; };
    const once = (k: string) => { const key = `iam:celebrated:${d.date}:${k}`; if (store(key)) return false; store(key, "1"); return true; };
    const show = (x: Moment2) => { if (cancelled) return; setM(x); navigator.vibrate?.([40, 60, 40]); };
    const daily = () => {
      const t = d.targets;
      if (t && d.consumed.proteinG >= t.proteinRefG && once("protein"))
        show({ kicker: "Cible atteinte", title: "Protéines : cible atteinte!", text: `${nf0.format(d.consumed.proteinG)} g aujourd'hui. C'est ce qui nourrit tes muscles et tient la faim loin plus longtemps.` });
      else if (d.habits.total > 0 && d.habits.done >= d.habits.total && once("habits"))
        show({ kicker: "Journée parfaite", title: "Toutes tes habitudes!", text: "Eau, sommeil, mouvement : tout est coché. C'est comme ça que les résultats arrivent." });
    };
    api.badges().then((list) => {
      const earned = list.filter((b) => b.earned).map((b) => b.code);
      const raw = store("iam:badges:seen");
      store("iam:badges:seen", JSON.stringify(earned));
      // First visit on this device: remember what is already earned, without a parade of old badges.
      const seen: string[] = raw ? JSON.parse(raw) : earned;
      const fresh = list.find((b) => b.earned && !seen.includes(b.code));
      if (fresh) show({ kicker: `Badge débloqué · ${fresh.name}`, title: fresh.name + "!", text: CHEER[fresh.code] ?? fresh.description, badge: fresh });
      else daily();
    }).catch(daily);
    return () => { cancelled = true; };
  }, [d]);
  useEffect(() => {
    if (!m) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setM(null); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [m]);
  if (!m) return null;
  const close = () => setM(null);
  async function share() {
    const text = `${m!.title} ${d.streak > 1 ? `${d.streak} jours de suite ` : ""}avec I AM NUTRITION.`;
    try { if (navigator.share) await navigator.share({ text, url: location.origin }); else await navigator.clipboard.writeText(text); } catch { /* cancelled */ }
  }
  // Portal: the page wrapper is its own stacking context, the dialog must cover the header and the tab bar.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="celebrate-title" className="fixed inset-0 z-50 grid place-items-center bg-spruce px-6 text-white sheet-fade">
      <Confetti />
      <div className="relative flex w-full max-w-sm flex-col items-center text-center">
        {m.badge ? (
          <span className="celebrate-medal rounded-full shadow-[0_0_0_12px_rgba(242,183,90,.18),0_0_0_28px_rgba(242,183,90,.08)]"><BadgeMedal b={m.badge} size={160} /></span>
        ) : (
          <span className="celebrate-medal grid h-40 w-40 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffe1a6,#e9a23b_70%)] shadow-[0_0_0_12px_rgba(242,183,90,.18),0_0_0_28px_rgba(242,183,90,.08)]">
            <Ico d={ICONS.check} size={64} className="text-[#5a3404]" />
          </span>
        )}
        <p className="mt-9 text-[13px] font-bold uppercase tracking-[0.14em] text-citrus">{m.kicker}</p>
        <h2 id="celebrate-title" className="mt-2 font-display text-[2.3rem] font-bold leading-[1.02] tracking-[-0.02em]">{m.title}</h2>
        <p className="mt-3 text-[17px] leading-relaxed text-[#c9e3b8]">{m.text}</p>
        {m.badge && <Link href="/app/badges" onClick={close} className="mt-3 text-sm font-bold text-[#b6e59e] underline">Voir mes badges</Link>}
        {d.streak > 1 && <p className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-2 text-sm font-bold"><FlameIcon />{d.streak} jours de suite</p>}
        <button type="button" onClick={share} className="app-press mt-10 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full bg-citrus text-[17px] font-extrabold text-[#3a2204]">
          <Ico d={ICONS.download} size={19} className="rotate-180" />Partager ma victoire
        </button>
        <button type="button" autoFocus onClick={close} className="app-press mt-3 min-h-[54px] w-full rounded-full border border-white/25 text-base font-bold">Continuer</button>
      </div>
    </div>,
    document.body,
  );
}

const CONFETTI = ["#f2b75a", "#d3a8df", "#5fbf63", "#e98b6d", "#b6e59e", "#ffffff"];
function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 36 }, (_, i) => (
        <span key={i} className="confetti" style={{
          left: `${(i * 37) % 100}%`, background: CONFETTI[i % CONFETTI.length],
          width: i % 3 ? 8 : 11, height: i % 3 ? 16 : 11, borderRadius: i % 3 ? 3 : 99,
          animationDelay: `${(i % 12) * 0.12}s`, animationDuration: `${2.6 + (i % 5) * 0.35}s`,
        }} />
      ))}
    </div>
  );
}

/** Latest weight, change over 30 days and a small curve. */
function WeightCard({ d, wait }: { d: Dashboard; wait: boolean }) {
  const [hist, setHist] = useState<WeightHistory | null>(null);
  useEffect(() => { api.weight(30).then(setHist).catch(() => {}); }, []);
  const change = d.weightChange30dKg;
  return (
    <Card className="app-rise flex flex-col [animation-delay:.04s]">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold">Poids</h2>
        <Link href="/app/progres#poids" className="text-sm font-semibold text-leaf hover:underline">Voir mes progrès</Link>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-display text-[2.5rem] font-extrabold leading-none tracking-tight tabular-nums">{wait ? <span className="skeleton block h-10 w-32" /> : d.latestWeightKg ? fmtWeight(d.latestWeightKg, d.unitSystem) : "—"}</span>
        {change !== null && change !== 0 && (
          <span className="inline-flex h-7 items-center gap-1 rounded-full bg-sprout-2 px-2.5 text-[13px] font-bold text-[#235c26]">
            <Ico d={change < 0 ? ICONS.down : ICONS.up} size={13} />{fmtWeightDelta(change, d.unitSystem).replace(/^[+−]/, "")} en 30 jours
          </span>
        )}
      </div>
      {hist && hist.entries.length >= 2 ? <Sparkline points={hist.entries.map((e) => e.weightKg)} /> : <div className="flex-1" />}
      <Link href="/app/progres?pesee=1" className="app-press btn-ghost mt-4 min-h-12 w-full justify-center border-spruce/15 bg-white"><Ico d={ICONS.scale} size={18} />Ajouter une pesée</Link>
    </Card>
  );
}

function Sparkline({ points }: { points: number[] }) {
  const w = 320, h = 70, pad = 6;
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const xy = points.map((v, i) => [pad + (i * (w - 2 * pad)) / (points.length - 1), pad + ((max - v) / span) * (h - 2 * pad - 8)] as const);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const last = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="mt-4 block h-[70px] w-full flex-1 lg:min-h-[90px]" aria-hidden>
      <path d={`${line} L${last[0]} ${h} L${pad} ${h} Z`} fill="#e3f1dc" />
      <path d={line} fill="none" stroke="#3e8e41" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function TodaySkeleton() {
  return (
    <div role="status" aria-label="Chargement">
      <Skeleton className="h-4 w-36" />
      <Skeleton className="mt-2 h-10 w-56" />
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:gap-5">
        <Skeleton className="h-[420px] !rounded-[28px] sm:h-[260px]" />
        <Skeleton className="h-[220px] !rounded-[24px]" />
        <Skeleton className="h-[300px] !rounded-[24px]" />
        <Skeleton className="h-[300px] !rounded-[24px]" />
      </div>
    </div>
  );
}

/** Water (one tap per glass) and the habit checklist. Optimistic updates, saved right away. */
/** wait: the page still shows the day as last seen on this device. The card is inert until the server's day is here, so a tap is never
 * counted from an old total. */
function HabitsCard({ date, initial, wait, onChange }: { date: string; initial: Habits; wait: boolean; onChange: (h: Habits) => void }) {
  const [h, setH] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const confirmed = useRef(initial);
  const pending = useRef<Habits | null>(null);
  const sending = useRef(false);
  const waited = useRef(wait);
  useEffect(() => { if (waited.current && !wait) { waited.current = false; confirmed.current = initial; setH(initial); } }, [wait, initial]);

  const checked = (day: Habits) => day.habits.filter(x => x.done && x.code !== "water").map(x => x.code);
  // Pending taps are based on what was displayed, not on any unseen server merge.
  async function flush(fasting?: boolean) {
    if (sending.current) return;
    sending.current = true;
    setSaving(true);
    try {
      let displayed = confirmed.current;
      if (fasting !== undefined) confirmed.current = await api.habitSettings(date, fasting);
      while (pending.current) {
        const next = pending.current;
        pending.current = null;
        confirmed.current = await api.putHabits(date, next.waterCups, checked(next),
          { waterCups: displayed.waterCups, habits: checked(displayed) });
        displayed = next;
      }
    } catch (e) {
      pending.current = null;
      setError("La sauvegarde n’a pas fonctionné. Réessaie.");
      if (e instanceof ApiError && e.status === 409) {
        // The conflicting write already returns the current day. No second request
        // during which another tap could be lost.
        const latest = e.body as Habits | undefined;
        if (latest?.date === date && Array.isArray(latest.habits) && Number.isInteger(latest.waterCups)) {
          confirmed.current = latest;
          setError("Cette journée a changé sur un autre appareil. Vérifie les valeurs et refais ta modification.");
        }
      }
    } finally {
      sending.current = false;
      setSaving(false);
      setH(confirmed.current);
      onChange(confirmed.current);
    }
  }
  function save(next: Habits) {
    setError(null);
    setH(next);
    pending.current = next;
    navigator.vibrate?.(12);
    void flush();
  }
  const withWater = (cups: number): Habits => {
    const habits = h.habits.map((x) => (x.code === "water" ? { ...x, done: cups >= h.waterTargetCups } : x));
    return { ...h, waterCups: cups, habits, done: habits.filter((x) => x.done).length };
  };
  const toggle = (code: string): Habits => {
    const habits = h.habits.map((x) => (x.code === code ? { ...x, done: !x.done } : x));
    return { ...h, habits, done: habits.filter((x) => x.done).length };
  };
  const fraction = Math.min(1, h.waterCups / Math.max(1, h.waterTargetCups));
  // Fasting is opt-in: not everyone fasts, so it only counts once the member adds it.
  function setFasting(on: boolean) {
    setError(null);
    void flush(on);
  }

  return (
    <Card className="app-rise [animation-delay:.12s]">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-bold">Habitudes</h2>
        <span className="text-sm font-bold tabular-nums text-spruce/60" aria-live="polite">{h.done} / {h.total}</span>
      </div>
      <div role="group" aria-label="Eau" aria-busy={saving} className="mt-4 rounded-[18px] bg-[#eef5fb] p-3.5">
        <div className="flex items-center justify-between text-[#1d4f7a]">
          <span className="inline-flex items-center gap-2 font-bold"><Ico d={ICONS.water} size={18} />Eau</span>
          <span className="text-sm tabular-nums" aria-live="polite"><b>{h.waterCups}</b> / {h.waterTargetCups} verres</span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button type="button" aria-label="Retirer un verre" disabled={h.waterCups <= 0} onClick={() => save(withWater(h.waterCups - 1))}
            className="app-press grid size-12 shrink-0 place-items-center rounded-2xl bg-white text-2xl font-bold text-[#1d4f7a] disabled:opacity-50">−</button>
          <div aria-hidden className="h-3 flex-1 overflow-hidden rounded-full bg-[#c5dcee]">
            <div className="h-full rounded-full bg-[#226ba9] motion-safe:transition-[width]" style={{ width: (fraction * 100) + "%" }} />
          </div>
          <button type="button" aria-label="Ajouter un verre" disabled={h.waterCups >= 40} onClick={() => save(withWater(h.waterCups + 1))}
            className="app-press grid size-12 shrink-0 place-items-center rounded-2xl bg-[#1d4f7a] text-white disabled:opacity-50"><Ico d={ICONS.plus} size={21} /></button>
        </div>
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-2">
        {h.habits.filter((x) => x.code !== "water").map((x) => (
          <li key={x.code} className="min-w-0">
            <button type="button" role="checkbox" aria-checked={x.done} onClick={() => save(toggle(x.code))}
              className={`app-press flex min-h-14 w-full items-center gap-2.5 rounded-2xl border px-3 py-2 text-left text-sm font-semibold transition-colors ${x.done ? "border-[#b9dba8] bg-[#f1f8ec]" : "border-[#e2e9de] bg-white hover:border-leaf/40"}`}>
              {x.done
                ? <span key="on" className="app-pop grid h-6 w-6 shrink-0 place-items-center rounded-full bg-leaf text-white"><Ico d={ICONS.check} size={14} /></span>
                : <span key="off" className="h-6 w-6 shrink-0 rounded-full border-2 border-[#c5d3be]" />}
              <span className="leading-tight">{x.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" disabled={saving} onClick={() => setFasting(!h.fastingEnabled)}
        className="mt-3 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-leaf hover:underline">
        {h.fastingEnabled ? "Retirer le jeûne de mes habitudes" : <><Ico d={ICONS.plus} size={16} />Tu fais du jeûne? Ajoute-le à tes habitudes</>}
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-[#8a2a20]">{error}</p>}
    </Card>
  );
}


/** Supplements recommended by a linked professional (shown only if there are some). */
function ProRecommendations() {
  const [list, setList] = useState<SharedSupplement[]>([]);
  useEffect(() => { linkApi.sharedSupplements().then(setList).catch(() => {}); }, []);
  if (list.length === 0) return null;
  return (
    <Card className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Recommandé par {list[0].proName}</h2>
        <Link href="/app/plans" className="text-sm font-semibold text-leaf hover:underline">Voir mon plan</Link>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {list.map((s) => (
          <li key={s.productId + s.proName} className="rounded-2xl border border-spruce/10 bg-white px-4 py-3">
            <div className="font-semibold">{s.productName}</div>
            {s.note && <div className="text-sm text-spruce/65">{s.note}</div>}
          </li>
        ))}
      </ul>
      <Link href="/#supplements" className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold text-leaf hover:underline">Voir les suppléments</Link>
    </Card>
  );
}
