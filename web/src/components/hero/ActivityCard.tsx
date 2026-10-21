"use client";

import { useEffect, useMemo, useState } from "react";
import { exercisesWithFallback } from "@/lib/calc";
import { GlassCard, Lift, nf0, useDrawn, SelectField, Slider, useDebouncedEffect, useHeroProfile, useTween } from "./shared";

/**
 * Activities grouped by type, with the intensity mapped onto the existing catalog codes
 * (Dom's Excel METs, NutritionSettings.Exercises). Nothing invented: calories come from the engine.
 */
const ACTIVITIES: { id: string; label: string; icon: string; levels: { label: string; code: string }[] }[] = [
  { id: "run", label: "Course", icon: "run", levels: [{ label: "Modérée", code: "jog_moderate" }, { label: "Élevée", code: "run_10_12kmh" }] },
  { id: "walk", label: "Marche", icon: "walk", levels: [{ label: "Modérée", code: "walk_5kmh" }] },
  { id: "bike", label: "Vélo", icon: "bike", levels: [{ label: "Modérée", code: "bike_moderate" }, { label: "Élevée", code: "bike_intense" }] },
  { id: "weights", label: "Musculation", icon: "weights", levels: [{ label: "Modérée", code: "weights" }, { label: "Élevée (circuit)", code: "weights_circuit" }] },
  { id: "elliptical", label: "Elliptique", icon: "bike", levels: [{ label: "Légère", code: "elliptical_light" }, { label: "Modérée", code: "elliptical_medium" }, { label: "Élevée", code: "elliptical_vigorous" }] },
  { id: "stairs", label: "Escalier", icon: "walk", levels: [{ label: "Modérée", code: "stair_sim" }] },
];

const QUICK = ["run_10_12kmh", "walk_5kmh", "bike_moderate", "weights"];
const QUICK_LABEL: Record<string, string> = { run_10_12kmh: "Course", walk_5kmh: "Marche", bike_moderate: "Vélo", weights: "Musculation" };

