"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ICONS, Ico, Spinner } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { api, can } from "@/lib/api";
import { upgradeHref } from "@/lib/carry";
import { fromISO, shortDate } from "@/lib/day";
import { progressOf, sessionApi, setsText, showLoad, unitOf, type Progress, type ProgressDay } from "@/lib/session";
import type { ExerciseInfo } from "@/lib/training";

/** The member's own progress on one exercise (Premium): record, gain, curve, last sessions. offer = a free member sees one line about it. */
export function ExerciseProgress({ exercise, offer = false }: { exercise: ExerciseInfo; offer?: boolean }) {
  const { me } = useMe();
  const allowed = can(me, "exercise-progress");
  const [data, setData] = useState<{ days: ProgressDay[]; metric: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!allowed) return;
    let stale = false;
    setData(null); setFailed(false);
    Promise.all([sessionApi.progress(exercise.id), api.getProfile()])
      .then(([days, p]) => { if (!stale) setData({ days, metric: p.unitSystem === "Metric" }); }).catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [allowed, exercise.id]);

  if (!allowed) return offer ? (
    <Link href={upgradeHref("progression", "/app/entrainement?vue=exercices")} className="app-press flex min-h-12 items-center gap-2.5 rounded-2xl bg-white px-4 py-2.5 text-[15px] font-semibold ring-1 ring-spruce/[0.08]">
      <Ico d={ICONS.lock} size={17} className="shrink-0 text-leaf-dark" /><span className="min-w-0 flex-1">Ta progression sur cet exercice, avec Premium</span><Ico d={ICONS.chevR} size={17} className="shrink-0 text-spruce/50" />
    </Link>
  ) : null;
  if (failed) return <p className="text-sm text-spruce/70">Ta progression n&apos;a pas pu être chargée.</p>;
  if (!data) return <Spinner />;
  const { days, metric } = data, m = exercise.measure;
  const p = progressOf(days, metric);
  if (!p) return <p className="rounded-2xl bg-white p-4 text-[15px] text-spruce/75 ring-1 ring-spruce/[0.06]">Pas encore noté. Ta progression commencera ici dès la première fois.</p>;
  const unit = p.byLoad ? (metric ? "kg" : "lb") : m === "Reps" ? "répétitions" : unitOf(m);
  return (
    <section aria-label="Ma progression" data-progress className="rounded-3xl bg-white p-4 ring-1 ring-spruce/[0.06]">
      <h3 className="text-[13px] font-semibold text-spruce/70">Ton record</h3>
      <p className="mt-0.5 font-display text-2xl font-bold leading-tight">{(p.byLoad ? showLoad(p.record.best.weightKg!, metric) : p.record.best.amount).toLocaleString("fr-CA")} {unit}</p>
      <p className="text-sm text-spruce/70">{p.byLoad && `${p.record.best.amount} répétition${p.record.best.amount > 1 ? "s" : ""} · `}{shortDate(p.record.date)}{p.gain > 0 && <> · <strong className="text-spruce">+{p.gain.toLocaleString("fr-CA")} {unit}</strong> depuis la première fois</>}</p>
      {p.points.length > 1 ? <Curve p={p} unit={unit} /> : <p className="mt-3 text-sm text-spruce/70">Ta courbe commence à la deuxième séance.</p>}
      <h3 className="mt-4 text-[13px] font-semibold text-spruce/70">{days.length > 1 ? "Tes dernières séances" : "Ta séance"}</h3>
      <ul className="mt-1 divide-y divide-spruce/[0.07]">
        {days.slice(-5).reverse().map((d) => <li key={d.date} className="flex items-baseline justify-between gap-4 py-2 text-[15px]"><span className="shrink-0 text-spruce/70">{shortDate(d.date)}</span><span className="text-right font-semibold tabular-nums">{setsText(d.sets, m, metric)}</span></li>)}
      </ul>
    </section>
  );
}

/** One line over time. The value of the point touched (the last one at rest) is written above it; every value of the last days is in the list. */
function Curve({ p, unit }: { p: Progress; unit: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(320);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(220, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = 150, pad = { l: 34, r: 12, t: 12, b: 24 };
  const pts = p.points.map((q) => ({ ...q, t: fromISO(q.date).getTime() }));
  const vs = pts.map((q) => q.value), low = Math.min(...vs), high = Math.max(...vs), round = high - low > 4 ? 5 : 1;
  // Clean numbers on the axis, with some air around the line.
  const lo = Math.max(0, Math.ceil(low / round) * round - round), hi = Math.floor(high / round) * round + round;
  const x = (t: number) => pad.l + ((t - pts[0].t) / (pts[pts.length - 1].t - pts[0].t)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const near = (clientX: number) => {
    const px = clientX - box.current!.getBoundingClientRect().left;
    setAt(pts.reduce((best, q, i) => (Math.abs(x(q.t) - px) < Math.abs(x(pts[best].t) - px) ? i : best), 0));
  };
  const i = at !== null && at < pts.length ? at : pts.length - 1, on = pts[i], last = pts[pts.length - 1];
  const text = (v: number) => `${v.toLocaleString("fr-CA")} ${unit}`;
  return (
    <div className="mt-3">
      <p aria-hidden className="text-sm"><strong className="tabular-nums">{text(on.value)}</strong> <span className="text-spruce/70">{shortDate(on.date)}</span></p>
      <div ref={box} className="mt-1 touch-pan-y" onPointerMove={(e) => near(e.clientX)} onPointerDown={(e) => near(e.clientX)} onPointerLeave={() => setAt(null)}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block max-w-full" role="img" aria-label={`Ta progression : de ${text(pts[0].value)} le ${shortDate(pts[0].date)} à ${text(last.value)} le ${shortDate(last.date)}`}>
          <g className="text-spruce" stroke="currentColor" strokeOpacity=".12">
            {[lo, hi].map((v) => <line key={v} x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} />)}
            {at !== null && <line x1={x(on.t)} x2={x(on.t)} y1={pad.t} y2={H - pad.b} strokeOpacity=".3" />}
          </g>
          <g className="text-spruce" fill="currentColor" fillOpacity=".7" fontSize="12">
            {[lo, hi].map((v) => <text key={v} x={pad.l - 7} y={y(v) + 4} textAnchor="end">{v.toLocaleString("fr-CA")}</text>)}
            <text x={pad.l} y={H - 5}>{shortDate(pts[0].date)}</text>
            <text x={W - pad.r} y={H - 5} textAnchor="end">{shortDate(last.date)}</text>
          </g>
          <g className="text-leaf">
            <path d={pts.map((q, k) => `${k ? "L" : "M"}${x(q.t).toFixed(1)},${y(q.value).toFixed(1)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {(pts.length <= 12 ? pts : [on]).map((q) => <circle key={q.date} cx={x(q.t)} cy={y(q.value)} r={q === on ? 5.5 : 4} fill="currentColor" />)}
          </g>
        </svg>
      </div>
    </div>
  );
}
