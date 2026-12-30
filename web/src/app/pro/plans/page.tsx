"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Card, ErrorNote, ICONS, Ico, PageHead, Sheet, Spinner } from "@/components/app/ui";
import { SCOPES } from "@/components/pro/LinkCards";
import { KindTag, SharePanel, planSize } from "@/components/pro/ProPlans";
import { ApiError } from "@/lib/api";
import { proPlansApi, type ProPlan } from "@/lib/training";

const FILTERS = ["Tous", "Nutrition", "Exercice", "Nutrition et exercice"] as const;
const kindOf = (p: ProPlan) => (p.mealPlanId && p.workoutPlanId ? 3 : p.workoutPlanId ? 2 : 1);

/** The pro's own plans: written once, shared with the clients they want. */
export default function ProPlansPage() {
  const [list, setList] = useState<ProPlan[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState(0);
  const [creating, setCreating] = useState(false);
  const [sharing, setSharing] = useState<ProPlan | null>(null);
  useEffect(() => { proPlansApi.list().then(setList).catch(() => { setList([]); setError("Impossible de charger tes plans."); }); }, []);
  const shown = (list ?? []).filter((p) => filter === 0 || kindOf(p) === filter);
  return (
    <>
      <PageHead title="Mes plans" sub="Monte un plan une fois, partage-le avec qui tu veux."
        action={list && list.length > 0 ? <button type="button" onClick={() => setCreating(true)} className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Nouveau plan</button> : undefined} />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {!list ? <Spinner /> : list.length === 0 ? !error && (
        <Card className="text-center">
          <p className="font-display text-xl font-bold">Aucun plan pour l&apos;instant</p>
          <p className="mx-auto mt-2 max-w-md text-spruce/70">Nutrition, exercice ou les deux. Tu peux aussi garder ici un plan déjà monté dans le dossier d&apos;un client.</p>
          <button type="button" onClick={() => setCreating(true)} className="btn-primary mt-5 min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Créer mon premier plan</button>
        </Card>
      ) : (
        <>
          {list.length > 1 && (
            <div role="group" aria-label="Type de plan" className="mb-4 flex flex-wrap gap-2">
              {FILTERS.map((f, i) => (
                <button key={f} type="button" aria-pressed={filter === i} onClick={() => setFilter(i)}
                  className={`min-h-11 rounded-full px-4 text-sm font-semibold ${filter === i ? "bg-spruce text-white" : "bg-white ring-1 ring-spruce/12"}`}>{f}</button>
              ))}
            </div>
          )}
          {shown.length === 0 && <p className="rounded-2xl bg-white/80 px-4 py-5 text-spruce/70">Aucun plan de ce type.</p>}
          <ul className="grid gap-3 xl:grid-cols-2">
            {shown.map((p) => (
              <li key={p.id} className="flex flex-col rounded-[24px] bg-white p-5 shadow-[0_18px_40px_-30px_rgba(18,55,42,.55)] ring-1 ring-spruce/[0.05]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 basis-52"><h2 className="font-display text-xl font-bold leading-tight">{p.name}</h2><p className="mt-0.5 text-sm text-spruce/65">{planSize(p)}</p></div>
                  <KindTag plan={p} />
                </div>
                <p className="mt-3 line-clamp-2 text-sm font-semibold">{p.sharedWith.length ? `Partagé avec ${p.sharedWith.map((c) => c.name).join(", ")}` : "Pas encore partagé"}</p>
                <div className="mt-auto flex flex-wrap gap-2 pt-4">
                  <button type="button" onClick={() => setSharing(p)} aria-label={`Partager ${p.name}`} className="btn-primary min-h-11 !px-5">Partager</button>
                  <Link href={`/pro/plans/${p.id}`} aria-label={`Ouvrir ${p.name}`} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5">Ouvrir</Link>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <Sheet open={creating} onClose={() => setCreating(false)} title="Nouveau plan">{creating && <Create />}</Sheet>
      <Sheet open={!!sharing} onClose={() => setSharing(null)} title={sharing ? `Partager « ${sharing.name} »` : ""}>
        {sharing && <SharePanel plan={sharing} onShared={(p) => { setSharing(p); setList((l) => (l ?? []).map((x) => (x.id === p.id ? p : x))); }} />}
      </Sheet>
    </>
  );
}

function Create() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [scope, setScope] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      try { router.push(`/pro/plans/${(await proPlansApi.create({ name: name.trim(), ...SCOPES[scope].scope })).id}`); }
      catch (x) { setError(x instanceof ApiError ? x.message : "La création n'a pas fonctionné. Réessaie."); setBusy(false); }
    }}>
      <label className="block text-sm font-bold">Nom du plan
        <input data-autofocus required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex. Remise en forme, 4 semaines" className="mt-1.5 h-12 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base font-normal outline-none focus:border-leaf" />
      </label>
      <div role="group" aria-label="Ce que le plan contient" className="grid grid-cols-3 gap-2">
        {SCOPES.map((o, i) => (
          <button key={o.label} type="button" aria-pressed={scope === i} onClick={() => setScope(i)}
            className={`min-h-14 rounded-2xl border-2 px-2 font-bold ${scope === i ? "border-spruce bg-sprout-2" : "border-spruce/10 bg-white"}`}>{o.label}</button>
        ))}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy || !name.trim()} className="btn-primary min-h-12 w-full justify-center disabled:opacity-50">{busy ? "Création…" : "Créer et remplir"}</button>
    </form>
  );
}
