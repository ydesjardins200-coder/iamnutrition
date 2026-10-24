"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Card, ICONS, Ico, fmtWeight, fmtWeightDelta, nf1 } from "@/components/app/ui";
import { templateApi, type PlanProgram, type ProgramStatus, type UnitSystem } from "@/lib/api";
import { fromISO, shortDate } from "@/lib/day";
import { kgToLb } from "@/lib/format";
import { DURATION_LABEL, rangeText } from "./templates";

/** Maintenance programs: stable within ± this many kg (NutritionSettings.ProjectionMaintainToleranceKg). */
const MAINTAIN_TOLERANCE_KG = 1;

const STATUS: Record<ProgramStatus, { title: string; tone: "good" | "warn" | "info" }> = {
  OnTrack: { title: "Tu es dans la fourchette prévue", tone: "good" },
  Ahead: { title: "Ça avance plus vite que prévu", tone: "warn" },
  Behind: { title: "Ça avance plus lentement que prévu", tone: "warn" },
  Drifting: { title: "Ton poids s'éloigne de ta zone stable", tone: "warn" },
  NoData: { title: "Ajoute une pesée pour comparer", tone: "info" },
};

function statusText(p: PlanProgram, unit: UnitSystem) {
  const days = p.weights.length ? fromISO(p.weights[p.weights.length - 1].date).getTime() : 0;
  const elapsed = days ? Math.round((days - fromISO(p.startDate).getTime()) / 864e5) : 0;
  const expected = rangeText(p.expectedMinKg, p.expectedMaxKg, 1, unit);
  const change = p.changeKg !== null ? `${fmtWeightDelta(p.changeKg, unit)} en ${elapsed} jour${elapsed > 1 ? "s" : ""}` : "";
  switch (p.status) {
    case "OnTrack": return `${change}.${expected ? ` Prévu : entre ${expected}.` : ""} Continue comme ça.`;
    case "Ahead": return `${change}.${expected ? ` Prévu : entre ${expected}.` : ""} Un changement trop rapide n'est pas toujours souhaitable : assure-toi de manger toutes tes portions. Si ça continue, parles-en à un professionnel.`;
    case "Behind": return `${change}.${expected ? ` Prévu : entre ${expected}.` : ""} D'une semaine à l'autre, l'eau et le sel font varier la balance. Si l'écart dure deux semaines, revois tes portions ou parles-en à un professionnel.`;
    case "Drifting": return `${change}. Vérifie tes portions et ton niveau d'activité dans ton profil.`;
    default: return "Ta pesée de départ est enregistrée. Pèse-toi une fois par semaine, le matin, pour suivre la courbe.";
  }
}

