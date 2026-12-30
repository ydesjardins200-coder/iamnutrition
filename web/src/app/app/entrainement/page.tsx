"use client";

import { Movement, PlanCover } from "@/components/training/TrainingVisual";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorNote, ICONS, Ico, PageHead, Sheet, Skeleton, Spinner, Toast, nf0, useActiveInView } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { ProPlanCard, TRAINING_HREF } from "@/components/app/ProPlans";
import { LockLink } from "@/components/app/PremiumPrompts";
import { ExerciseProgress } from "@/components/training/ExerciseProgress";
import { ExerciseDetails, ExercisePicker } from "@/components/training/ExercisePicker";
import { FeelingPicker } from "@/components/training/Feeling";
import { HealthBanner } from "@/components/training/HealthBanner";
import { ApiError, api, can, type UnitSystem } from "@/lib/api";
import { addDays, longDate, todayISO } from "@/lib/day";
import { kgToLb } from "@/lib/format";
import { upgradeHref } from "@/lib/carry";
import { savedSession, sendLeftovers } from "@/lib/session";
import {
  EQUIPMENT_LABEL, FEELING_LABEL, GOAL_LABEL, KINDS, KIND_LABEL, LEVEL_LABEL, MUSCLE_LABEL, PLACE_LABEL, doseText, loadText, trainingApi,
  type ExerciseInfo, type ExerciseKind, type Feeling, type ProgramCard, type TrainingDay, type WorkoutEntry, type WorkoutPlanSummary,
} from "@/lib/training";

const LB = 0.45359237;
type View = "jour" | "plans" | "programmes" | "exercices";
const VIEWS: [View, string][] = [["jour", "Ma journée"], ["plans", "Mes plans"], ["programmes", "Programmes"], ["exercices", "Exercices"]];

