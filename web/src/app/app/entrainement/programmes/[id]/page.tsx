"use client";

import { PlanByline } from "@/components/plans/PlanByline";
import { PlanCover } from "@/components/training/TrainingVisual";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, Spinner } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { HealthBanner } from "@/components/training/HealthBanner";
import { WorkoutPlanEditor } from "@/components/training/WorkoutPlanEditor";
import { ApiError } from "@/lib/api";
import { DAY_LONG, EQUIPMENT_LABEL, GOAL_LABEL, LEVEL_LABEL, PLACE_LABEL, trainingApi, type ProgramDetail } from "@/lib/training";
import { upgradeHref } from "@/lib/carry";

/** A program: what it is, the week day by day (read-only), and "Commencer" (copied into my plans and followed). */
export default function ProgramPage() {
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const router = useRouter();
  const [p, setP] = useState<ProgramDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { trainingApi.program(id).then(setP).catch(() => setError("Programme introuvable.")); }, [id]);
  if (!me.hasProfile) return <Welcome />;

  async function start() {
    setBusy(true);
    try { const r = await trainingApi.startProgram(id); router.push(`/app/entrainement/plans/${r.planId}`); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Impossible de commencer le programme."); setBusy(false); }
  }

  const sessions = p?.plan.days.filter(day => day.items.length) ?? [];
  const first = sessions[0];
  const gear = [...new Set(sessions.flatMap(day => day.items.map(item => item.exercise.equipment)))].filter(e => e !== "None");
  const minutes = sessions.reduce((sum, day) => sum + day.minutes, 0);

  return (
    <>
      <Link href="/app/entrainement?vue=programmes" className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#1d4f7a]"><Ico d={ICONS.chevL} size={16} />Programmes</Link>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {!p ? (!error && <Spinner />) : (
        <>
          <div className="grid gap-x-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
          <div className="min-w-0 [overflow-wrap:anywhere]">
          <PlanCover plan={p.card} />
          <div className="app-rise flex flex-wrap gap-1.5 text-[12.5px] font-bold">
            <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-spruce/10">{GOAL_LABEL[p.card.goal]}</span>
            <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-spruce/10">{LEVEL_LABEL[p.card.level]}</span>
            <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-spruce/10">{PLACE_LABEL[p.card.place]}</span>
            {p.card.isFree && <span className="rounded-full bg-leaf-dark px-2.5 py-1 text-white">Gratuit</span>}
          </div>
          <h1 className="mt-3 font-display text-[2rem] font-bold leading-tight">{p.card.name}</h1>
          <p className="mt-1 text-spruce/70">{p.card.summary}</p>
          <PlanByline sport author={p.card.authorName} />
          {p.description && <div className="mt-4 whitespace-pre-line rounded-2xl bg-white/70 px-4 py-3 text-[15px] text-spruce/80 ring-1 ring-spruce/[0.06]">{p.description}</div>}
          </div>
          <aside className="my-4 rounded-[26px] bg-white p-4 shadow-sm ring-1 ring-spruce/10 sm:p-5 lg:mt-0">
            <div className="mb-4 rounded-[20px] bg-spruce p-4 text-white">
              <h2 className="font-display text-xl font-bold">Ton rythme</h2>
              <dl className="mt-3 flex justify-between gap-2">
                {[[p.card.weeks, p.card.weeks > 1 ? "semaines" : "semaine"],
                  [p.card.sessionsPerWeek, p.card.sessionsPerWeek > 1 ? "séances / sem." : "séance / sem."],
                  ...(minutes > 0 ? [[Math.round(minutes), "min / sem."]] : [])].map(([value, label]) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="text-xs text-white/85">{label}</dt>
                    <dd className="font-display text-3xl font-bold text-[#d2fc8f]">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            {first && <div className="mb-4 text-sm">
              <p className="font-bold">Première séance</p>
              <p className="text-spruce/75">{DAY_LONG[first.dayIndex]} · {first.items.length} exercice{first.items.length > 1 ? "s" : ""}{first.minutes > 0 && ` · ≈ ${Math.round(first.minutes)} min`}</p>
              <p className="mt-3 font-bold">Matériel du programme</p>
              <p className="text-spruce/75">{gear.length ? gear.map(e => EQUIPMENT_LABEL[e]).join(" · ") : "Sans matériel"}</p>
            </div>}
            <HealthBanner />
          <div className="mt-3 [&_.btn-primary]:w-full [&_.btn-primary]:justify-center">
            {p.card.locked ? (
              <Link href={upgradeHref("programme", `/app/entrainement/programmes/${id}`)} className="btn-primary min-h-12"><Ico d={ICONS.lock} size={18} />Commencer avec Premium</Link>
            ) : (
              <button type="button" disabled={busy} onClick={start} className="btn-primary min-h-12 !bg-[#1d4f7a] hover:!bg-spruce"><Ico d={ICONS.check} size={18} />{busy ? "Ajout en cours…" : "Commencer ce programme"}</button>
            )}
            <p className="mt-2 text-[13px] text-spruce/60">Il devient ton programme actif. Tu pourras l&apos;adapter dans tes plans. Consulte un professionnel de la santé avant de commencer un nouveau programme.</p>
          </div>
          </aside>
          </div>
          <h2 id="detail-plan" tabIndex={-1} className="mb-3 mt-6 scroll-mt-24 font-display text-2xl font-bold">Tes séances</h2>
          <WorkoutPlanEditor plan={p.plan} readOnly />
        </>
      )}
    </>
  );
}
