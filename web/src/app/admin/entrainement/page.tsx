"use client";

import Link from "next/link";
import { PhotoField } from "@/components/admin/PhotoField";
import { Movement, sitePhoto } from "@/components/training/TrainingVisual";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Card, ErrorNote, ICONS, Ico, PageHead, Sheet, Spinner } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { KIND_TONE } from "@/components/training/ExercisePicker";
import { ApiError } from "@/lib/api";
import {
  EQUIPMENTS, EQUIPMENT_LABEL, GOALS, GOAL_LABEL, KINDS, KIND_LABEL, LEVELS, LEVEL_LABEL, MEASURES, MEASURE_LABEL, MUSCLES, MUSCLE_LABEL,
  PLACES, PLACE_LABEL, trainingAdminApi, type AdminExercise, type AdminProgram, type ExerciseEdit, type TrainingGoal, type TrainingLevel, type TrainingPlace,
} from "@/lib/training";

/** Admin › Entraînement: the programs offered to members, and the exercise library. */
export default function AdminTraining() {
  const { me } = useMe();
  const [tab, setTab] = useState<"programmes" | "exercices">("programmes");
  if (!me.roles.includes("admin") && !me.roles.includes("content")) return <ErrorNote>Réservé à l&apos;équipe.</ErrorNote>;
  return (
    <>
      <PageHead title="Entraînement" sub="Les programmes proposés aux membres et la bibliothèque d'exercices." />
      <div role="tablist" className="mb-5 flex gap-1.5">
        {([["programmes", "Programmes"], ["exercices", "Exercices"]] as const).map(([v, label]) => (
          <button key={v} type="button" role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
            className={`min-h-11 rounded-full px-4 text-sm font-semibold ${tab === v ? "bg-spruce text-white" : "bg-white text-spruce ring-1 ring-spruce/10"}`}>{label}</button>
        ))}
      </div>
      {tab === "programmes" ? <Programs /> : <Exercises />}
    </>
  );
}