/** Volet Entraînement: built like Nutrition — the day (planned session + what was done), my plans, programs, the exercise library. */
function Training() {
  const { me } = useMe();
  const params = useSearchParams();
  const view = (VIEWS.find(([v]) => v === params.get("vue"))?.[0] ?? "jour") as View;
  const bar = useActiveInView(view);
  if (!me.hasProfile) return <Welcome />;
  return (
    <>
      <PageHead title="Entraînement" sub="Tes séances, tes plans et nos programmes, au même endroit que ta nutrition." />
      <nav ref={bar} aria-label="Volet entraînement" className="app-rise relative -mx-1 mb-5 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {VIEWS.map(([v, label]) => (
          <Link key={v} href={v === "jour" ? "/app/entrainement" : `/app/entrainement?vue=${v}`} aria-current={view === v ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold transition-colors ${view === v ? "bg-[#1d4f7a] text-white" : "bg-white text-spruce ring-1 ring-spruce/10 hover:ring-[#1d4f7a]/40"}`}>
            {label}
          </Link>
        ))}
      </nav>
      <HealthBanner />
      {view === "jour" && <Day autoAdd={params.get("ajouter") === "1"} />}
      {view === "plans" && <MyPlans />}
      {view === "programmes" && <Programs />}
      {view === "exercices" && <Library />}
    </>
  );
}

// ---------- Ma journée ----------

function Day({ autoAdd }: { autoAdd: boolean }) {
  const { me } = useMe();
  const [date, setDate] = useState(todayISO());
  const [day, setDay] = useState<TrainingDay | null>(null);
  const [unit, setUnit] = useState<UnitSystem>("Imperial");
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(autoAdd);
  const [draft, setDraft] = useState<{ exercise: ExerciseInfo; entry?: WorkoutEntry } | null>(null);
  const [feeling, setFeeling] = useState<WorkoutEntry | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const today = todayISO();
  /** A guided session left on the way, on this phone. */
  const [started, setStarted] = useState(false);
  useEffect(() => setStarted(savedSession(today) !== null), [today]);

  const load = useCallback(() => {
    trainingApi.day(date).then((d) => { setDay(d); setError(null); }).catch(() => setError("Impossible de charger ta journée."));
  }, [date]);
  useEffect(() => { setDay(null); load(); }, [load]);
  useEffect(() => { sendLeftovers(today).then((sent) => { if (sent) { setStarted(false); load(); } }); }, [today, load]);
  useEffect(() => { api.getProfile().then((p) => setUnit(p.unitSystem ?? "Imperial")).catch(() => {}); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2600); return () => clearTimeout(t); }, [toast]);

  async function act(p: Promise<unknown>, msg?: string) {
    try { await p; if (msg) setToast(msg); load(); } catch (e) { setError(e instanceof ApiError ? e.message : "Impossible d'enregistrer. Réessaie."); }
  }

  const planned = day?.planned ?? [];
  const left = planned.filter((p) => !p.entryId).length;
  const planHref = day?.planId ? (day.proName ? TRAINING_HREF(day.planId) : `/app/entrainement/plans/${day.planId}`) : "";
  return (
    <div className="flex flex-col gap-4">
      <div className="app-rise flex items-center justify-between gap-2 rounded-full bg-white p-1 ring-1 ring-spruce/[0.06]">
        <button type="button" aria-label="Jour précédent" onClick={() => setDate(addDays(date, -1))} className="grid h-11 w-11 place-items-center rounded-full hover:bg-spruce/5"><Ico d={ICONS.chevL} /></button>
        <p className="font-semibold first-letter:uppercase">{date === today ? "Aujourd'hui" : longDate(date)}</p>
        <button type="button" aria-label="Jour suivant" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} className="grid h-11 w-11 place-items-center rounded-full hover:bg-spruce/5 disabled:opacity-30"><Ico d={ICONS.chevR} /></button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <ProPlanCard />
      {!day ? <Skeleton className="h-64 rounded-[28px]" /> : (
        <>
          <section aria-label="Résumé de la journée" className="app-rise grid grid-cols-2 gap-3">
            <div className="rounded-[24px] bg-[#12372a] p-4 text-white">
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-white/60">Dépensé</p>
              <p className="mt-1 font-display text-3xl font-bold">{nf0.format(day.kcal)} <span className="text-base font-semibold text-white/70">kcal</span></p>
            </div>
            <div className="rounded-[24px] bg-white p-4 ring-1 ring-spruce/[0.06]">
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-spruce/55">Durée</p>
              <p className="mt-1 font-display text-3xl font-bold">{nf0.format(day.minutes)} <span className="text-base font-semibold text-spruce/60">min</span></p>
            </div>
            <p className="col-span-2 px-1 text-[12.5px] text-spruce/60">Calculé avec ton poids ({unit === "Metric" ? `${nf0.format(day.weightKg)} kg` : `${nf0.format(kgToLb(day.weightKg))} lb`}). Tes cibles du jour tiennent déjà compte de ta routine (profil) : elles ne changent pas.</p>
          </section>

          {planned.length > 0 ? (
            <section aria-labelledby="seance" className="app-rise rounded-[28px] bg-white p-5 ring-1 ring-spruce/[0.05]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#1d4f7a]">Séance prévue · {day.planName}{day.proName ? ` · par ${day.proName}` : ""}</p>
                  <h2 id="seance" className="font-display text-xl font-bold">{left === 0 ? "Séance terminée. Bravo!" : `${planned.length - left} sur ${planned.length} fait${planned.length - left > 1 ? "s" : ""}`}</h2>
                </div>
                {left > 0 && <button type="button" onClick={() => act(trainingApi.sessionDone(date), "Séance notée")} className={date === today ? "btn-ghost min-h-11 border-spruce/15 bg-white" : "btn-primary min-h-11 !bg-[#1d4f7a] hover:!bg-spruce"}><Ico d={ICONS.check} size={18} />Tout est fait</button>}
              </div>
              {left > 0 && date === today && (
                <Link href="/app/entrainement/seance" className="btn-primary mt-4 min-h-12 w-full justify-center !bg-[#1d4f7a] hover:!bg-spruce">
                  <Ico d={can(me, "guided-session") ? ICONS.clock : ICONS.lock} size={18} />{started ? "Continuer la séance guidée" : "Démarrer la séance guidée"}
                </Link>
              )}
              <ul className="mt-4 flex flex-col gap-2">
                {planned.map(({ item, entryId }) => {
                  const noted = day.feelingFor ? day.entries.find((e) => e.id === entryId) : undefined;
                  return (
                  <li key={item.id} className={`rounded-2xl p-2.5 ${entryId ? "bg-[#e3f0fa]" : "bg-paper"}`}>
                    <div className="flex items-center gap-3">
                    <button type="button" aria-pressed={!!entryId} aria-label={entryId ? `Annuler : ${item.exercise.name}` : `Fait : ${item.exercise.name}`}
                      onClick={() => entryId ? act(trainingApi.removeEntry(entryId)) : act(trainingApi.addEntry({ date, exerciseId: item.exercise.id, planItemId: item.id }))}
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${entryId ? "bg-[#2f6ea3] text-white" : "border-2 border-[#a9c3da] bg-white text-transparent"}`}>
                      <Ico d={ICONS.check} size={20} />
                    </button>
                    <Movement exercise={item.exercise} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-tight">{item.exercise.name}</span>
                      <span className="block text-[13px] text-spruce/60">{doseText(item.exercise.measure, item.sets, item.amount)}{item.weightKg ? ` à ${loadText(item.weightKg, unit)}` : ""}{item.note ? ` · ${item.note}` : ""}{item.kcal != null ? ` · ≈\u00a0${nf0.format(item.kcal)}\u00a0kcal` : ""}</span>
                    </span>
                    </div>
                    {noted && (
                      <button type="button" onClick={() => setFeeling(noted)} aria-label={`Dire comment c'était : ${item.exercise.name}`} className="ml-14 mt-1 inline-flex min-h-11 max-w-[calc(100%-3.5rem)] items-center gap-1 text-left text-sm font-semibold text-[#1d4f7a]">
                        <span className="min-w-0 truncate">{noted.feeling ? `${FEELING_LABEL[noted.feeling]}${noted.feelingNote ? ` : « ${noted.feelingNote} »` : ""}` : "C'était comment?"}</span><Ico d={ICONS.chevR} size={16} className="shrink-0" />
                      </button>
                    )}
                  </li>
                  );
                })}
              </ul>
              <Link href={planHref} className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#1d4f7a]">Voir mon plan<Ico d={ICONS.chevR} size={16} /></Link>
            </section>
          ) : day.planId ? (
            <p className="app-rise rounded-2xl bg-white px-4 py-4 text-sm text-spruce/70 ring-1 ring-spruce/[0.06]">
              Jour de repos dans <Link href={planHref} className="font-semibold text-[#1d4f7a] underline">{day.planName}</Link>. Tu peux quand même noter une activité.
            </p>
          ) : (
            <section className="app-rise grid gap-3 sm:grid-cols-2">
              <Link href="/app/entrainement?vue=programmes" className="app-press rounded-[24px] bg-[linear-gradient(120deg,#143a5c,#1d4f7a_60%,#2f6ea3)] p-5 text-white">
                <Ico d={ICONS.sparkle} size={22} className="text-[#cfe3f5]" />
                <span className="mt-3 block font-display text-lg font-bold">Commencer un programme</span>
                <span className="block text-sm text-white/75">Des plans prêts à suivre, pour tous les niveaux.</span>
              </Link>
              <Link href="/app/entrainement?vue=plans" className="app-press rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.06]">
                <Ico d={ICONS.planMeal} size={22} className="text-[#1d4f7a]" />
                <span className="mt-3 block font-display text-lg font-bold">Créer mon plan</span>
                <span className="block text-sm text-spruce/65">Tes jours, tes exercices, tes séries.</span>
              </Link>
            </section>
          )}

          <section aria-labelledby="fait" className="app-rise">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 id="fait" className="font-display text-xl font-bold">Ce que tu as fait</h2>
              <button type="button" onClick={() => setPicking(true)} className="btn-primary min-h-11"><Ico d={ICONS.plus} size={18} />Ajouter</button>
            </div>
            {day.entries.length === 0 ? (
              <p className="rounded-2xl bg-white/70 px-4 py-5 text-center text-sm text-spruce/60 ring-1 ring-spruce/[0.06]">Rien de noté pour l&apos;instant. Une marche compte aussi!</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {day.entries.map((e) => (
                  <li key={e.id}>
                    <button type="button" onClick={() => setDraft({ exercise: e.exercise, entry: e })}
                      className="app-press flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left ring-1 ring-spruce/[0.06]">
                      <Movement exercise={e.exercise} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold leading-tight">{e.exercise.name}</span>
                        <span className="block text-[13px] text-spruce/60">
                          {[doseText(e.exercise.measure, e.sets, e.amount), e.weightKg ? (unit === "Metric" ? `${nf0.format(e.weightKg)} kg` : `${nf0.format(kgToLb(e.weightKg))} lb`) : null, `${nf0.format(e.minutes)} min`].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold">{nf0.format(e.kcal)} kcal</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      <ExercisePicker open={picking} onClose={() => setPicking(false)} onPick={(e) => { setPicking(false); setDraft({ exercise: e }); }} />
      <EntrySheet draft={draft} unit={unit} onClose={() => setDraft(null)}
        onSave={(v) => { const d = draft!; setDraft(null); act(d.entry ? trainingApi.updateEntry(d.entry.id, v) : trainingApi.addEntry({ date, exerciseId: d.exercise.id, ...v }), d.entry ? "Modifié" : "Ajouté à ta journée"); }}
        onDelete={() => { const d = draft!; setDraft(null); act(trainingApi.removeEntry(d.entry!.id), "Retiré"); }} />
      <Sheet open={!!feeling} onClose={() => setFeeling(null)} title={feeling?.exercise.name ?? ""}>
        {feeling && <FeelingForm key={feeling.id} entry={feeling} pro={day?.feelingFor ?? ""} onSave={(f, note) => { setFeeling(null); act(trainingApi.feel(date, feeling.planItemId!, f, note), f ? `Dit à ${day?.feelingFor}` : "Retiré"); }} />}
      </Sheet>
      {toast && <Toast>{toast}</Toast>}
    </div>
  );
}

/** For a session noted by hand: the same question as at the end of an exercise in the guided session. */
function FeelingForm({ entry, pro, onSave }: { entry: WorkoutEntry; pro: string; onSave: (f: Feeling | null, note: string) => void }) {
  const [value, setValue] = useState<Feeling | null>(entry.feeling ?? null);
  const [note, setNote] = useState(entry.feelingNote ?? "");
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(value, note); }} className="flex flex-col gap-4">
      <FeelingPicker pro={pro} value={value} note={note} onChange={(f, n) => { setValue(f); setNote(n); }} />
      <button type="submit" disabled={!value && !entry.feeling} className="btn-primary min-h-12 justify-center disabled:opacity-50">Enregistrer</button>
    </form>
  );
}

/** Add or edit one entry: sets × amount (and load) for strength, or minutes for cardio. */
function EntrySheet({ draft, unit, onClose, onSave, onDelete }: {
  draft: { exercise: ExerciseInfo; entry?: WorkoutEntry } | null; unit: UnitSystem; onClose: () => void;
  onSave: (v: { sets?: number; amount?: number; weightKg?: number; minutes?: number }) => void; onDelete: () => void;
}) {
  const ex = draft?.exercise;
  const minutesOnly = ex?.measure === "Minutes";
  const [sets, setSets] = useState("");
  const [amount, setAmount] = useState("");
  const [load, setLoad] = useState("");
  const [minutes, setMinutes] = useState("");
  useEffect(() => {
    if (!draft) return;
    const e = draft.entry;
    setSets(String(e?.sets ?? (minutesOnly ? 1 : 3)));
    setAmount(String(e?.amount ?? (draft.exercise.measure === "Minutes" ? 30 : draft.exercise.measure === "Seconds" ? 30 : 10)));
    setLoad(e?.weightKg ? String(Math.round(unit === "Metric" ? e.weightKg : kgToLb(e.weightKg))) : "");
    setMinutes(e && !minutesOnly ? String(e.minutes) : "");
  }, [draft, minutesOnly, unit]);
  if (!ex) return null;
  const n = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(",", ".")));
  const save = () => {
    const kg = n(load) == null ? undefined : unit === "Metric" ? n(load) : Math.round(n(load)! * LB * 10) / 10;
    if (minutesOnly) onSave({ sets: 1, amount: n(amount), minutes: n(amount) });
    else onSave({ sets: n(sets), amount: n(amount), weightKg: kg, minutes: n(minutes) });
  };
  return (
    <Sheet open={!!draft} onClose={onClose} title={ex.name}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex flex-col gap-3">
        {minutesOnly ? (
          <label className="field"><span>Durée (minutes)</span>
            <input data-autofocus inputMode="numeric" required value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} className="input" />
          </label>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <label className="field"><span>Séries</span><input data-autofocus inputMode="numeric" value={sets} onChange={(e) => setSets(e.target.value.replace(/\D/g, ""))} className="input" /></label>
              <label className="field"><span>{ex.measure === "Seconds" ? "Secondes par série" : "Répétitions"}</span><input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} className="input" /></label>
            </div>
            {ex.equipment !== "None" && ex.measure === "Reps" && (
              <label className="field"><span>Charge ({unit === "Metric" ? "kg" : "lb"}, facultatif)</span><input inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value.replace(/[^\d.,]/g, ""))} className="input" /></label>
            )}
            <label className="field"><span>Durée réelle (minutes, facultatif)</span>
              <input inputMode="numeric" value={minutes} placeholder="Estimée selon tes séries" onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ""))} className="input" />
            </label>
          </>
        )}
        <button type="submit" className="btn-primary min-h-12">{draft?.entry ? "Enregistrer" : "Ajouter à ma journée"}</button>
        {draft?.entry && <button type="button" onClick={onDelete} className="btn-ghost min-h-11 !text-[#a3321f]"><Ico d={ICONS.trash} size={18} />Retirer</button>}
        <details className="mt-1 rounded-2xl bg-white p-4 ring-1 ring-spruce/[0.06]"><summary className="cursor-pointer font-semibold">Comment le faire</summary><div className="mt-3"><ExerciseDetails exercise={ex} /></div></details>
        <ExerciseProgress exercise={ex} />
      </form>
    </Sheet>
  );
}

