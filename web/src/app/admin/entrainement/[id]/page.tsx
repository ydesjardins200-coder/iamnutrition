"use client";

import { CreatorPreview } from "@/components/admin/CreatorPreview";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, Spinner } from "@/components/app/ui";
import { PhotoField } from "@/components/admin/PhotoField";
import { PlanCover } from "@/components/training/TrainingVisual";
import { WorkoutPlanEditor } from "@/components/training/WorkoutPlanEditor";
import { ApiError } from "@/lib/api";
import {
  GOALS, GOAL_LABEL, LEVELS, LEVEL_LABEL, PLACES, PLACE_LABEL, trainingAdminApi,
  type AdminProgram, type ProgramMetaInput, type TrainingGoal, type TrainingLevel, type TrainingPlace, type WorkoutPlan,
} from "@/lib/training";

/** Admin: one program — its card (name, summary, author, free or Premium, published) and its week. */
export default function AdminProgramPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [meta, setMeta] = useState<AdminProgram | null>(null);
  const [plan, setPlan] = useState<WorkoutPlan | null>(null);
  const [form, setForm] = useState<ProgramMetaInput>({});
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    trainingAdminApi.program(id).then((r) => { setMeta(r.meta); setPlan(r.plan); setForm(pick(r.meta)); }).catch(() => setError("Programme introuvable."));
  }, [id]);

  async function save(extra: ProgramMetaInput = {}) {
    setError(null); setSaved(false);
    try { const m = await trainingAdminApi.updateProgram(id, { ...form, ...extra }); setMeta(m); setForm(pick(m)); setSaved(true); }
    catch (e) { setError(e instanceof ApiError ? e.message : "Impossible d'enregistrer."); }
  }
  async function remove() {
    if (!meta || !confirm(`Supprimer « ${meta.name} »? Les membres qui l'ont commencé gardent leur copie.`)) return;
    await trainingAdminApi.removeProgram(id).then(() => router.push("/admin/entrainement")).catch(() => setError("Impossible de supprimer."));
  }

  const set = <K extends keyof ProgramMetaInput>(k: K, v: ProgramMetaInput[K]) => { setForm((f) => ({ ...f, [k]: v })); setSaved(false); };
  return (
    <>
      <Link href="/admin/entrainement" className="mb-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Entraînement</Link>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {!meta || !plan ? (!error && <Spinner />) : (
        <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
          <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex flex-col gap-3 self-start rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${meta.isPublished ? "bg-sprout text-[#235c26]" : "bg-spruce/[0.07] text-spruce/70"}`}>{meta.isPublished ? "Publié" : "Brouillon"}</span>
              <button type="button" onClick={() => save({ isPublished: !meta.isPublished })} className="btn-ghost min-h-10 !px-4 text-sm">{meta.isPublished ? "Retirer" : "Publier"}</button>
            </div>
            <CreatorPreview draft={{type:"sport",plan,form}} />
            <PhotoField url={form.imageUrl || null} onChange={(url) => set("imageUrl", url ?? "")} hint="Couverture du programme, affichée en large. Enregistre pour la mettre en ligne.">
              <PlanCover plan={{ name: form.name ?? "", imageUrl: form.imageUrl, goal: form.goal }} />
            </PhotoField>
            <label className="field"><span>Nom</span><input value={form.name ?? ""} maxLength={150} onChange={(e) => set("name", e.target.value)} className="input" /></label>
            <label className="field"><span>Résumé (sur la carte)</span><input value={form.summary ?? ""} maxLength={200} onChange={(e) => set("summary", e.target.value)} className="input" /></label>
            <label className="field"><span>Description</span><textarea rows={4} maxLength={4000} value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} className="input" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="field"><span>Objectif</span><select value={form.goal} onChange={(e) => set("goal", e.target.value as TrainingGoal)} className="input">{GOALS.map((g) => <option key={g} value={g}>{GOAL_LABEL[g]}</option>)}</select></label>
              <label className="field"><span>Niveau</span><select value={form.level} onChange={(e) => set("level", e.target.value as TrainingLevel)} className="input">{LEVELS.map((g) => <option key={g} value={g}>{LEVEL_LABEL[g]}</option>)}</select></label>
              <label className="field"><span>Lieu</span><select value={form.place} onChange={(e) => set("place", e.target.value as TrainingPlace)} className="input">{PLACES.map((g) => <option key={g} value={g}>{PLACE_LABEL[g]}</option>)}</select></label>
              <label className="field"><span>Semaines</span><input inputMode="numeric" value={form.weeks ?? ""} onChange={(e) => set("weeks", Number(e.target.value.replace(/\D/g, "")) || undefined)} className="input" /></label>
            </div>
            <label className="field"><span>Auteur (entraîneur)</span><input value={form.authorName ?? ""} maxLength={100} onChange={(e) => set("authorName", e.target.value)} className="input" /></label>
            <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={!!form.isFree} onChange={(e) => set("isFree", e.target.checked)} className="h-5 w-5 accent-[#2f7232]" />Gratuit (programme de départ, ouvert à tous)</label>
            <button type="submit" className="btn-primary min-h-11">Enregistrer</button>
            {saved && <p role="status" className="text-sm text-leaf-dark">Enregistré.</p>}
            <button type="button" onClick={remove} className="min-h-10 self-start rounded-full px-3 text-sm font-semibold text-[#a3321f] hover:bg-[#fbeceb]">Supprimer le programme</button>
          </form>
          <div>
            <WorkoutPlanEditor plan={plan} setPlan={setPlan} rows={trainingAdminApi.rows} />
          </div>
        </div>
      )}
    </>
  );
}

const pick = (m: AdminProgram): ProgramMetaInput => ({
  name: m.name, summary: m.summary, description: m.description ?? "", goal: m.goal, level: m.level, place: m.place,
  weeks: m.weeks, authorName: m.authorName, isFree: m.isFree, imageUrl: m.imageUrl ?? "",
});
