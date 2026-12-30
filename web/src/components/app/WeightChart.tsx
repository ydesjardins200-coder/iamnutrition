"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { UnitSystem, WeightPoint } from "@/lib/api";
import { shortDate } from "@/lib/day";
import { kgToLb } from "@/lib/format";
import { nf1 } from "./ui";

/** Weight line (SVG, no library). Width follows the container so labels stay readable on mobile. */
export function WeightChart({ entries, unit, readOnly = false }: { entries: WeightPoint[]; unit: UnitSystem; readOnly?: boolean }) {
  const [selected, select] = useState("");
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
  const pts = useMemo(() => entries.map((e) => ({ t: new Date(e.date + "T12:00:00").getTime(), v: unit === "Metric" ? e.weightKg : kgToLb(e.weightKg), d: e.date })), [entries, unit]);
  if (pts.length < 2) return <div ref={box}><p className="mt-8 rounded-2xl bg-spruce/[0.04] p-6 text-center text-sm text-spruce/65">{readOnly ? (pts.length === 1 ? "Une seule pesée pour l'instant. La courbe commence à la deuxième." : "Aucune pesée pour l'instant.") : pts.length === 1 ? "Ajoute une deuxième pesée pour voir ta courbe." : "Ajoute ta première pesée pour commencer ta courbe."}</p></div>;
  // Time axis: from the first weigh-in of the period to the last (the line uses the whole width).
  const t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, t0 + 864e5);
  const vs = pts.map((p) => p.v), lo = Math.floor(Math.min(...vs) - 1), hi = Math.ceil(Math.max(...vs) + 1);
  const x = (t: number) => pad.l + ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  const ticks = [lo, (lo + hi) / 2, hi];
  const first = pts[0], last = pts[pts.length - 1];
  const active = pts.find(p=>p.d===selected) ?? last;
  const label = shortDate(active.d) + " · " + nf1.format(active.v) + (unit === "Metric" ? " kg" : " lb");
  function inspect(e: React.PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) * W / rect.width;
    select(pts.reduce((a,b)=>Math.abs(x(b.t)-px)<Math.abs(x(a.t)-px)?b:a).d);
  }
  return (
    <div ref={box} className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1 rounded-2xl bg-spruce px-4 py-3 text-white">
        <span className="text-sm">Pesée sélectionnée</span><strong>{label}</strong>
      </div>
      <svg onPointerDown={inspect} onPointerMove={e=>{if(e.buttons===1) inspect(e);}} style={{touchAction:"pan-y", cursor:"crosshair"}} width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-full text-spruce" role="img" aria-label={`Courbe de poids : de ${nf1.format(first.v)} à ${nf1.format(last.v)} ${unit === "Metric" ? "kg" : "lb"}`}>
        <defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3e8e41" stopOpacity=".22" /><stop offset="1" stopColor="#3e8e41" stopOpacity="0" /></linearGradient></defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity=".08" />
            <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="currentColor" fillOpacity=".65">{nf1.format(v)}</text>
          </g>
        ))}
        <path d={`${d} L${x(last.t)},${H - pad.b} L${x(first.t)},${H - pad.b}Z`} fill="url(#wg)" />
        <path d={d} fill="none" stroke="#3e8e41" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {pts.map((p) => <circle key={p.d} cx={x(p.t)} cy={y(p.v)} r="4" fill="#fff" stroke="#3e8e41" strokeWidth="2" />)}
        <line x1={x(active.t)} x2={x(active.t)} y1={pad.t} y2={H-pad.b} stroke="#39834d" strokeDasharray="4 4" />
        <circle cx={x(active.t)} cy={y(active.v)} r="7" fill="#cefa92" stroke="#12372a" strokeWidth="3" />
        <text x={pad.l} y={H - 8} fontSize="12" fill="currentColor" fillOpacity=".65">{shortDate(first.d)}</text>
        <text x={W - pad.r} y={H - 8} textAnchor="end" fontSize="12" fill="currentColor" fillOpacity=".65">{shortDate(last.d)}</text>
      </svg>
      <input className="block h-11 w-full accent-[#246642]" type="range" aria-label="Explorer les pesées" aria-valuetext={label}
        min={0} max={pts.length-1} value={pts.indexOf(active)} onChange={e=>select(pts[Number(e.target.value)].d)}/>
      <p className="text-center text-xs text-spruce/70">Glisse sur la courbe ou déplace le curseur.</p>
    </div>
  );
}
