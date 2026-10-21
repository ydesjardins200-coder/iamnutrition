"use client";

import { useEffect, useState } from "react";
import { GlassCard, Lift, nf1, Segmented, SelectField, useDrawn, useHeroProfile, useTween } from "./shared";

type GoalKind = "lose" | "gain" | "eat";
const WEEKS = [4, 8, 12, 16, 24, 36, 52];

/**
 * Slide 3: target and pace chosen by the user. Only arithmetic on the user's own entries
 * (gap ÷ weeks); the chart is illustrative and promises no weight on any date.
 */
export function GoalCard() {
  const { profile, setProfile, touch } = useHeroProfile();
  const [goal, setGoal] = useState<GoalKind>("lose");
  const [target, setTarget] = useState(profile.lb - 15);
  const [weeks, setWeeks] = useState(12);

  // Suggested target when the goal changes.
  useEffect(() => {
    setTarget(goal === "lose" ? Math.max(90, profile.lb - 15) : goal === "gain" ? profile.lb + 8 : profile.lb);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal]);

  const diff = goal === "eat" ? 0 : target - profile.lb;
  const pace = diff / weeks; // lb per week (signed)
  const pctPerWeek = Math.abs(pace) / profile.lb;
  const wrongDirection = (goal === "lose" && diff >= 0) || (goal === "gain" && diff <= 0);
  const fast = !wrongDirection && pctPerWeek > 0.01;

  return (
    <GlassCard title="Calcule ton plan d'objectifs">
      <Segmented<GoalKind> label="Objectif" value={goal} onChange={(g) => { setGoal(g); touch(); }}
        options={[{ id: "lose", label: "Perte de poids" }, { id: "gain", label: "Prise de masse" }, { id: "eat", label: "Mieux manger" }]} />
      <div className="mt-5 grid gap-6 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="flex flex-col gap-3">
          <NumberField label="Poids actuel" value={profile.lb} onChange={(lb) => setProfile({ lb })} />
          {goal !== "eat" ? (
            <>
              <NumberField label="Poids visé" value={target} onChange={(v) => { setTarget(v); touch(); }} />
              <SelectField label="Délai souhaité" value={String(weeks)} onChange={(v) => { setWeeks(Number(v)); touch(); }}>
                {WEEKS.map((w) => <option key={w} value={w}>{w} semaines</option>)}
              </SelectField>
            </>
          ) : (
            <p className="rounded-2xl bg-spruce/[0.05] p-3 text-sm">
              On garde ton poids et on améliore ce qu&apos;il y a dans ton assiette : protéines à chaque repas, fibres, eau et légumes.
            </p>
          )}
        </div>
        <Lift className="rounded-2xl bg-white/55 p-3 shadow-[inset_0_1px_0_rgba(255,255,255,.9),0_22px_30px_-20px_rgba(18,55,42,.5)] ring-1 ring-white/60"><GoalChart start={profile.lb} end={goal === "eat" ? profile.lb : target} weeks={goal === "eat" ? 12 : weeks} /></Lift>
      </div>
      <Lift level={2}>
      <div className={`mt-5 flex items-start gap-3 rounded-2xl border border-white/70 p-3 text-sm shadow-[0_16px_28px_-18px_rgba(18,55,42,.55),inset_0_1px_0_rgba(255,255,255,.8)] ${wrongDirection || fast ? "bg-[#fcefd6]" : "bg-[#e3f2df]"}`} aria-live="polite">
        <span className="mt-0.5 shrink-0 text-leaf" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></svg>
        </span>
        <p>
          {goal === "eat" && <><strong>Maintien de ton poids.</strong> Ton plan vise la qualité, pas la balance.</>}
          {goal !== "eat" && wrongDirection && <><strong>Vérifie ton poids visé.</strong> Il devrait être {goal === "lose" ? "plus bas" : "plus haut"} que ton poids actuel.</>}
          {goal !== "eat" && !wrongDirection && (
            <>
              <strong>{pace > 0 ? "+" : "−"}{nf1.format(Math.abs(pace))} lb par semaine.</strong>{" "}
              {fast ? "C'est un rythme élevé : un rythme plus graduel est plus facile à maintenir." : "Un rythme réaliste et durable."}
            </>
          )}
        </p>
      </div>
      </Lift>
    </GlassCard>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      <span className="flex min-h-11 items-center rounded-xl border border-line bg-white/90 pr-3 focus-within:border-leaf focus-within:ring-2 focus-within:ring-leaf/20">
        <input type="number" inputMode="numeric" min={80} max={500} value={value}
          onChange={(e) => { const n = Number(e.target.value); if (n >= 80 && n <= 500) onChange(n); }}
          className="w-full min-w-0 bg-transparent px-3 py-2 text-[0.95rem] tabular-nums outline-none" />
        <span className="text-spruce/75">lb</span>
      </span>
    </label>
  );
}

