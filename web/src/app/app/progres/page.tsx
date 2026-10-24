"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, ErrorNote, ICONS, Ico, PageHead, Sheet, Spinner, fmtWeight, fmtWeightDelta, nf1 } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { api, type UnitSystem, type WeightHistory } from "@/lib/api";
import { shortDate, todayISO } from "@/lib/day";
import { kgToLb, lbToKg } from "@/lib/format";

const RANGES = [[30, "30 jours"], [90, "3 mois"], [365, "1 an"]] as const;

function Progress() {
  const { me } = useMe();
  const router = useRouter();
  const params = useSearchParams();
  const [days, setDays] = useState<number>(90);
  const [h, setH] = useState<WeightHistory | null>(null);
  const [unit, setUnit] = useState<UnitSystem>("Imperial");
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback((n: number) => api.weight(n).then(setH).catch(() => setError("Impossible de charger ton suivi.")), []);
  useEffect(() => { if (me.hasProfile) { load(days); } }, [me.hasProfile, days, load]);
  useEffect(() => { if (me.hasProfile) api.getProfile().then((p) => setUnit(p.unitSystem ?? "Imperial")).catch(() => {}); }, [me.hasProfile]);
  useEffect(() => { if (params.get("pesee") === "1") { setAdding(true); router.replace("/app/progres", { scroll: false }); } }, [params, router]);

  if (!me.hasProfile) return <Welcome />;

  return (
    <>
      <PageHead title="Progrès" action={<button type="button" onClick={() => setAdding(true)} className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Ajouter une pesée</button>} />
      {error && <ErrorNote>{error}</ErrorNote>}
      {!h ? <Spinner /> : (
        <div className="grid gap-4 lg:grid-cols-[1fr_300px] lg:items-start">
          <Card>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-spruce/60">Poids actuel</p>
                <p className="font-display text-4xl font-bold tabular-nums">{h.latest ? fmtWeight(h.latest, unit) : "—"}</p>
                {h.changeKg !== null && <p className="text-sm text-spruce/65">{fmtWeightDelta(h.changeKg, unit)} sur la période</p>}
              </div>
              <div role="tablist" aria-label="Période" className="grid grid-cols-3 gap-1 rounded-2xl bg-spruce/[0.05] p-1">
                {RANGES.map(([n, l]) => (
                  <button key={n} type="button" role="tab" aria-selected={days === n} onClick={() => { setDays(n); setH(null); }}
                    className={`min-h-10 rounded-xl px-3 text-sm font-semibold ${days === n ? "bg-white text-spruce shadow" : "text-spruce/60"}`}>{l}</button>
                ))}
              </div>
            </div>
            <WeightChart h={h} unit={unit} />
          </Card>

          <Card>
            <h2 className="font-display text-lg font-bold">Pesées</h2>
            {h.entries.length === 0 ? <p className="mt-2 text-sm text-spruce/65">Aucune pesée sur cette période.</p> : (
              <ul className="mt-2 max-h-[420px] divide-y divide-spruce/[0.07] overflow-y-auto">
                {[...h.entries].reverse().map((e) => (
                  <li key={e.date} className="flex items-center gap-3 py-2">
                    <span className="flex-1 text-sm text-spruce/70">{shortDate(e.date)}</span>
                    <span className="font-semibold tabular-nums">{fmtWeight(e.weightKg, unit)}</span>
                    <button type="button" aria-label={`Supprimer la pesée du ${shortDate(e.date)}`} onClick={async () => { await api.deleteWeight(e.date).catch(() => {}); load(days); }}
                      className="grid h-10 w-10 place-items-center rounded-full text-spruce/45 hover:bg-[#fbeceb] hover:text-[#a3321f]"><Ico d={ICONS.trash} size={16} /></button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Ajouter une pesée">
        <WeighInForm unit={unit} last={h?.latest ?? null} onSaved={() => { setAdding(false); load(days); }} />
      </Sheet>
    </>
  );
}

function WeighInForm({ unit, last, onSaved }: { unit: UnitSystem; last: number | null; onSaved: () => void }) {
  const [date, setDate] = useState(todayISO());
  const [value, setValue] = useState(last ? nf1.format(unit === "Metric" ? last : kgToLb(last)).replace(/\s/g, "") : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = Number(value.replace(",", "."));
  const kg = unit === "Metric" ? n : lbToKg(n);
  const valid = Number.isFinite(kg) && kg >= 25 && kg <= 350;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) { setError("Entre un poids valide."); return; }
    setBusy(true); setError(null);
    try { await api.putWeight(date, kg); onSaved(); }
    catch { setError("L'enregistrement n'a pas fonctionné. Réessaie."); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-bold">Poids ({unit === "Metric" ? "kg" : "lb"})
        <input data-autofocus inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error}
          className="mt-2 h-14 w-full rounded-2xl border border-spruce/15 bg-white px-4 text-center text-2xl font-bold tabular-nums outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
      </label>
      <label className="block text-sm font-bold">Date
        <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)}
          className="mt-2 h-12 w-full rounded-2xl border border-spruce/15 bg-white px-4 text-base outline-none focus:border-leaf" />
      </label>
      <p className="text-sm text-spruce/60">Pèse-toi idéalement le matin, à la même heure. Ta pesée la plus récente met à jour tes cibles.</p>
      {error && <p role="alert" className="text-sm text-[#8a2a20]">{error}</p>}
      <button type="submit" disabled={busy} className="btn-primary min-h-12 w-full justify-center">{busy ? "Enregistrement…" : "Enregistrer"}</button>
    </form>
  );
}

/** Weight line (SVG, no library). Width follows the container so labels stay readable on mobile. */
function WeightChart({ h, unit }: { h: WeightHistory; unit: UnitSystem }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 480 ? 220 : 260, pad = { l: 40, r: 14, t: 16, b: 28 };
  const pts = useMemo(() => h.entries.map((e) => ({ t: new Date(e.date + "T12:00:00").getTime(), v: unit === "Metric" ? e.weightKg : kgToLb(e.weightKg), d: e.date })), [h, unit]);
  if (pts.length < 2) return <div ref={box}><p className="mt-8 rounded-2xl bg-spruce/[0.04] p-6 text-center text-sm text-spruce/65">{pts.length === 1 ? "Ajoute une deuxième pesée pour voir ta courbe." : "Ajoute ta première pesée pour commencer ta courbe."}</p></div>;
  // Time axis: from the first weigh-in of the period to the last (the line uses the whole width).
  const t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, t0 + 864e5);
  const vs = pts.map((p) => p.v), lo = Math.floor(Math.min(...vs) - 1), hi = Math.ceil(Math.max(...vs) + 1);
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const ticks = [lo, (lo + hi) / 2, hi];
  const first = pts[0], last = pts[pts.length - 1];
  return (
    <div ref={box} className="mt-6">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-full" role="img" aria-label={`Courbe de poids : de ${nf1.format(first.v)} à ${nf1.format(last.v)} ${unit === "Metric" ? "kg" : "lb"}`}>
        <defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3e8e41" stopOpacity=".22" /><stop offset="1" stopColor="#3e8e41" stopOpacity="0" /></linearGradient></defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#12372a" strokeOpacity=".08" />
            <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#12372a" fillOpacity=".55">{nf1.format(v)}</text>
          </g>
        ))}
        <path d={`${d} L${x(last.t)},${H - pad.b} L${x(first.t)},${H - pad.b}Z`} fill="url(#wg)" />
        <path d={d} fill="none" stroke="#3e8e41" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p) => <circle key={p.d} cx={x(p.t)} cy={y(p.v)} r="4" fill="#fff" stroke="#3e8e41" strokeWidth="2" />)}
        <text x={pad.l} y={H - 8} fontSize="12" fill="#12372a" fillOpacity=".55">{shortDate(first.d)}</text>
        <text x={W - pad.r} y={H - 8} textAnchor="end" fontSize="12" fill="#12372a" fillOpacity=".55">{shortDate(last.d)}</text>
      </svg>
    </div>
  );
}

export default function ProgressPage() {
  return <Suspense fallback={<Spinner />}><Progress /></Suspense>;
}
