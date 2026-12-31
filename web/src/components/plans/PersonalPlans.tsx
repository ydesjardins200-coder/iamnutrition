"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { Dumbbell, Ellipsis, Pencil, Trash2, Utensils } from "lucide-react";
import { Sheet } from "@/components/app/ui";
import { planApi } from "@/lib/api";
import { trainingApi } from "@/lib/training";
import { PlanCover } from "@/components/training/TrainingVisual";

const meals = planApi("/meal-plans");
const date = new Intl.DateTimeFormat("fr-CA", { day: "numeric", month: "short", year: "numeric" });

type Row = {
  id: string; name: string; updatedAt: string; active: boolean; count: number; detail: string;
  end?: string | null; stopped?: boolean; finished?: boolean;
};

export function newPlanName(label: string, plans: {name:string}[]) {
  const base = label + " du " + date.format(new Date());
  let value = base;
  for (let n = 2; plans.some(p => p.name === value); n++) value = base + " (" + n + ")";
  return value;
}

export function PersonalPlans({ rows, sport = false, onChange }: {
  rows: Row[]; sport?: boolean; onChange: (id: string, name?: string) => void;
}) {
  const [selected, select] = useState<Row | null>(null);
  const [mode, setMode] = useState<"menu" | "rename" | "delete">("menu");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("Tous");
  const close = useCallback(() => { if (!busy) select(null); }, [busy]);
  const Icon = sport ? Dumbbell : Utensils;
  const bucket = (r: Row) => r.stopped || r.finished ? "Terminés" : r.active ? "En cours" : !r.count ? "Brouillons" : "Disponibles";
  const tabs = ["Tous", "En cours", "Disponibles", "Brouillons", "Terminés"];
  const visible = rows.filter(r => filter === "Tous" || bucket(r) === filter)
    .sort((a, b) => Number(b.active) - Number(a.active) || tabs.indexOf(bucket(a)) - tabs.indexOf(bucket(b)) || b.updatedAt.localeCompare(a.updatedAt));
  const draft = rows.find(r => bucket(r) === "Brouillons");
  const href = (r: Row) => (sport ? "/app/entrainement/plans/" : "/app/plans/") + r.id;
  const describe = (r: Row) => r.stopped ? "Suivi arrêté" : r.finished ? "Suivi terminé" :
    r.active ? sport ? "Suivi" : "Dans mon journal" : !r.count ? "Brouillon" : "Disponible";

  async function save() {
    if (!selected || busy) return;
    const id = selected.id;
    const next = mode === "rename" ? name.trim() : undefined;
    if (next === "" || (!next && selected.active)) return;
    setBusy(true);
    setError("");
    try {
      if (next) {
        if (sport) await trainingApi.updatePlan(id, { name: next });
        else await meals.update(id, { name: next });
      } else if (sport) await trainingApi.removePlan(id);
      else await meals.remove(id);
      onChange(id, next);
      if (!next && visible.length === 1) setFilter("Tous");
      select(null);
    } catch {
      setError(next ? "Impossible de renommer le plan. Réessaie." : "Suppression impossible. Vérifie ta connexion et réessaie.");
    } finally { setBusy(false); }
  }

  return (
    <div className="min-w-0">
      <div className="mb-3 rounded-2xl bg-white p-4 ring-1 ring-spruce/10">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-bold">{rows.length} / 10 plans</span>
          {draft && <Link href={href(draft)} className="font-bold text-leaf-dark underline underline-offset-4">Reprendre un brouillon</Link>}
        </div>
        <div aria-hidden className="mt-3 grid grid-cols-10 gap-1">
          {Array.from({length:10}, (_, i) => <span key={i} className={`h-1.5 rounded-full ${i >= rows.length ? "bg-spruce/10" : rows.length >= 9 ? "bg-citrus" : "bg-leaf"}`} />)}
        </div>
        {rows.length >= 10 && <p className="mt-2 text-sm">Limite atteinte. Réutilise un plan ou supprime un plan inutilisé pour libérer une place.</p>}
      </div>
      <div role="group" aria-label="Filtrer mes plans" className="mb-3 flex flex-wrap gap-1.5">
        {tabs.filter(t => t === "Tous" || rows.some(r => bucket(r) === t)).map(t => (
          <button key={t} type="button" aria-pressed={filter === t} onClick={() => setFilter(t)}
            className={`min-h-11 rounded-full px-3 text-sm font-bold ${filter === t ? "bg-spruce text-white" : "bg-white ring-1 ring-spruce/10"}`}>{t}</button>
        ))}
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {visible.map(r => (
          <li key={r.id} className={`flex min-w-0 items-center gap-1 rounded-[22px] p-3 ring-1 ring-spruce/10 ${r.active ? "bg-spruce text-white md:col-span-2" : "bg-white"}`}>
            <Link href={href(r)} className="flex min-w-0 flex-1 items-center gap-3">
              {sport && r.count ? <span className="w-16 shrink-0 [&>span]:mb-0 [&>span]:h-20 [&>span]:rounded-2xl"><PlanCover plan={r} /></span> :
                <span style={r.active ? { color: "#12372a" } : undefined} className={`grid size-10 shrink-0 place-items-center rounded-2xl ${r.active ? "bg-[#d2fc8f]" : "bg-sprout text-leaf-dark"}`}><Icon size={19} aria-hidden /></span>}
              <span className="min-w-0 text-sm">
                <span className={`block text-[11px] font-bold uppercase tracking-wider ${r.active ? "text-[#d2fc8f]" : "text-leaf-dark"}`}>{describe(r)}{r.active && (r.finished || r.stopped) ? " · Dans mon journal" : ""}</span>
                <span className="block font-display text-lg font-bold leading-tight [overflow-wrap:anywhere]">{r.name}</span>
                <span className="block">{r.detail}</span>
                <span className="block text-xs opacity-80">Modifié le {date.format(new Date(r.updatedAt))}</span>
                {r.end && !r.stopped && <span className="block text-xs">{r.finished ? "Fin le" : "Prévu jusqu’au"} {date.format(new Date(r.end + "T12:00:00"))}</span>}
              </span>
            </Link>
            <button type="button" aria-label={`Actions pour ${r.name}`} aria-haspopup="dialog" onClick={() => {
              select(r); setName(r.name); setMode("menu"); setError("");
            }} className="grid size-11 shrink-0 place-items-center rounded-full ring-1 ring-current/15"><Ellipsis aria-hidden /></button>
          </li>
        ))}
      </ul>
      <Sheet open={!!selected} onClose={close} title={mode === "menu" ? "Gérer le plan" : mode === "rename" ? "Renommer le plan" : "Supprimer ce plan ?"}>
        {selected && <>
          <p className="font-display text-xl font-bold [overflow-wrap:anywhere]">{selected.name}</p>
          <p className="mb-4 text-sm">{selected.detail} · Modifié le {date.format(new Date(selected.updatedAt))}</p>
          {mode === "menu" ? <>
            <button type="button" onClick={() => setMode("rename")} className="flex min-h-12 w-full items-center gap-3 font-bold"><Pencil size={18} />Renommer</button>
            {selected.active ? <p className="text-sm">Ce plan est suivi. Change de plan avant de le supprimer.</p> :
              <button type="button" onClick={() => setMode("delete")} className="flex min-h-12 w-full items-center gap-3 font-bold text-[#a3321f]"><Trash2 size={18} />Supprimer</button>}
          </> : <>
            {mode === "rename" ? <label className="block text-sm font-bold">Nouveau nom
              <input maxLength={150} disabled={busy} value={name} onChange={e => setName(e.target.value)} className="mt-2 block min-h-12 w-full rounded-xl bg-white px-3 text-base ring-1 ring-spruce/20" />
            </label> : <p>La suppression de ce plan est définitive.</p>}
            {error && <p role="alert" className="mt-3 font-bold">{error}</p>}
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" disabled={busy} className="btn-ghost min-h-12" onClick={close}>Annuler</button>
              <button type="button" disabled={busy || (mode === "rename" && !name.trim())} onClick={save} className={`btn-primary min-h-12 ${mode === "delete" ? "!bg-[#a3321f]" : ""}`}>
                {busy ? "En cours…" : mode === "rename" ? "Enregistrer" : "Confirmer la suppression"}
              </button>
            </div>
          </>}
        </>}
      </Sheet>
    </div>
  );
}