function Programs() {
  const router = useRouter();
  const [list, setList] = useState<AdminProgram[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => { trainingAdminApi.programs().then(setList).catch(() => setError("Impossible de charger les programmes.")); }, []);
  return (
    <>
      <div className="mb-4 flex justify-end"><button type="button" onClick={() => setCreating(true)} className="btn-primary min-h-11"><Ico d={ICONS.plus} size={18} />Nouveau programme</button></div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!list ? <Spinner /> : list.length === 0 ? (
        <Card className="text-center"><p className="font-display text-xl font-bold">Aucun programme pour l&apos;instant</p></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => (
            <Link key={p.id} href={`/admin/entrainement/${p.id}`} className="block rounded-[24px] border border-white/80 bg-white/85 p-5 shadow-[0_18px_40px_-30px_rgba(18,55,42,.55)] transition hover:border-leaf/40">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#1d4f7a]">{GOAL_LABEL[p.goal]} · {LEVEL_LABEL[p.level]} · {PLACE_LABEL[p.place]}</p>
                  <h2 className="mt-1 truncate font-display text-xl font-bold">{p.name}</h2>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${p.isPublished ? "bg-sprout text-[#235c26]" : "bg-spruce/[0.07] text-spruce/70"}`}>{p.isPublished ? "Publié" : "Brouillon"}</span>
              </div>
              <p className="mt-2 line-clamp-2 min-h-[2.75rem] text-sm text-spruce/70">{p.summary || "Pas encore de résumé."}</p>
              <p className="mt-3 text-xs text-spruce/55">{p.exercises} exercice{p.exercises > 1 ? "s" : ""} · {p.weeks} semaine{p.weeks > 1 ? "s" : ""} · Par {p.authorName}{p.isFree ? " · Gratuit" : ""}</p>
            </Link>
          ))}
        </div>
      )}
      <Sheet open={creating} onClose={() => setCreating(false)} title="Nouveau programme">
        <CreateProgram onCreated={(p) => router.push(`/admin/entrainement/${p.id}`)} />
      </Sheet>
    </>
  );
}

function CreateProgram({ onCreated }: { onCreated: (p: AdminProgram) => void }) {
  const [name, setName] = useState("");
  const [goal, setGoal] = useState<TrainingGoal>("Start");
  const [level, setLevel] = useState<TrainingLevel>("Beginner");
  const [place, setPlace] = useState<TrainingPlace>("Home");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      try { onCreated(await trainingAdminApi.createProgram(name.trim(), goal, level, place)); } catch (x) { setError(x instanceof Error ? x.message : "Erreur"); setBusy(false); }
    }}>
      <label className="field"><span>Nom</span><input data-autofocus required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} className="input" /></label>
      <label className="field"><span>Objectif</span><select value={goal} onChange={(e) => setGoal(e.target.value as TrainingGoal)} className="input">{GOALS.map((g) => <option key={g} value={g}>{GOAL_LABEL[g]}</option>)}</select></label>
      <label className="field"><span>Niveau</span><select value={level} onChange={(e) => setLevel(e.target.value as TrainingLevel)} className="input">{LEVELS.map((g) => <option key={g} value={g}>{LEVEL_LABEL[g]}</option>)}</select></label>
      <label className="field"><span>Lieu</span><select value={place} onChange={(e) => setPlace(e.target.value as TrainingPlace)} className="input">{PLACES.map((g) => <option key={g} value={g}>{PLACE_LABEL[g]}</option>)}</select></label>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy || !name.trim()} className="btn-primary min-h-12 w-full">Créer</button>
    </form>
  );
}

const EMPTY: ExerciseEdit = { name: "", kind: "Strength", muscle: "Legs", equipment: "None", level: "Beginner", measure: "Reps", met: 3.5, instructions: "", imageUrl: null, isActive: true };

function Exercises() {
  const [q, setQ] = useState("");
  const [inactive, setInactive] = useState(false);
  const [list, setList] = useState<AdminExercise[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id?: number; value: ExerciseEdit } | null>(null);
  const load = useCallback(() => { trainingAdminApi.exercises(q.trim() || undefined, inactive).then(setList).catch(() => setError("Impossible de charger les exercices.")); }, [q, inactive]);
  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un exercice" aria-label="Chercher un exercice" className="input max-w-xs" />
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={inactive} onChange={(e) => setInactive(e.target.checked)} className="h-5 w-5 accent-[#2f7232]" />Voir les exercices retirés</label>
        <button type="button" onClick={() => setEditing({ value: EMPTY })} className="btn-primary ml-auto min-h-11"><Ico d={ICONS.plus} size={18} />Nouvel exercice</button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!list ? <Spinner /> : (
        <div className="overflow-x-auto rounded-2xl bg-white ring-1 ring-spruce/[0.06]">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-[0.08em] text-spruce/55"><tr><th className="px-4 py-3">Exercice</th><th className="px-4 py-3">Groupe</th><th className="px-4 py-3">Matériel</th><th className="px-4 py-3">MET</th><th className="px-4 py-3">Dans les plans</th><th className="px-4 py-3"><span className="sr-only">Modifier</span></th></tr></thead>
            <tbody>
              {list.map(({ exercise: e, isActive, usedBy }) => (
                <tr key={e.id} className="border-t border-spruce/[0.06]">
                  <td className="px-4 py-2.5"><span className="flex items-center gap-3"><Movement exercise={e} /><span><span className={`block ${isActive ? "font-semibold" : "text-spruce/45 line-through"}`}>{e.name}</span><span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${KIND_TONE[e.kind]}`}>{KIND_LABEL[e.kind]}</span></span></span></td>
                  <td className="px-4 py-2.5">{MUSCLE_LABEL[e.muscle]}</td>
                  <td className="px-4 py-2.5">{EQUIPMENT_LABEL[e.equipment]}</td>
                  <td className="px-4 py-2.5">{e.met.toLocaleString("fr-CA")}</td>
                  <td className="px-4 py-2.5">{usedBy}</td>
                  <td className="px-4 py-2.5 text-right">
                    <button type="button" onClick={() => setEditing({ id: e.id, value: { name: e.name, kind: e.kind, muscle: e.muscle, equipment: e.equipment, level: e.level, measure: e.measure, met: e.met, instructions: e.instructions, imageUrl: e.imageUrl, isActive } })}
                      className="min-h-10 rounded-full px-3 font-semibold text-leaf-dark hover:bg-sprout-2">Modifier</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Modifier l'exercice" : "Nouvel exercice"}>
        {editing && <ExerciseForm initial={editing.value} onSave={async (v) => {
          if (editing.id) await trainingAdminApi.updateExercise(editing.id, v); else await trainingAdminApi.createExercise(v);
          setEditing(null); load();
        }} />}
      </Sheet>
    </>
  );
}

function ExerciseForm({ initial, onSave }: { initial: ExerciseEdit; onSave: (v: ExerciseEdit) => Promise<void> }) {
  const [v, setV] = useState(initial);
  const [met, setMet] = useState(String(initial.met));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const set = <K extends keyof ExerciseEdit>(k: K, value: ExerciseEdit[K]) => setV((x) => ({ ...x, [k]: value }));
  const select = <K extends "kind" | "muscle" | "equipment" | "level" | "measure">(k: K, label: string, options: readonly ExerciseEdit[K][], labels: Record<string, string>) => (
    <label className="field"><span>{label}</span>
      <select value={v[k]} onChange={(e) => set(k, e.target.value as ExerciseEdit[K])} className="input">{options.map((o) => <option key={o} value={o}>{labels[o]}</option>)}</select>
    </label>
  );
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      // The site finds its picture by the name of the exercise: renamed, it keeps the one it had.
      const kept = v.name.trim() !== initial.name.trim() && !v.imageUrl ? sitePhoto(v.name) ? null : sitePhoto(initial.name) : v.imageUrl;
      try { await onSave({ ...v, imageUrl: kept, met: Number(met.replace(",", ".")) }); } catch (x) { setError(x instanceof ApiError ? x.message : "Erreur"); setBusy(false); }
    }}>
      <label className="field"><span>Nom</span><input data-autofocus required maxLength={120} value={v.name} onChange={(e) => set("name", e.target.value)} className="input" /></label>
      <PhotoField url={v.imageUrl} onChange={(url) => set("imageUrl", url)} onBusy={setSending} hint="Affichée en carré : garde tout le mouvement au centre. Une photo de toi ou de ton équipe, avec l'accord de la personne.">
        <Movement exercise={{ name: v.imageUrl || sitePhoto(v.name) ? v.name : initial.name, kind: v.kind, imageUrl: v.imageUrl }} size="detail" />
      </PhotoField>
      <div className="grid grid-cols-2 gap-3">
        {select("kind", "Type", KINDS, KIND_LABEL)}
        {select("muscle", "Groupe musculaire", MUSCLES, MUSCLE_LABEL)}
        {select("equipment", "Matériel", EQUIPMENTS, EQUIPMENT_LABEL)}
        {select("level", "Niveau", LEVELS, LEVEL_LABEL)}
        {select("measure", "Mesuré en", MEASURES, MEASURE_LABEL)}
        <label className="field"><span>MET</span><input inputMode="decimal" required value={met} onChange={(e) => setMet(e.target.value.replace(/[^\d.,]/g, ""))} className="input" /></label>
      </div>
      <label className="field"><span>Consignes (une étape par ligne)</span><textarea rows={5} maxLength={3000} value={v.instructions ?? ""} onChange={(e) => set("instructions", e.target.value)} className="input" /></label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={v.isActive} onChange={(e) => set("isActive", e.target.checked)} className="h-5 w-5 accent-[#2f7232]" />Visible pour les membres</label>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy || sending} className="btn-primary min-h-12 w-full">Enregistrer</button>
    </form>
  );
}
