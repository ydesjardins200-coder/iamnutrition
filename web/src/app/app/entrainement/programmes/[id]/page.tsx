"use client";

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
import { GOAL_LABEL, LEVEL_LABEL, PLACE_LABEL, trainingApi, type ProgramDetail } from "@/lib/training";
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

  return (
    <>
      <Link href="/app/entrainement?vue=programmes" className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-[#1d4f7a]"><Ico d={ICONS.chevL} size={16} />Programmes</Link>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {!p ? (!error && <Spinner />) : (
        <>
          <PlanCover plan={p.card} />
          <div className="app-rise flex flex-wrap gap-1.5 text-[12.5px] font-bold">
            <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-spruce/10">{GOAL_LABEL[p.card.goal]}</span>
            <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-spruce/10">{LEVEL_LABEL[p.card.level]}</span>
            <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-spruce/10">{PLACE_LABEL[p.card.place]}</span>
            {p.card.isFree && <span className="rounded-full bg-leaf-dark px-2.5 py-1 text-white">Gratuit</span>}
          </div>
          <h1 className="mt-3 font-display text-[2rem] font-bold leading-tight">{p.card.name}</h1>
          <p className="mt-1 text-spruce/70">{p.card.summary}</p>
          <p className="mt-2 text-sm font-semibold text-spruce/60">{p.card.sessionsPerWeek} séance{p.card.sessionsPerWeek > 1 ? "s" : ""} par semaine · {p.card.weeks} semaine{p.card.weeks > 1 ? "s" : ""} · Par {p.card.authorName}</p>
          {p.description && <div className="mt-4 whitespace-pre-line rounded-2xl bg-white/70 px-4 py-3 text-[15px] text-spruce/80 ring-1 ring-spruce/[0.06]">{p.description}</div>}
          <div className="mt-5"><HealthBanner /></div>
          <div className="mb-5">
            {p.card.locked ? (
              <Link href={upgradeHref("programme", `/app/entrainement/programmes/${id}`)} className="btn-primary min-h-12"><Ico d={ICONS.lock} size={18} />Commencer avec Premium</Link>
            ) : (
              <button type="button" disabled={busy} onClick={start} className="btn-primary min-h-12 !bg-[#1d4f7a] hover:!bg-spruce"><Ico d={ICONS.check} size={18} />Commencer ce programme</button>
            )}
            <p className="mt-2 text-[13px] text-spruce/60">Il s&apos;ajoute à tes plans : tu pourras l&apos;ajuster à ton rythme. Consulte un professionnel de la santé avant de commencer un nouveau programme.</p>
          </div>
          <WorkoutPlanEditor plan={p.plan} readOnly />
        </>
      )}
    </>
  );
}
