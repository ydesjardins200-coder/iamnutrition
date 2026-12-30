"use client";

import { CreatorPreview } from "@/components/admin/CreatorPreview";

import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PlanEditor } from "@/components/app/PlanEditor";
import { Card, ErrorNote, ICONS, Ico, Spinner } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { SplitBar, splitOf } from "@/components/plans/SplitBar";
import { templateAdminApi, type AdminTemplate, type MealPlan, type PlanDay, type TemplateGoal } from "@/lib/api";
import { TEMPLATE_GOAL_LABEL, TEMPLATE_GOALS } from "@/lib/labels";

const P = templateAdminApi.content;

/** Admin (Dom): one plan template, its settings and its content. */
export default function TemplateEditorPage() {
  const base = usePathname().startsWith("/admin") ? "/admin/plans" : "/pro/modeles";
  const { id } = useParams<{ id: string }>();
  const { me } = useMe();
  const router = useRouter();
  const [meta, setMeta] = useState<AdminTemplate | null>(null);
  const [plan, setPlan] = useState<MealPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = me.roles.includes("admin");

  useEffect(() => {
    if (!isAdmin) return;
    Promise.all([templateAdminApi.meta(id), P.get(id)]).then(([m, p]) => { setMeta(m); setPlan(p); }).catch(() => setError("Plan type introuvable."));
  }, [id, isAdmin]);

  if (!isAdmin) return <ErrorNote>Réservé à l&apos;administrateur.</ErrorNote>;
  if (error) return <ErrorNote>{error}</ErrorNote>;
  if (!meta || !plan) return <Spinner />;

  return (
    <>
      <Link href={base} className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Plans types</Link>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.1em] text-leaf-dark">{TEMPLATE_GOAL_LABEL[meta.goal]} · {meta.kind === "Weekly" ? "Semaine" : "Journée"}</p>
          <h1 className="font-display text-[2rem] font-extrabold leading-tight sm:text-[2.4rem]">{meta.name}</h1>
        </div>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${meta.isPublished ? "bg-sprout text-[#235c26]" : "bg-spruce/[0.07] text-spruce/70"}`}>{meta.isPublished ? "Publié" : "Brouillon"}</span>
      </div>

      <MetaForm plan={plan} meta={meta} onSaved={(m) => { setMeta(m); setPlan((p) => (p ? { ...p, name: m.name } : p)); }}
        onDeleted={() => router.replace(base)} />

      <h2 className="mb-3 mt-8 font-display text-2xl font-bold">Contenu</h2>
      <p className="mb-4 max-w-2xl text-sm text-spruce/70">Les quantités saisies ici sont un point de départ : pour chaque membre, les portions sont ajustées à ses calories et à ses macros. Vise une répartition proche de la cible.</p>
      <PlanEditor key={plan.id} p={P} plan={plan} setPlan={(p) => { setPlan(p); setMeta((m) => (m ? { ...m, filledSlots: p.days.reduce((a, d) => a + d.meals.reduce((b, x) => b + [...x.slots, ...x.snacks].filter((s) => s.food).length, 0), 0) } : m)); }}
        onDeleted={() => {}} journal={false} aside={(d) => <DaySplit day={d} meta={meta} />} />
    </>
  );
}

function DaySplit({ day, meta }: { day: PlanDay; meta: AdminTemplate }) {
  const s = splitOf(day.totals.proteinG, day.totals.carbG, day.totals.fatG);
  const rows = [["Protéines", s.protein, meta.proteinPct], ["Glucides", s.carb, meta.carbPct], ["Lipides", s.fat, meta.fatPct]] as const;
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Répartition du jour</h2>
      {day.totals.kcal <= 0 ? <p className="mt-2 text-sm text-spruce/65">Ajoute des aliments pour voir la répartition.</p> : (
        <>
          <SplitBar className="mt-3" protein={s.protein} carb={s.carb} fat={s.fat} labels={false} />
          <table className="mt-3 w-full text-sm">
            <thead><tr className="text-left text-xs text-spruce/55"><th className="font-semibold">Macro</th><th className="text-right font-semibold">Jour</th><th className="text-right font-semibold">Cible</th></tr></thead>
            <tbody>
              {rows.map(([l, v, t]) => (
                <tr key={l} className="border-t border-spruce/[0.06]">
                  <td className="py-1.5">{l}</td>
                  <td className={`py-1.5 text-right font-semibold tabular-nums ${Math.abs(v - t) > 5 ? "text-[#9a5f0e]" : ""}`}>{v} %</td>
                  <td className="py-1.5 text-right tabular-nums text-spruce/65">{t} %</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-spruce/55">Un écart de plus de 5 points est en orange : l&apos;ajustement corrigera, mais les portions changeront davantage.</p>
        </>
      )}
    </Card>
  );
}

function MetaForm({ plan, meta, onSaved, onDeleted }: { plan: MealPlan; meta: AdminTemplate; onSaved: (m: AdminTemplate) => void; onDeleted: () => void }) {
  const [name, setName] = useState(meta.name);
  const [goal, setGoal] = useState<TemplateGoal>(meta.goal);
  const [summary, setSummary] = useState(meta.summary);
  const [description, setDescription] = useState(meta.description ?? "");
  const [adj, setAdj] = useState(String(Math.round(meta.kcalAdjustmentPct * 100)));
  const [p, setP] = useState(String(meta.proteinPct));
  const [c, setC] = useState(String(meta.carbPct));
  const [f, setF] = useState(String(meta.fatPct));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const x = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(x); }, [armed]);

  const total = (Number(p) || 0) + (Number(c) || 0) + (Number(f) || 0);
  const input = "mt-1.5 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf";

  async function save(extra: { isPublished?: boolean } = {}) {
    setBusy(true); setMsg(null);
    try {
      const m = await templateAdminApi.updateMeta(meta.id, {
        name: name.trim(), goal, summary: summary.trim(), description, kcalAdjustmentPct: (Number(adj) || 0) / 100,
        proteinPct: Number(p) || 0, carbPct: Number(c) || 0, fatPct: Number(f) || 0, ...extra,
      });
      onSaved(m);
      setMsg({ ok: true, text: extra.isPublished === true ? "Publié : visible pour les membres Premium." : extra.isPublished === false ? "Retiré de la publication." : "Enregistré." });
    } catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : "Erreur" }); }
    finally { setBusy(false); }
  }

  return (
    <Card>
      <div className="mb-4 max-w-sm"><CreatorPreview draft={{type:"food",plan,name,goal,summary,description,split:[Number(p)||0,Number(c)||0,Number(f)||0]}} /></div>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <label className="block text-sm font-bold">Nom
            <input required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} className={input} />
          </label>
          <label className="block text-sm font-bold">Objectif
            <select value={goal} onChange={(e) => setGoal(e.target.value as TemplateGoal)} className={input}>
              {TEMPLATE_GOALS.map((g) => <option key={g} value={g}>{TEMPLATE_GOAL_LABEL[g]}</option>)}
            </select>
          </label>
          <label className="block text-sm font-bold">Résumé <span className="font-normal text-spruce/55">(une phrase, affichée sur la carte)</span>
            <input maxLength={200} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Ex. Déficit modéré, riche en protéines" className={input} />
          </label>
          <label className="block text-sm font-bold">Description <span className="font-normal text-spruce/55">(page détail)</span>
            <textarea maxLength={4000} rows={4} value={description} onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-spruce/15 bg-white p-3 text-base outline-none focus:border-leaf" />
          </label>
        </div>
        <div className="space-y-4">
          <label className="block text-sm font-bold">Calories par rapport au maintien (%)
            <input type="number" inputMode="numeric" min={-20} max={15} step={1} value={adj} onChange={(e) => setAdj(e.target.value)} className={input} />
            <span className="mt-1 block text-xs font-normal text-spruce/60">De −20 % à +15 %. Ex. −15 pour une perte de poids, +10 pour la musculation, 0 pour le maintien.</span>
          </label>
          <fieldset>
            <legend className="text-sm font-bold">Répartition des calories</legend>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {([["Protéines", p, setP], ["Glucides", c, setC], ["Lipides", f, setF]] as const).map(([l, v, set]) => (
                <label key={l} className="block text-xs font-semibold text-spruce/70">{l} (%)
                  <input type="number" inputMode="numeric" min={5} max={80} step={1} value={v} onChange={(e) => set(e.target.value)} className={input} />
                </label>
              ))}
            </div>
            <SplitBar className="mt-3" protein={Number(p) || 0} carb={Number(c) || 0} fat={Number(f) || 0} labels={false} />
            <p className={`mt-1.5 text-xs ${total === 100 ? "text-spruce/60" : "font-semibold text-[#a3321f]"}`}>Total : {total} % {total === 100 ? "" : "(doit faire 100 %)"}</p>
          </fieldset>
          <div className="flex flex-wrap gap-2 pt-2">
            <button type="submit" disabled={busy || total !== 100} className="btn-primary min-h-11 !px-5">{busy ? "…" : "Enregistrer"}</button>
            <button type="button" disabled={busy || total !== 100} onClick={() => save({ isPublished: !meta.isPublished })} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5">
              {meta.isPublished ? "Retirer de la publication" : "Publier"}
            </button>
            <button type="button" onClick={async () => { if (!armed) { setArmed(true); return; } await templateAdminApi.remove(meta.id).catch(() => {}); onDeleted(); }}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold ${armed ? "bg-[#a3321f] text-white" : "text-[#a3321f]"}`}>{armed ? "Confirmer la suppression" : "Supprimer"}</button>
          </div>
          {msg && <p role="status" className={`rounded-xl px-3 py-2 text-sm font-semibold ${msg.ok ? "bg-sprout text-[#235c26]" : "bg-[#fbeceb] text-[#8a2a20]"}`}>{msg.text}</p>}
          <p className="text-xs text-spruce/55">Pour publier : chaque jour rempli et un résumé. Les membres qui ont déjà commencé ce plan gardent leur copie.</p>
        </div>
      </form>
    </Card>
  );
}