/** Slide 2: energy spent by an activity, computed by the engine from the weight entered on slide 1. */
export function ActivityCard() {
  const { profile, touch } = useHeroProfile();
  const [activity, setActivity] = useState("run");
  const [levelIdx, setLevelIdx] = useState(0);
  const [minutes, setMinutes] = useState(45);
  const [kcalPerHour, setKcalPerHour] = useState<Record<string, number> | null>(null);
  const [offline, setOffline] = useState(false);

  const a = ACTIVITIES.find((x) => x.id === activity)!;
  const level = a.levels[Math.min(levelIdx, a.levels.length - 1)];
  useEffect(() => { setLevelIdx(0); }, [activity]);

  useDebouncedEffect(async (signal) => {
    try {
      const list = await exercisesWithFallback(profile.lb, signal);
      setKcalPerHour(Object.fromEntries(list.map((x) => [x.code, x.kcalPerHour])));
      setOffline(false);
    } catch { if (!signal.aborted) setOffline(true); }
  }, [profile.lb], 150);

  const kcal = kcalPerHour ? (kcalPerHour[level.code] * minutes) / 60 : null;
  const drawn = useDrawn();
  const shownKcal = useTween(drawn ? kcal ?? 0 : 0, 700);
  const progress = useTween(drawn ? Math.min(1, minutes / 90) : 0, 700);
  const quick = useMemo(() => QUICK.map((c) => ({ code: c, label: QUICK_LABEL[c], kcal: kcalPerHour?.[c] })), [kcalPerHour]);

  return (
    <GlassCard title="Calcule ta dépense selon ton activité">
      <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="flex flex-col gap-3">
          <SelectField label="Activité" value={activity} onChange={(v) => { setActivity(v); touch(); }}>
            {ACTIVITIES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </SelectField>
          <Slider label="Durée" value={minutes} min={10} max={120} step={5} display={`${minutes} min`} onChange={(m) => { setMinutes(m); touch(); }} />
          <SelectField label="Intensité" value={String(levelIdx)} onChange={(v) => { setLevelIdx(Number(v)); touch(); }}>
            {a.levels.map((l, i) => <option key={l.code} value={i}>{l.label}</option>)}
          </SelectField>
          <p className="text-xs text-spruce/75">Calculé pour {profile.lb} lb, le poids entré à l&apos;étape précédente.</p>
        </div>
        <Lift className="flex justify-center">
          <div className="rounded-full bg-[radial-gradient(circle_at_40%_30%,rgba(255,255,255,.75),rgba(255,255,255,.28)_70%)] p-2.5 shadow-[inset_0_2px_8px_rgba(18,55,42,.14),inset_0_-1px_0_rgba(255,255,255,.8),0_24px_34px_-18px_rgba(18,55,42,.5)]">
          <ActivityOrbit progress={progress} icon={a.icon} value={kcal === null ? "—" : nf0.format(shownKcal)}
            caption={kcal === null ? "calcul indisponible" : "calories dépensées (estimation)"} size={190} />
          </div>
        </Lift>
      </div>
      <Lift level={2}>
      <ul className="mt-5 grid grid-cols-2 gap-2.5">
        {quick.map((q, i) => (
          <li key={q.code} style={{ transitionDelay: drawn ? `${300 + i * 90}ms` : "0ms" }}
            className={`flex items-center gap-2.5 rounded-2xl border border-white/70 bg-white/70 px-3 py-2.5 shadow-[0_16px_28px_-18px_rgba(18,55,42,.55),inset_0_1px_0_rgba(255,255,255,.8)] transition-[opacity,translate] duration-500 motion-reduce:transition-none ${drawn ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
            <span className="text-leaf"><ActivityIcon name={q.code.startsWith("run") ? "run" : q.code.startsWith("walk") ? "walk" : q.code.startsWith("bike") ? "bike" : "weights"} /></span>
            <span className="text-sm"><span className="font-semibold">{q.label}</span><br />
              <span className="text-xs text-spruce/70">{q.kcal ? `≈ ${nf0.format(Math.round(q.kcal / 10) * 10)} kcal/h` : "—"}</span>
            </span>
          </li>
        ))}
      </ul>
      </Lift>
      {offline && <p className="mt-3 text-center text-xs text-spruce/75">Le calcul des calories revient dès que le service est disponible.</p>}
    </GlassCard>
  );
}

/** Activity ring: fills with the duration (90 min = full ring). */
export function ActivityOrbit({ progress, value, caption, icon, size = 200 }:
  { progress: number; value: string; caption: string; icon: string; size?: number }) {
  const stroke = size * 0.11, r = (size - stroke) / 2 - 4, circ = 2 * Math.PI * r;
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <defs>
          <linearGradient id="act-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6fc06f" /><stop offset=".6" stopColor="#3e8e41" /><stop offset="1" stopColor="#e9a23b" />
          </linearGradient>
          <filter id="act-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="5" stdDeviation="6" floodColor="#12372a" floodOpacity=".25" />
          </filter>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#12372a" strokeOpacity=".07" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#act-grad)" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={`${progress * circ} ${circ}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} filter="url(#act-shadow)" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-leaf"><ActivityIcon name={icon} size={30} /></span>
        <span className="font-display text-4xl font-extrabold tabular-nums leading-none">{value}</span>
        <span className="mt-1 max-w-[62%] text-xs leading-tight text-spruce/70">{caption}</span>
      </div>
    </div>
  );
}

export function ActivityIcon({ name, size = 22 }: { name: string; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "run": return <svg {...p}><circle cx="14" cy="4.5" r="1.8" /><path d="m6 21 3.5-5.5 3 2.5V22M9.5 15.5 11 10l-3 1-2 3M11 10l3.5 1 2 3.5 3 .5M11 10l1-3" /></svg>;
    case "walk": return <svg {...p}><circle cx="13" cy="4.5" r="1.8" /><path d="m9 21 2-6 3 3v3M11 15l1-6-3 2v4M12 9l3 3 3 1" /></svg>;
    case "bike": return <svg {...p}><circle cx="6" cy="16" r="3.5" /><circle cx="18" cy="16" r="3.5" /><path d="M6 16 10 9h5l3 7M10 9 12 16h-1M14 6h2" /></svg>;
    default: return <svg {...p}><path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10" /></svg>;
  }
}
