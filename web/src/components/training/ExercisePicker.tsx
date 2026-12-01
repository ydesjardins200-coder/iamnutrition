"use client";

import { useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, Sheet, Spinner } from "@/components/app/ui";
import {
  EQUIPMENT_LABEL, KIND_LABEL, KINDS, LEVEL_LABEL, MEASURE_LABEL, MUSCLES, MUSCLE_LABEL, trainingApi,
  type ExerciseInfo, type ExerciseKind, type MuscleGroup,
} from "@/lib/training";

/** Colors by kind (the same in every training screen). */
export const KIND_TONE: Record<ExerciseKind, string> = {
  Strength: "bg-[#e3f0fa] text-[#1d4f7a]",
  Cardio: "bg-[#fcefd6] text-[#8a5410]",
  Mobility: "bg-sprout-2 text-leaf-dark",
};

/** Exercise search with kind and muscle filters, in a sheet. */
export function ExercisePicker({ open, onClose, onPick, title = "Ajouter un exercice" }: {
  open: boolean; onClose: () => void; onPick: (e: ExerciseInfo) => void; title?: string;
}) {
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<ExerciseKind | "">("");
  const [muscle, setMuscle] = useState<MuscleGroup | "">("");
  const [list, setList] = useState<ExerciseInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      trainingApi.exercises({ q: q.trim() || undefined, kind: kind || undefined, muscle: muscle || undefined })
        .then((l) => { setList(l); setError(null); })
        .catch(() => setError("Impossible de charger les exercices."));
    }, q ? 200 : 0);
    return () => clearTimeout(t);
  }, [open, q, kind, muscle]);

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <label className="relative block">
        <span className="sr-only">Chercher un exercice</span>
        <Ico d={ICONS.search} size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-spruce/50" />
        <input data-autofocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Squat, marche, planche…" className="input !pl-10" />
      </label>
      <div role="group" aria-label="Type d'exercice" className="mt-3 flex flex-wrap gap-1.5">
        {(["", ...KINDS] as const).map((k) => (
          <button key={k || "all"} type="button" onClick={() => setKind(k)} aria-pressed={kind === k}
            className={`min-h-9 rounded-full px-3.5 text-[13px] font-semibold ${kind === k ? "bg-spruce text-white" : "bg-white text-spruce ring-1 ring-spruce/10"}`}>
            {k ? KIND_LABEL[k] : "Tout"}
          </button>
        ))}
      </div>
      <label className="field mt-3">
        <span>Groupe musculaire</span>
        <select value={muscle} onChange={(e) => setMuscle(e.target.value as MuscleGroup | "")} className="input">
          <option value="">Tous</option>
          {MUSCLES.map((m) => <option key={m} value={m}>{MUSCLE_LABEL[m]}</option>)}
        </select>
      </label>
      <div className="mt-4">
        {error ? <ErrorNote>{error}</ErrorNote> : !list ? <Spinner /> : list.length === 0 ? (
          <p className="py-6 text-center text-sm text-spruce/60">Aucun exercice trouvé.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {list.map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => onPick(e)}
                  className="app-press flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-left ring-1 ring-spruce/[0.06] hover:ring-leaf/40">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${KIND_TONE[e.kind]}`}><Ico d={e.kind === "Cardio" ? ICONS.activity : e.kind === "Mobility" ? ICONS.heart : DUMBBELL} size={19} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-tight">{e.name}</span>
                    <span className="block text-[13px] text-spruce/60">{MUSCLE_LABEL[e.muscle]} · {EQUIPMENT_LABEL[e.equipment]} · {LEVEL_LABEL[e.level]}</span>
                  </span>
                  <Ico d={ICONS.plus} size={18} className="shrink-0 text-leaf-dark" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

export const DUMBBELL = "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12";

/** Details of one exercise: how to do it, tags, MET. */
export function ExerciseDetails({ exercise }: { exercise: ExerciseInfo }) {
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 text-[12.5px] font-semibold">
        <span className={`rounded-full px-2.5 py-1 ${KIND_TONE[exercise.kind]}`}>{KIND_LABEL[exercise.kind]}</span>
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-spruce/10">{MUSCLE_LABEL[exercise.muscle]}</span>
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-spruce/10">{EQUIPMENT_LABEL[exercise.equipment]}</span>
        <span className="rounded-full bg-white px-2.5 py-1 ring-1 ring-spruce/10">{LEVEL_LABEL[exercise.level]}</span>
      </div>
      {exercise.instructions && (
        <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5 text-[15px] text-spruce/85">
          {exercise.instructions.split("\n").filter(Boolean).map((s, i) => <li key={i}>{s}</li>)}
        </ol>
      )}
      <p className="mt-4 text-[13px] text-spruce/60">Mesuré en {MEASURE_LABEL[exercise.measure].toLowerCase()} · MET {exercise.met.toLocaleString("fr-CA")}</p>
    </div>
  );
}
