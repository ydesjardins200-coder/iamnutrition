"use client";

import { ExercisePicker } from "@/components/training/ExercisePicker";
import { ExerciseProgress } from "@/components/training/ExerciseProgress";
import { Movement } from "@/components/training/TrainingVisual";
import { MUSCLE_LABEL, type ExerciseInfo } from "@/lib/training";
import { upgradeHref } from "@/lib/carry";
import { MonthRhythm, WeeklyRhythm } from "@/components/app/WeeklyRhythm";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { WeightChart } from "@/components/app/WeightChart";
import { BottomAction, Card, CardTitle, EmptyState, ErrorNote, ICONS, Ico, PageHead, Sheet, Spinner, fmtWeight, fmtWeightDelta, nf1 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { ProgramCard } from "@/components/plans/ProgramCard";
import { WeekRecapCard } from "@/components/app/WeekRecap";
import { useMe } from "@/components/MeProvider";
import { api, can, type Badge, type UnitSystem, type WeightHistory } from "@/lib/api";
import { BadgeMedal } from "@/components/app/Badges";
import { shortDate, todayISO } from "@/lib/day";
import { kgToLb, lbToKg } from "@/lib/format";

const RANGES = [[30, "30 jours"], [90, "3 mois"], [365, "1 an"]] as const;

function Progress() {
  const { me } = useMe();
  const router = useRouter();
  const params = useSearchParams();
  const [days, setDays] = useState<number>(90);
  const [h, setH] = useState<WeightHistory | null>(null);
  const [unit, setUnit] = useState<UnitSystem>("Imperial");
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<"semaine" | "poids" | "mois" | "records">("semaine");
  useEffect(() => { if (location.hash === "#poids") setTab("poids"); }, []);

  const load = useCallback((n: number) => api.weight(n).then(setH).catch(() => setError("Impossible de charger ton suivi.")), []);
  useEffect(() => { if (me.hasProfile) { load(days); } }, [me.hasProfile, days, load]);
  useEffect(() => { if (me.hasProfile) api.getProfile().then((p) => setUnit(p.unitSystem ?? "Imperial")).catch(() => {}); }, [me.hasProfile]);
  useEffect(() => { if (params.get("pesee") === "1") { setAdding(true); setTab("poids"); router.replace("/app/progres", { scroll: false }); } }, [params, router]);

  if (!me.hasProfile) return <Welcome />;

  return (
    <>
      <PageHead title="Progrès" action={<button type="button" onClick={() => setAdding(true)} className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Ajouter une pesée</button>} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {can(me, "plan-templates") && <ProgramCard key={h?.latest ?? "none"} unit={unit} />}
      <div role="tablist" aria-label="Vue" className="mb-4 grid grid-cols-2 gap-1 rounded-[24px] border border-spruce/[0.06] bg-white/80 p-1 backdrop-blur sm:grid-cols-4">
        {([["semaine", "Ma semaine"], ["mois", "Mon mois"], ["poids", "Mon poids"], ["records", "Mes records"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`app-press min-h-11 rounded-full px-4 text-[15px] font-bold transition-colors ${tab === k ? "bg-spruce text-white" : "text-spruce/65 hover:text-spruce"}`}>{l}</button>
        ))}
      </div>
      {tab === "semaine" ? (
        <>
          <WeeklyRhythm />
          <Link href="/app/semaine" className="app-rise app-press mb-4 flex items-center gap-3 rounded-[24px] bg-[#5e3f68] px-5 py-4 text-white">
            <span className="flex shrink-0 gap-1" aria-hidden><span className="h-9 w-2 rounded-full bg-[#b6e59e]" /><span className="h-9 w-2 rounded-full bg-[#f2b75a]" /><span className="h-9 w-2 rounded-full bg-white/40" /></span>
            <span className="min-w-0 flex-1"><span className="block font-display text-lg font-bold leading-tight">Ta semaine en story</span><span className="block text-sm text-[#e7cdef]">Ton résumé en 5 écrans, à partager.</span></span>
            <Ico d={ICONS.chevR} size={18} className="shrink-0" />
          </Link>
          <BadgesPreview />
          <WeekRecapCard unit={unit} />
        </>
      ) : tab === "mois" ? <MonthRhythm /> : tab === "records" ? <Records /> : !h ? <Spinner /> : h.entries.length === 0 && h.latest === null ? (
        <EmptyState icon={ICONS.scale} title="Ta première pesée"
          actions={<button type="button" onClick={() => setAdding(true)} className="app-press btn-primary min-h-12 !px-6"><Ico d={ICONS.plus} size={18} />Ajouter une pesée</button>}>
          Pèse-toi le matin, à jeun, toujours dans les mêmes conditions. Ta courbe et ta tendance apparaîtront ici dès la deuxième pesée.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          <Card>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-spruce/60">Poids actuel</p>
                <p className="font-display text-4xl font-bold tabular-nums">{h.latest ? fmtWeight(h.latest, unit) : "—"}</p>
                {h.changeKg !== null && <p className="text-sm text-spruce/65">{fmtWeightDelta(h.changeKg, unit)} sur la période</p>}
              </div>
              <div role="tablist" aria-label="Période" className="grid grid-cols-3 gap-1 rounded-2xl bg-spruce/[0.05] p-1">
                {RANGES.map(([n, l]) => (
                  <button key={n} type="button" role="tab" aria-selected={days === n} onClick={() => { if (n !== days) { setDays(n); setH(null); } }}
                    className={`min-h-10 rounded-xl px-3 text-sm font-semibold ${days === n ? "bg-white text-spruce shadow" : "text-spruce/60"}`}>{l}</button>
                ))}
              </div>
            </div>
            <WeightChart entries={h.entries} unit={unit} />
          </Card>

          <Card>
            <CardTitle icon={ICONS.scale} title="Pesées" />
            {h.entries.length === 0 ? <p className="mt-2 text-sm text-spruce/65">Aucune pesée sur cette période.</p> : (
              <ul className="mt-2 max-h-[420px] divide-y divide-spruce/[0.07] overflow-y-auto">
                {[...h.entries].reverse().map((e) => (
                  <li key={e.date} className="flex items-center gap-3 py-2">
                    <span className="flex-1 text-sm text-spruce/70">{shortDate(e.date)}</span>
                    <span className="font-semibold tabular-nums">{fmtWeight(e.weightKg, unit)}</span>
                    <button type="button" aria-label={`Supprimer la pesée du ${shortDate(e.date)}`} onClick={async () => { await api.deleteWeight(e.date).catch(() => {}); load(days); }}
                      className="grid h-10 w-10 place-items-center rounded-full text-spruce/45 hover:bg-[#fbeceb] hover:text-[#a3321f]"><Ico d={ICONS.trash} size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {tab === "poids" && h && (h.entries.length > 0 || h.latest !== null) && (
        <BottomAction><button type="button" onClick={() => setAdding(true)} className="app-press btn-primary min-h-12"><Ico d={ICONS.plus} size={18} />Ajouter une pesée</button></BottomAction>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Ajouter une pesée">
        <WeighInForm unit={unit} last={h?.latest ?? null} onSaved={() => { setAdding(false); setTab("poids"); load(days); }} />
      </Sheet>
    </>
  );
}

/** Earned badges at a glance (up to 5) and the count, linking to all badges. */
function BadgesPreview() {
  const [list, setList] = useState<Badge[] | null>(null);
  useEffect(() => { api.badges().then(setList).catch(() => {}); }, []);
  if (!list?.length) return null;
  const earned = list.filter((b) => b.earned);
  const next = list.filter(b=>!b.earned && b.goal>0).sort((a,b)=>b.progress/b.goal-a.progress/a.goal)[0];
  return (
    <Link href="/app/badges" className="app-rise app-press mb-4 flex flex-wrap items-center gap-3 rounded-[24px] border border-spruce/[0.05] bg-white px-5 py-4 shadow-[0_24px_48px_-32px_rgba(18,55,42,.32)]">
      <span className="flex -space-x-3">
        {(earned.length ? earned.slice(-3) : list.slice(0, 3)).map((b) => <BadgeMedal key={b.code} b={b} size={44} />)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-bold leading-tight">Mes badges</span>
        <span className="block text-sm text-spruce/60">{earned.length} sur {list.length} débloqués</span>
      </span>
      <Ico d={ICONS.chevR} size={18} className="shrink-0 text-spruce/50" />
      {next ? <span className="w-full border-t border-spruce/10 pt-3">
        <span className="text-xs font-bold uppercase tracking-wider text-spruce/65">Prochain badge</span>
        <span className="mt-1 flex justify-between gap-2 text-sm font-semibold">{next.name}<span className="shrink-0">{next.progress} sur {next.goal}</span></span>
        <span className="my-2 block h-2 overflow-hidden rounded-full bg-spruce/10"><span className="block h-full rounded-full bg-leaf-dark" style={{width:Math.min(100,100*next.progress/next.goal)+"%"}} /></span>
        <span className="text-sm text-spruce/70">{next.description}</span>
      </span> : earned.length === list.length && <span className="w-full font-bold">Tous tes badges sont débloqués!</span>}
    </Link>
  );
}

function Records() {
  const { me } = useMe();
  const [open, setOpen] = useState(false);
  const [exercise, pick] = useState<ExerciseInfo>();
  const allowed = can(me,"exercise-progress");
  return <div className="mx-auto max-w-2xl space-y-4">
    <section className="rounded-[26px] bg-spruce p-5 text-white" style={{backgroundImage:"linear-gradient(90deg,#092f27 18%,#092f27cf 55%,#092f271a),url(/training/plan-1.webp)",backgroundSize:"cover",backgroundPosition:"center 25%"}}>
      <h2 className="font-display text-2xl font-bold">Mes records</h2>
      <p className="mb-5 mt-1 max-w-[70%] text-sm text-white/90">Retrouve ta meilleure série et compare tes séances pour un même mouvement.</p>
      {allowed ? <button type="button" onClick={()=>setOpen(true)} style={{ color: "#092f27" }} className="min-h-12 rounded-full bg-[#cefa92] px-4 text-sm font-bold">{exercise ? "Changer d’exercice" : "Choisir un exercice"}</button> :
        <Link className="inline-flex min-h-12 items-center rounded-full bg-white px-4 font-bold text-spruce" href={upgradeHref("progression","/app/progres")}>Voir Premium</Link>}
    </section>
    {allowed && exercise && <>
      <div className="flex items-center gap-3"><Movement exercise={exercise}/><div><h3 className="font-display text-lg font-bold">{exercise.name}</h3><p className="text-sm text-spruce/70">{MUSCLE_LABEL[exercise.muscle]}</p></div></div>
      <ExerciseProgress key={exercise.id} exercise={exercise}/>
    </>}
    {allowed && <ExercisePicker title="Choisir un exercice" open={open} onClose={()=>setOpen(false)} onPick={e=>{pick(e);setOpen(false);}}/>}
    <BadgesPreview />
  </div>;
}

function WeighInForm({ unit, last, onSaved }: { unit: UnitSystem; last: number | null; onSaved: () => void }) {
  const [date, setDate] = useState(todayISO());
  const [value, setValue] = useState(last ? nf1.format(unit === "Metric" ? last : kgToLb(last)).replace(/\s/g, "") : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = Number(value.replace(",", "."));
  const kg = unit === "Metric" ? n : lbToKg(n);
  const valid = Number.isFinite(kg) && kg >= 25 && kg <= 350;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) { setError("Entre un poids valide."); return; }
    setBusy(true); setError(null);
    try { await api.putWeight(date, kg); onSaved(); }
    catch { setError("L'enregistrement n'a pas fonctionné. Réessaie."); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-bold">Poids ({unit === "Metric" ? "kg" : "lb"})
        <input data-autofocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error}
          className="mt-2 h-14 w-full rounded-2xl border border-spruce/15 bg-white px-4 text-center text-2xl font-bold tabular-nums outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
      </label>
      <label className="block text-sm font-bold">Date
        <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)}
          className="mt-2 h-12 w-full rounded-2xl border border-spruce/15 bg-white px-4 text-base outline-none focus:border-leaf" />
      </label>
      <WeighTip />
      <p className="text-sm text-spruce/60">Ta pesée la plus récente met à jour tes cibles.</p>
      {error && <p role="alert" className="text-sm text-[#8a2a20]">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary min-h-12 w-full justify-center">{busy ? "Enregistrement…" : "Enregistrer"}</button>
    </form>
  );
}

/** How to weigh in so two weigh-ins can be compared (operations feedback). */
function WeighTip() {
  return (
    <div className="rounded-2xl bg-sprout-2 p-4 text-sm text-spruce">
      <p className="flex items-center gap-2 font-bold"><Ico d={ICONS.bulb} size={18} className="text-leaf-dark" />Pour une pesée fiable</p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-spruce/80">
        <li>Le matin, à jeun, après être allé aux toilettes</li>
        <li>Toujours à la même heure et dans le même état (mêmes vêtements ou sans vêtements)</li>
        <li>Sur la même balance, posée sur une surface dure</li>
      </ul>
      <p className="mt-2 text-spruce/70">Le poids varie d&apos;un jour à l&apos;autre (eau, sel, repas) : fie-toi à la tendance, pas à une seule pesée.</p>
    </div>
  );
}

export default function ProgressPage() {
  return <Suspense fallback={<Spinner />}><Progress /></Suspense>;
}