/** Illustrative progression: smooth curve from current to target weight. */
export function GoalChart({ start, end, weeks }: { start: number; end: number; weeks: number }) {
  const s = useTween(start), e = useTween(end);
  const drawn = useDrawn(350);
  const draw = (delay: number, ms = 500): React.CSSProperties => ({ transition: `opacity ${ms}ms ease ${drawn ? delay : 0}ms`, opacity: drawn ? 1 : 0 });
  const W = 300, H = 190, pad = { l: 42, r: 12, t: 16, b: 28 };
  const lo = Math.min(s, e) - 4, hi = Math.max(s, e) + 4;
  const x = (k: number) => pad.l + k * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  // Ease-out curve: more change at the start, then stabilizing (illustrative).
  const pts = Array.from({ length: 13 }, (_, i) => { const k = i / 12; return [x(k), y(s + (e - s) * (1 - Math.pow(1 - k, 1.6)))] as const; });
  const d = pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
  const ticks = [lo + 4, (lo + hi) / 2, hi - 4];
  return (
    <figure className="flex flex-col">
      <figcaption className="text-sm font-medium">Ta progression visée</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label={`Illustration : de ${Math.round(start)} lb à ${Math.round(end)} lb sur ${weeks} semaines`}>
        <defs>
          <linearGradient id="goal-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3e8e41" stopOpacity=".22" /><stop offset="1" stopColor="#3e8e41" stopOpacity="0" /></linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="#12372a" strokeOpacity=".08" />
            <text x={pad.l - 12} y={y(v) + 3} fontSize="10" textAnchor="end" fill="#12372a" fillOpacity=".72">{Math.round(v)}</text>
          </g>
        ))}
        <path d={`${d} L${x(1)},${H - pad.b} L${x(0)},${H - pad.b} Z`} fill="url(#goal-fill)" style={draw(700, 600)} />
        {/* Progressive drawing of the curve on each display */}
        <path d={d} fill="none" stroke="#3e8e41" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" pathLength={1}
          strokeDasharray="1 1" strokeDashoffset={drawn ? 0 : 1}
          style={{ transition: drawn ? "stroke-dashoffset 1200ms cubic-bezier(.4,.1,.2,1)" : "none", filter: "drop-shadow(0 4px 5px rgba(18,55,42,.25))" }} />
        <circle cx={x(0)} cy={y(s)} r="5" fill="#fff" stroke="#3e8e41" strokeWidth="2.5" />
        <circle cx={x(1)} cy={y(e)} r="5.5" fill="#3e8e41" style={draw(1150, 300)} />
        <g transform={`translate(${Math.min(x(1) - 58, W - 70)},${Math.max(4, y(e) - 34)})`} style={draw(1250, 350)}>
          <rect width="56" height="24" rx="12" fill="#12372a" />
          <text x="28" y="16" fontSize="12" fontWeight="700" textAnchor="middle" fill="#fff">{Math.round(e)} lb</text>
        </g>
        {[0, 0.5, 1].map((k) => (
          <text key={k} x={x(k)} y={H - 8} fontSize="10" textAnchor={k === 0 ? "start" : k === 1 ? "end" : "middle"} fill="#12372a" fillOpacity=".72">
            {k === 0 ? "Aujourd'hui" : `${Math.round(weeks * k)} sem.`}
          </text>
        ))}
      </svg>
      <span className="text-[11px] text-spruce/70">Illustration de ton objectif, pas une prédiction.</span>
    </figure>
  );
}