// ---------- Mes plans ----------

function MyPlans() {
  const { me } = useMe();
  const router = useRouter();
  const [plans, setPlans] = useState<WorkoutPlanSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const allowed = can(me, "training-plans");
  useEffect(() => {
    if (!allowed) { setPlans([]); return; }
    trainingApi.plans().then(setPlans).catch(() => setError("Impossible de charger tes plans."));
  }, [allowed]);

  async function create() {
    setBusy(true);
    try { const p = await trainingApi.createPlan(); router.push(`/app/entrainement/plans/${p.id}`); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Impossible de créer le plan."); setBusy(false); }
  }

  if (!allowed) return (
    <EmptyState icon={ICONS.lock} title="Tes propres plans, avec Premium" actions={<LockLink moment="create-program" href={upgradeHref("plans-entrainement", "/app/entrainement")} className="btn-primary min-h-11">Voir Premium</LockLink>}>
      Crée ta semaine d&apos;entraînement, jour par jour. En attendant, les programmes gratuits sont ouverts à tous.
    </EmptyState>
  );
  return (
    <div className="flex flex-col gap-3">
      {error && <ErrorNote>{error}</ErrorNote>}
      {!plans ? <Spinner /> : plans.length === 0 ? (
        <EmptyState icon={ICONS.planMeal} title="Ta semaine d'entraînement" actions={<>
          <button type="button" disabled={busy} onClick={create} className="btn-primary min-h-11"><Ico d={ICONS.plus} size={18} />Créer mon plan</button>
          <Link href="/app/entrainement?vue=programmes" className="btn-ghost min-h-11">Partir d&apos;un programme</Link>
        </>}>
          Choisis tes jours et tes exercices. Ta séance apparaîtra chaque jour dans « Ma journée ».
        </EmptyState>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2">
            {plans.map((p) => (
              <li key={p.id}>
                <Link href={`/app/entrainement/plans/${p.id}`} className="app-press flex h-full flex-col rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.06] hover:ring-[#1d4f7a]/40">
                  <PlanCover plan={p} inset />
                  <span className="flex items-start justify-between gap-2">
                    <span className="font-display text-lg font-bold leading-tight">{p.name}</span>
                    {p.followed && <span className="shrink-0 rounded-full bg-[#e3f0fa] px-2.5 py-0.5 text-[12px] font-bold text-[#1d4f7a]">Suivi</span>}
                  </span>
                  <span className="mt-1 text-sm text-spruce/65">{p.trainingDays} jour{p.trainingDays > 1 ? "s" : ""} d&apos;entraînement · {p.exercises} exercice{p.exercises > 1 ? "s" : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy} onClick={create} className="btn-ghost min-h-11 self-start"><Ico d={ICONS.plus} size={18} />Nouveau plan</button>
        </>
      )}
    </div>
  );
}

// ---------- Programmes ----------

const GOAL_TONE: Record<string, string> = {
  Start: "from-[#dff1ea] to-[#f4fbf8]", Strength: "from-[#e3f0fa] to-[#f5f9fd]", Muscle: "from-[#efe6f1] to-[#fbf7fc]",
  Cardio: "from-[#fcefd6] to-[#fffaf1]", WeightLoss: "from-[#fbe7e1] to-[#fef7f4]", Mobility: "from-[#eaf4e1] to-[#f7fbf3]",
};

function Programs() {
  const [list, setList] = useState<ProgramCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { trainingApi.programs().then(setList).catch(() => setError("Impossible de charger les programmes.")); }, []);
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!list) return <Spinner />;
  if (list.length === 0) return <EmptyState icon={ICONS.sparkle} title="Programmes à venir">L&apos;équipe prépare les premiers programmes.</EmptyState>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {list.map((p) => (
        <li key={p.id}>
          <Link href={`/app/entrainement/programmes/${p.id}`} className={`app-press flex h-full flex-col rounded-[24px] bg-gradient-to-br p-5 ring-1 ring-spruce/[0.05] ${GOAL_TONE[p.goal] ?? ""}`}>
                  <PlanCover plan={p} inset />
            <span className="flex flex-wrap gap-1.5 text-[12px] font-bold">
              <span className="rounded-full bg-white/80 px-2.5 py-0.5">{GOAL_LABEL[p.goal]}</span>
              <span className="rounded-full bg-white/80 px-2.5 py-0.5">{LEVEL_LABEL[p.level]}</span>
              <span className="rounded-full bg-white/80 px-2.5 py-0.5">{PLACE_LABEL[p.place]}</span>
              {p.isFree ? <span className="rounded-full bg-leaf-dark px-2.5 py-0.5 text-white">Gratuit</span>
                : p.locked ? <span className="rounded-full bg-citrus px-2.5 py-0.5 text-[#3a2204]">Premium</span> : null}
            </span>
            <span className="mt-3 font-display text-xl font-bold leading-tight">{p.name}</span>
            <span className="mt-1 text-sm text-spruce/70">{p.summary}</span>
            <span className="mt-3 text-[13px] font-semibold text-spruce/60">{p.sessionsPerWeek} séance{p.sessionsPerWeek > 1 ? "s" : ""} par semaine · {p.weeks} semaine{p.weeks > 1 ? "s" : ""} · Par {p.authorName}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ---------- Exercices ----------

function Library() {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<ExerciseKind | "">("");
  const [list, setList] = useState<ExerciseInfo[] | null>(null);
  const [detail, setDetail] = useState<ExerciseInfo | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => { trainingApi.exercises({ q: q.trim() || undefined, kind: kind || undefined }).then(rows => { if (live) setList(rows); }).catch(() => { if (live) setList([]); }); }, q ? 200 : 0);
    return () => { live = false; clearTimeout(t); };
  }, [q, kind]);
  return (
    <div>
      <label className="relative block max-w-md">
        <span className="sr-only">Chercher un exercice</span>
        <Ico d={ICONS.search} size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-spruce/50" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un exercice" className="input !pl-10" />
      </label>
      <div role="group" aria-label="Type d'exercice" className="mt-3 flex flex-wrap gap-1.5">
        {(["", ...KINDS] as const).map((k) => (
          <button key={k || "all"} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={`min-h-10 rounded-full px-4 text-[13px] font-semibold ${kind === k ? "bg-spruce text-white" : "bg-white text-spruce ring-1 ring-spruce/10"}`}>{k ? KIND_LABEL[k] : "Tout"}</button>
        ))}
      </div>
      {!list ? <Spinner /> : !list.length ? <p className="mt-5" role="status">Aucun exercice trouvé. Essaie un autre nom ou filtre.</p> : (
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => setDetail(e)} className="app-press flex h-full w-full flex-col overflow-hidden rounded-[20px] bg-white text-left shadow-sm ring-1 ring-spruce/[0.06] hover:ring-leaf-dark">
                <Movement exercise={e} size="card" />
                <span className="w-full p-3 [overflow-wrap:anywhere]">
                  <span className="block text-[15px] font-bold leading-tight">{e.name}</span>
                  <span className="mt-1 block text-[12px] text-spruce/60">{MUSCLE_LABEL[e.muscle]} · {EQUIPMENT_LABEL[e.equipment]}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.name ?? ""}>
        {detail && <>
          <div className="mb-5"><ExerciseProgress exercise={detail} offer /></div>
          <ExerciseDetails exercise={detail} />
          <Link href="/app/entrainement?ajouter=1" className="btn-primary mt-5 min-h-12 w-full">Noter un exercice aujourd&apos;hui</Link>
        </>}
      </Sheet>
    </div>
  );
}

export default function Page() {
  return <Suspense fallback={<Spinner />}><Training /></Suspense>;
}
