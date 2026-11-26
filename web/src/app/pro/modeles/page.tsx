"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Card, ErrorNote, ICONS, Ico, PageHead, Sheet, Spinner } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { SplitBar } from "@/components/plans/SplitBar";
import { templateAdminApi, type AdminTemplate, type PlanKind, type TemplateGoal } from "@/lib/api";
import { TEMPLATE_GOAL_LABEL, TEMPLATE_GOALS } from "@/lib/labels";

/** Admin (Dom): plan templates offered to Premium members. */
export default function TemplatesPage() {
  const base = usePathname().startsWith("/admin") ? "/admin/plans" : "/pro/modeles";
  const { me } = useMe();
  const router = useRouter();
  const [list, setList] = useState<AdminTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const isAdmin = me.roles.includes("admin");
  useEffect(() => { if (isAdmin) templateAdminApi.list().then(setList).catch(() => setError("Impossible de charger les plans types.")); }, [isAdmin]);

  if (!isAdmin) return <ErrorNote>Réservé à l&apos;administrateur.</ErrorNote>;
  return (
    <>
      <PageHead title="Plans types" sub="Plans prêts à suivre pour les membres Premium. Les portions s'ajustent aux macros de chaque membre."
        action={<button type="button" onClick={() => setCreating(true)} className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Nouveau plan type</button>} />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {!list ? <Spinner /> : list.length === 0 ? (
        <Card className="text-center">
          <p className="font-display text-xl font-bold">Aucun plan type pour l&apos;instant</p>
          <p className="mt-2 text-spruce/70">Crée un plan par objectif : perte de poids, musculation, cardio, maintien, énergisant.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => (
            <Link key={t.id} href={`${base}/${t.id}`} className="block rounded-[24px] border border-white/80 bg-white/85 p-5 shadow-[0_18px_40px_-30px_rgba(18,55,42,.55)] transition hover:border-leaf/40">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.1em] text-leaf-dark">{TEMPLATE_GOAL_LABEL[t.goal]} · {t.kind === "Weekly" ? "Semaine" : "Journée"}</p>
                  <h2 className="mt-1 truncate font-display text-xl font-bold">{t.name}</h2>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${t.isPublished ? "bg-sprout text-[#235c26]" : "bg-spruce/[0.07] text-spruce/70"}`}>{t.isPublished ? "Publié" : "Brouillon"}</span>
              </div>
              <p className="mt-2 line-clamp-2 min-h-[2.75rem] text-sm text-spruce/70">{t.summary || "Pas encore de résumé."}</p>
              <SplitBar className="mt-3" protein={t.proteinPct} carb={t.carbPct} fat={t.fatPct} />
              <p className="mt-3 text-xs text-spruce/55">{t.filledSlots} case{t.filledSlots > 1 ? "s" : ""} remplie{t.filledSlots > 1 ? "s" : ""} · calories {t.kcalAdjustmentPct > 0 ? "+" : ""}{Math.round(t.kcalAdjustmentPct * 100)} % du maintien</p>
            </Link>
          ))}
        </div>
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title="Nouveau plan type">
        <CreateForm onCreated={(t) => router.push(`${base}/${t.id}`)} />
      </Sheet>
    </>
  );
}

function CreateForm({ onCreated }: { onCreated: (t: AdminTemplate) => void }) {
  const [name, setName] = useState("");
  const [goal, setGoal] = useState<TemplateGoal>("WeightLoss");
  const [kind, setKind] = useState<PlanKind>("Weekly");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      try { onCreated(await templateAdminApi.create(name.trim(), kind, goal)); } catch (x) { setError(x instanceof Error ? x.message : "Erreur"); setBusy(false); }
    }}>
      <label className="block text-sm font-bold">Nom
        <input required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Perte de poids, semaine type"
          className="mt-1.5 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf" />
      </label>
      <fieldset>
        <legend className="text-sm font-bold">Objectif</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {TEMPLATE_GOALS.map((g) => (
            <label key={g} className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${goal === g ? "border-spruce bg-spruce text-white" : "border-spruce/15 bg-white"}`}>
              <input type="radio" name="goal" value={g} checked={goal === g} onChange={() => setGoal(g)} className="sr-only" />{TEMPLATE_GOAL_LABEL[g]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-bold">Durée du contenu</legend>
        <div className="mt-1.5 flex gap-2">
          {([["Weekly", "Semaine (7 jours)"], ["SingleDay", "Journée"]] as const).map(([k, l]) => (
            <label key={k} className={`flex min-h-11 cursor-pointer items-center rounded-full border px-4 text-sm font-semibold ${kind === k ? "border-spruce bg-spruce text-white" : "border-spruce/15 bg-white"}`}>
              <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />{l}
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-spruce/60">Une semaine sert aussi pour la formule « mois » (4 semaines).</p>
      </fieldset>
      <p className="text-sm text-spruce/65">La répartition des macros et l&apos;ajustement des calories partent de valeurs par défaut selon l&apos;objectif. Tu les modifies ensuite.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy || !name.trim()} className="btn-primary min-h-11 w-full justify-center">{busy ? "Création…" : "Créer et remplir"}</button>
    </form>
  );
}
