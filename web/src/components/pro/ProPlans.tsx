"use client";

import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { proPlansApi, type ProPlan, type ShareTarget } from "@/lib/training";
import { ErrorNote, Spinner } from "../app/ui";

const s = (n: number) => (n > 1 ? "s" : "");
/** "3 jours d'entraînement, 7 jours de repas" */
export const planSize = (p: Pick<ProPlan, "mealDays" | "trainingDays">) =>
  [p.trainingDays > 0 ? `${p.trainingDays} jour${s(p.trainingDays)} d'entraînement` : "", p.mealDays > 0 ? `${p.mealDays} jour${s(p.mealDays)} de repas` : ""].filter(Boolean).join(", ") || "Encore vide";

export function KindTag({ plan }: { plan: Pick<ProPlan, "mealPlanId" | "workoutPlanId"> }) {
  const [label, tone] = plan.mealPlanId && plan.workoutPlanId ? ["Nutrition et exercice", "bg-spruce text-white"] : plan.workoutPlanId ? ["Exercice", "bg-[#e3f0fa] text-[#1d4f7a]"] : ["Nutrition", "bg-sprout text-[#235c26]"];
  return <span className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-bold ${tone}`}>{label}</span>;
}

/** What this client would receive. "off" = nothing: they already have it, or are not followed for it. */
function gets(p: ProPlan, c: ShareTarget): { text: string; off: boolean } {
  const meals = p.mealDays > 0, week = p.trainingDays > 0;
  const giveMeals = meals && c.nutrition && !c.hasMeals, giveWeek = week && c.training && !c.hasTraining;
  const later = c.linked ? "" : " (quand son compte sera lié)";
  if (giveMeals && giveWeek) return { text: `Recevra le plan complet${later}`, off: false };
  if (giveMeals || giveWeek) return { text: `${meals && week ? `Recevra la partie ${giveMeals ? "nutrition" : "exercice"}` : "Recevra le plan"}${later}`, off: false };
  if (c.hasMeals || c.hasTraining) return { text: "A déjà ce plan", off: true };
  return { text: `Tu le suis en ${c.nutrition ? "nutrition" : "exercice"} seulement`, off: true };
}

/** Choose the clients who receive a copy of the plan. */
export function SharePanel({ plan, onShared }: { plan: ProPlan; onShared: (p: ProPlan) => void }) {
  const [clients, setClients] = useState<ShareTarget[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => { proPlansApi.clients(plan.id).then(setClients).catch(() => { setClients([]); setError("Impossible de charger tes clients."); }); }, [plan.id]);
  const empty = plan.mealDays === 0 && plan.trainingDays === 0;

  async function share() {
    setBusy(true); setError(null); setSaid(null);
    try {
      const r = await proPlansApi.share(plan.id, picked);
      setSaid(r.count > 0 ? `Partagé avec ${r.count} client${s(r.count)}. Le plan est dans leur dossier et dans leur app.` : "Rien de nouveau à partager.");
      if (r.full.length) setError(`${r.full.join(", ")} : déjà 10 plans au dossier. Supprimes-en un, puis partage de nouveau.`);
      setPicked([]); onShared(r.plan);
      setClients(await proPlansApi.clients(plan.id));
    } catch (e) { setError(e instanceof ApiError ? e.message : "Le partage n'a pas fonctionné. Réessaie."); }
    finally { setBusy(false); }
  }

  if (!clients) return <Spinner />;
  const shown = clients.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div>
      <p className="text-sm text-spruce/70">Chaque client reçoit sa copie. Tu l&apos;ajustes dans son dossier, sans changer celle des autres.</p>
      {empty && <p className="mt-3 rounded-2xl bg-[#fcefd6] px-4 py-3 text-sm font-semibold text-[#5c3a0a]">Ton plan est encore vide. Remplis-le avant de le partager.</p>}
      {clients.length > 8 && <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Chercher un client" placeholder="Chercher un client" className="mt-3 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 outline-none focus:border-leaf" />}
      {clients.length === 0 ? !error && <p className="mt-3 text-sm text-spruce/70">Aucun client pour l&apos;instant. Crée un premier dossier dans Clients.</p> : (
        <ul className="mt-3 max-h-[46vh] divide-y divide-spruce/[0.07] overflow-y-auto border-y border-spruce/[0.07]">
          {shown.map((c) => {
            const g = gets(plan, c), on = picked.includes(c.id);
            return (
              <li key={c.id}>
                <label className={`flex min-h-16 items-center gap-3.5 py-2 pr-1 ${g.off || empty ? "" : "cursor-pointer"}`}>
                  <input type="checkbox" checked={on} disabled={g.off || empty} onChange={() => { setSaid(null); setPicked((l) => (on ? l.filter((x) => x !== c.id) : [...l, c.id])); }} className="h-6 w-6 shrink-0 accent-[#3e8e41] disabled:opacity-40" />
                  <span className="min-w-0"><b className={`block ${g.off ? "text-spruce/65" : ""}`}>{c.name}</b><span className="block text-sm text-spruce/65">{empty ? "" : g.text}</span></span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {said && <p role="status" className="mt-3 rounded-2xl bg-sprout-2 px-4 py-3 text-sm font-semibold">{said}</p>}
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      {clients.length > 0 && <button type="button" disabled={busy || picked.length === 0} onClick={share} className="btn-primary mt-4 min-h-12 w-full justify-center disabled:opacity-50">
        {busy ? "Partage…" : picked.length ? `Partager avec ${picked.length} client${s(picked.length)}` : "Choisis au moins un client"}</button>}
    </div>
  );
}
