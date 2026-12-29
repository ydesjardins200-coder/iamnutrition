"use client";

import { useEffect, useState } from "react";
import { Skeleton, nf0 } from "@/components/app/ui";
import { adminApi, type AdminRetention, type RetentionMark } from "@/lib/api";

const iso = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const ago = (days: number) => iso(new Date(Date.now() - days * 86_400_000));
const PRESETS = [["3 mois", 90], ["6 mois", 180], ["12 mois", 365]] as const;
const NAME: Record<number, string> = { 1: "Lendemain", 7: "7 jours", 14: "14 jours", 30: "30 jours", 60: "60 jours", 90: "90 jours" };
const pct = (m: RetentionMark) => Math.round((m.back / m.eligible) * 100);
const input = "h-10 rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf";

function group(start: string, by: AdminRetention["by"]) {
  const d = new Date(`${start}T12:00:00`);
  return by === "month" ? d.toLocaleDateString("fr-CA", { month: "short", year: "numeric" }) : d.toLocaleDateString("fr-CA", { day: "numeric", month: "short" });
}

/**
 * Do members come back? The whole period first, then one row per group of sign-ups. One hue, darker when more come back;
 * the figure is always written, so colour is never the only sign. Counts only: no name, no health data.
 */
export function Retention() {
  const [range, setRange] = useState<{ from: string; to: string; preset: number | null }>(() => ({ from: ago(179), to: ago(0), preset: 180 }));
  const [r, setR] = useState<AdminRetention | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let stale = false;
    setError(null);
    adminApi.retention(range.from, range.to).then((x) => { if (!stale) setR(x); })
      .catch((e) => { if (!stale) setError(e instanceof Error ? e.message : "Impossible de charger la rétention."); });
    return () => { stale = true; };
  }, [range.from, range.to]);
  // A date being typed or cleared is not a period yet: the figures on screen stay.
  const pick = (k: "from" | "to", v: string) => { if (/^20\d\d-\d\d-\d\d$/.test(v)) setRange((x) => ({ ...x, [k]: v, preset: null })); };

  return (
    <section aria-labelledby="retention" className="min-w-0 rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
      <h2 id="retention" className="font-display text-lg font-bold">Est-ce qu&apos;ils reviennent&nbsp;?</h2>
      <p className="text-sm text-spruce/65">Part des nouveaux comptes qui ont noté un aliment ou un exercice, selon le temps depuis l&apos;inscription. Testeurs, équipe et pros non comptés.</p>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Période de la rétention" className="flex rounded-full bg-spruce/[0.05] p-1">
          {PRESETS.map(([label, days]) => (
            <button key={days} type="button" aria-pressed={range.preset === days} onClick={() => setRange({ from: ago(days - 1), to: ago(0), preset: days })}
              className={`min-h-9 rounded-full px-3.5 text-sm font-semibold ${range.preset === days ? "bg-white text-spruce shadow-sm" : "text-spruce/65 hover:text-spruce"}`}>{label}</button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3 text-sm font-semibold">
          <label className="flex items-center gap-2">Du<input type="date" value={range.from} max={range.to} onChange={(e) => pick("from", e.target.value)} className={input} /></label>
          <label className="flex items-center gap-2">au<input type="date" value={range.to} min={range.from} max={ago(0)} onChange={(e) => pick("to", e.target.value)} className={input} /></label>
        </div>
      </div>

      {error ? <p role="alert" className="mt-4 text-sm text-[#a3321f]">{error}</p>
        : !r ? <Skeleton className="mt-4 h-[220px] !rounded-2xl" />
        : r.size === 0 ? <p className="mt-4 text-sm text-spruce/65">Aucun compte créé sur cette période.</p>
        : (
          <>
            <dl className="mt-4 grid grid-cols-3 gap-2 lg:grid-cols-6">
              {r.marks.map((m) => (
                <div key={m.day} className="rounded-2xl bg-spruce/[0.03] p-3">
                  <dt className="text-[13px] font-semibold text-spruce/65">{NAME[m.day]}</dt>
                  <dd>
                    <span className="block font-display text-2xl font-bold tabular-nums">{m.eligible ? `${pct(m)} %` : "–"}</span>
                    <span className="block text-[12.5px] tabular-nums text-spruce/65">{m.eligible ? `${nf0.format(m.back)} sur ${nf0.format(m.eligible)}` : "trop tôt"}</span>
                  </dd>
                </div>
              ))}
            </dl>

            <div className="relative mt-4 overflow-x-auto" tabIndex={0} role="region" aria-label="Rétention par groupe d'inscription">
              <table className="w-full min-w-[540px] border-separate border-spacing-[2px] text-sm tabular-nums">
                <thead>
                  <tr className="text-left text-[12.5px] text-spruce/65">
                    <th scope="col" className="sticky left-0 bg-white py-1.5 pr-3 font-semibold">{r.by === "week" ? "Semaine du" : "Mois"}</th>
                    <th scope="col" className="pr-3 text-right font-semibold">Comptes</th>
                    {r.marks.map((m) => <th key={m.day} scope="col" className="px-2 text-center font-semibold">{NAME[m.day]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {r.cohorts.map((c) => (
                    <tr key={c.start}>
                      <th scope="row" className="sticky left-0 whitespace-nowrap bg-white py-1 pr-3 text-left font-semibold">{group(c.start, r.by)}</th>
                      <td className="pr-3 text-right">{nf0.format(c.size)}</td>
                      {c.marks.map((m) => m.eligible
                        ? <td key={m.day} className="rounded-md px-2 py-1.5 text-center font-semibold" style={{ background: `rgb(62 142 65 / ${(0.06 + (pct(m) / 100) * 0.44).toFixed(2)})` }}>{pct(m)} %<span className="block text-[11.5px] font-normal leading-tight text-spruce/80">{nf0.format(m.back)}/{nf0.format(m.eligible)}</span></td>
                        : <td key={m.day} className="px-2 py-1.5 text-center text-spruce/55"><span aria-hidden>–</span><span className="sr-only">trop tôt</span></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[13px] leading-snug text-spruce/65">
              «&nbsp;7 jours&nbsp;» veut dire actif au moins une fois entre le 7<sup>e</sup> et le 13<sup>e</sup> jour après l&apos;inscription; même règle pour les suivants.
              Un compte n&apos;entre dans une colonne qu&apos;une fois ces jours passés. Les comptes supprimés ne sont plus là pour être comptés. Avec peu de comptes, un pourcentage bouge vite&nbsp;: regarde aussi les nombres.
            </p>
          </>
        )}
    </section>
  );
}
