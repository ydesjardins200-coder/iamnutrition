"use client";

import { useEffect, useState } from "react";
import { Skeleton, nf0 } from "@/components/app/ui";
import { adminApi, type AdminPrompts } from "@/lib/api";

const WHEN: Record<string, string> = {
  "first-meal": "Après le premier repas", "three-days": "Après trois jours de repas", "first-activity": "Après la première activité", "seven-days": "Après sept jours actifs",
  "guided-session": "Cadenas : séance guidée", "create-program": "Cadenas : créer un plan d'entraînement", micronutrients: "Cadenas : vitamines et minéraux", "meal-planning": "Cadenas : plans de repas",
};
const field = "mt-1.5 block h-11 w-24 rounded-xl border border-spruce/15 bg-white px-3 text-base tabular-nums outline-none focus:border-leaf";

/** Admin › Forfaits: the switch of the invitations to Premium, their rhythm, and what members did with them. Counts of people only. */
export function PromptsAdmin() {
  const [p, setP] = useState<AdminPrompts | null>(null);
  const [gap, setGap] = useState("");
  const [pause, setPause] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const show = (x: AdminPrompts) => { setP(x); setGap(String(x.gapDays)); setPause(String(x.pauseDays)); };
  useEffect(() => { adminApi.prompts().then(show).catch(() => setError("Impossible de charger les invitations.")); }, []);

  async function save(enabled: boolean) {
    setError(null); setSaved(false);
    try { show(await adminApi.setPrompts({ enabled, gapDays: Number(gap), pauseDays: Number(pause) })); setSaved(true); }
    catch (e) { setError(e instanceof Error ? e.message : "Le changement n'a pas fonctionné."); }
  }
  return (
    <section aria-labelledby="invitations" className="mt-6 rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 id="invitations" className="font-display text-lg font-bold">Invitations à Premium</h2>
          <p className="text-sm text-spruce/65">Une carte sur la page Aujourd&apos;hui des membres gratuits, selon ce qu&apos;ils viennent de faire. Jamais aux abonnés, et chacun peut dire non.</p>
        </div>
        {p && (
          <button type="button" role="switch" aria-checked={p.enabled} aria-label="Invitations à Premium" onClick={() => save(!p.enabled)}
            className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${p.enabled ? "bg-leaf-dark" : "bg-spruce/20"}`}>
            <span aria-hidden className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-[left] ${p.enabled ? "left-7" : "left-1"}`} />
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeae6] px-3 py-2 text-sm text-[#7a2415]">{error}</p>}
      {!p ? (!error && <Skeleton className="mt-4 h-[260px] !rounded-2xl" />) : (
        <>
          <p className={`mt-3 text-sm font-semibold ${p.enabled ? "text-leaf-dark" : "text-spruce/75"}`}>{p.enabled ? "Allumées." : "Éteintes : les membres ne voient aucune invitation."}</p>
          <form onSubmit={(e) => { e.preventDefault(); save(p.enabled); }} className="mt-3 flex flex-wrap items-end gap-4">
            <label className="text-sm font-bold">Jours entre deux<input inputMode="numeric" value={gap} onChange={(e) => { setGap(e.target.value.replace(/\D/g, "")); setSaved(false); }} className={field} /></label>
            <label className="text-sm font-bold">Pause après deux refus (jours)<input inputMode="numeric" value={pause} onChange={(e) => { setPause(e.target.value.replace(/\D/g, "")); setSaved(false); }} className={field} /></label>
            <button type="submit" className="min-h-11 rounded-full border border-spruce/15 px-5 text-sm font-semibold">Enregistrer</button>
            {saved && <span role="status" className="pb-3 text-sm font-semibold text-leaf-dark">Enregistré</span>}
          </form>

          <div className="relative mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label="Résultats des invitations">
            <table className="w-full min-w-[620px] text-sm tabular-nums">
              <thead><tr className="text-left text-[12.5px] text-spruce/65">
                <th scope="col" className="py-2 pr-3 font-semibold">Moment</th>
                {["Vue", "Suivie", "Fermée", "Premium ensuite"].map((h) => <th key={h} scope="col" className="px-2 text-right font-semibold">{h}</th>)}
              </tr></thead>
              <tbody>
                {p.results.map((r) => (
                  <tr key={r.key} className="border-t border-spruce/[0.07]">
                    <th scope="row" className="py-2.5 pr-3 text-left font-normal"><span className="block font-semibold">{WHEN[r.key] ?? r.key}</span>{!r.asked && <span className="block text-[13px] text-spruce/65">{r.text}</span>}</th>
                    <td className="px-2 text-right">{nf0.format(r.shown)}</td>
                    <td className="px-2 text-right">{nf0.format(r.clicked)}</td>
                    <td className="px-2 text-right">{r.asked ? "–" : nf0.format(r.dismissed)}</td>
                    <td className="px-2 text-right font-bold">{nf0.format(r.premium)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[13px] leading-snug text-spruce/65">
            Des membres, pas des affichages. «&nbsp;Premium ensuite&nbsp;» : ils ont suivi l&apos;invitation, puis payé ce jour-là ou plus tard; ça ne prouve pas que l&apos;invitation les a convaincus.
            {p.optedOut > 0 && ` ${nf0.format(p.optedOut)} membre${p.optedOut > 1 ? "s ne veulent" : " ne veut"} plus en voir.`} Testeurs, équipe et pros non comptés.
          </p>
        </>
      )}
    </section>
  );
}