/** Follow-up of the started plan template: expected range vs weigh-ins. compact = Today page. */
export function ProgramCard({ unit, compact = false, onEnded }: { unit: UnitSystem; compact?: boolean; onEnded?: () => void }) {
  const [p, setP] = useState<PlanProgram | null | undefined>(undefined);
  const [armed, setArmed] = useState(false);
  useEffect(() => { templateApi.current().then((x) => setP(x ?? null)).catch(() => setP(null)); }, []);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  if (!p) return null;

  const s = STATUS[p.status];
  const tone = s.tone === "good" ? "bg-sprout-2 border-sprout" : s.tone === "warn" ? "bg-[#fdf3e3] border-[#f3dcb4]" : "bg-spruce/[0.03] border-spruce/10";
  const icon = s.tone === "good" ? ICONS.check : s.tone === "warn" ? "M12 8v5M12 16h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z" : ICONS.scale;
  const left = Math.max(0, p.totalDays - p.day);
  const title = p.finished ? "Plan terminé" : p.duration === "Month" ? `Semaine ${Math.min(4, Math.floor((Math.max(p.day, 1) - 1) / 7) + 1)} sur 4` : p.duration === "Week" ? `Jour ${Math.max(p.day, 1)} sur 7` : "Journée type";

  const header = (
    <>
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-leaf-dark">Ton plan · {p.templateName} · {DURATION_LABEL[p.duration]}</p>
      <h2 className="mt-1 font-display text-2xl font-bold">{title}</h2>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-spruce/[0.08]" role="progressbar" aria-label="Avancement du plan" aria-valuenow={p.day} aria-valuemin={0} aria-valuemax={p.totalDays}>
        <div className="h-full rounded-full bg-leaf" style={{ width: `${(p.day / p.totalDays) * 100}%` }} />
      </div>
    </>
  );

  const statusBox = (
    <div className={`mt-4 flex gap-3 rounded-2xl border p-4 ${tone}`} role="status">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${s.tone === "good" ? "bg-leaf text-white" : s.tone === "warn" ? "bg-[#e9a23b] text-white" : "bg-white text-spruce/70"}`}><Ico d={icon} size={18} /></span>
      <div>
        <p className="font-display text-lg font-bold leading-snug">{p.finished ? "Bravo, tu as terminé ton plan" : s.title}</p>
        <p className="mt-1 text-sm leading-relaxed text-spruce/80">{statusText(p, unit)}</p>
      </div>
    </div>
  );

  if (compact) return (
    <Card className="mt-4">
      {header}
      {statusBox}
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href="/app/progres" className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5">Voir le suivi</Link>
        <Link href="/app/plans" className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5"><Ico d={ICONS.planMeal} size={18} />Mon plan</Link>
      </div>
    </Card>
  );

  return (
    <Card className="mb-4">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
        <div>
          {header}
          {statusBox}
          <dl className="mt-4 grid grid-cols-3 gap-2">
            {([["Départ", fmtWeight(p.startWeightKg, unit)], ["Aujourd'hui", p.latestWeightKg ? fmtWeight(p.latestWeightKg, unit) : "—"], ["Jours restants", String(left)]] as const).map(([l, v]) => (
              <div key={l} className="rounded-xl bg-spruce/[0.035] p-3"><dt className="text-xs text-spruce/60">{l}</dt><dd className="font-display text-lg font-bold tabular-nums">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {p.finished
              ? <Link href="/app/plans-types" className="btn-primary min-h-11 !px-5">Choisir un autre plan type</Link>
              : <Link href="/app/plans" className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5"><Ico d={ICONS.planMeal} size={18} />Voir mon plan</Link>}
            <button type="button" onClick={async () => { if (!armed) { setArmed(true); return; } await templateApi.end().catch(() => {}); setP(null); onEnded?.(); }}
              className={`min-h-11 rounded-full px-4 text-sm font-semibold ${armed ? "bg-[#a3321f] text-white" : "text-spruce/60 hover:text-[#a3321f]"}`}>{armed ? "Confirmer" : p.finished ? "Fermer le suivi" : "Arrêter le suivi"}</button>
          </div>
        </div>
        <div>
          <h3 className="font-display text-lg font-bold">Prévu vs réel</h3>
          <ProgramChart p={p} unit={unit} />
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-spruce/65">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-3.5 rounded-sm bg-leaf/30" />{p.endMinKg === null ? "Zone stable" : "Fourchette prévue"}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-spruce" />Tes pesées</span>
          </div>
          <p className="mt-2 text-xs text-spruce/55">Estimation, pas une garantie. Les résultats varient d&apos;une personne à l&apos;autre.</p>
        </div>
      </div>
    </Card>
  );
}

function ProgramChart({ p, unit }: { p: PlanProgram; unit: UnitSystem }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(560);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 420 ? 200 : 230, pad = { l: 40, r: 14, t: 14, b: 28 };
  const conv = (kg: number) => (unit === "Metric" ? kg : kgToLb(kg));
  const t0 = fromISO(p.startDate).getTime();
  const total = Math.max(p.totalDays, 1);

  const model = useMemo(() => {
    const start = p.startWeightKg;
    const endLo = p.endMinKg !== null ? start + p.endMinKg : start - MAINTAIN_TOLERANCE_KG;
    const endHi = p.endMaxKg !== null ? start + p.endMaxKg : start + MAINTAIN_TOLERANCE_KG;
    const startLo = p.endMinKg !== null ? start : start - MAINTAIN_TOLERANCE_KG;
    const startHi = p.endMinKg !== null ? start : start + MAINTAIN_TOLERANCE_KG;
    const pts = p.weights.map((w) => ({ day: (fromISO(w.date).getTime() - t0) / 864e5, kg: w.weightKg, d: w.date }));
    if (!pts.some((q) => q.day <= 0)) pts.unshift({ day: 0, kg: start, d: "depart" });
    const all = [startLo, startHi, endLo, endHi, ...pts.map((x) => x.kg)].map(conv);
    const step = unit === "Metric" ? 0.5 : 1;
    return { step, startLo, startHi, endLo, endHi, pts, lo: Math.floor((Math.min(...all) - step) / step) * step, hi: Math.ceil((Math.max(...all) + step) / step) * step };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p, unit, t0]);

  const x = (day: number) => pad.l + (Math.min(Math.max(day, 0), total) / total) * (W - pad.l - pad.r);
  const y = (kg: number) => pad.t + (1 - (conv(kg) - model.lo) / (model.hi - model.lo)) * (H - pad.t - pad.b);
  const ticks = [model.lo, Math.round((model.lo + model.hi) / 2 / model.step) * model.step, model.hi];
  const line = model.pts.map((q, i) => `${i ? "L" : "M"}${x(q.day).toFixed(1)},${y(q.kg).toFixed(1)}`).join(" ");
  const today = (Date.now() - t0) / 864e5;
  const end = shortDate(p.endDate);

  return (
    <div ref={box} className="mt-3">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-full" role="img"
        aria-label={`Fourchette prévue du ${shortDate(p.startDate)} au ${end}${model.pts.length ? `, dernière pesée ${nf1.format(conv(model.pts[model.pts.length - 1].kg))} ${unit === "Metric" ? "kg" : "lb"}` : ""}`}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={pad.t + (1 - (v - model.lo) / (model.hi - model.lo)) * (H - pad.t - pad.b)} y2={pad.t + (1 - (v - model.lo) / (model.hi - model.lo)) * (H - pad.t - pad.b)} stroke="#12372a" strokeOpacity=".08" />
            <text x={pad.l - 8} y={pad.t + (1 - (v - model.lo) / (model.hi - model.lo)) * (H - pad.t - pad.b) + 4} textAnchor="end" fontSize="12" fill="#12372a" fillOpacity=".55">{nf1.format(v)}</text>
          </g>
        ))}
        <path d={`M${x(0)},${y(model.startHi)} L${x(total)},${y(model.endHi)} L${x(total)},${y(model.endLo)} L${x(0)},${y(model.startLo)} Z`} fill="#3e8e41" fillOpacity=".16" />
        <path d={`M${x(0)},${y((model.startHi + model.startLo) / 2)} L${x(total)},${y((model.endHi + model.endLo) / 2)}`} stroke="#3e8e41" strokeWidth="1.5" strokeDasharray="5 5" fill="none" />
        {today > 0 && today < total && <line x1={x(today)} x2={x(today)} y1={pad.t} y2={H - pad.b} stroke="#12372a" strokeOpacity=".3" strokeDasharray="3 3" />}
        {line && <path d={line} fill="none" stroke="#12372a" strokeWidth="2" strokeLinejoin="round" />}
        {model.pts.map((q, i) => (
          <circle key={q.d} cx={x(q.day)} cy={y(q.kg)} r={i === model.pts.length - 1 ? 5 : 4} fill={i === model.pts.length - 1 ? "#e9a23b" : "#12372a"} stroke="#12372a" strokeWidth={i === model.pts.length - 1 ? 1.5 : 0} />
        ))}
        <text x={pad.l} y={H - 8} fontSize="12" fill="#12372a" fillOpacity=".55">{shortDate(p.startDate)}</text>
        <text x={W - pad.r} y={H - 8} textAnchor="end" fontSize="12" fill="#12372a" fillOpacity=".55">{end}</text>
      </svg>
    </div>
  );
}
