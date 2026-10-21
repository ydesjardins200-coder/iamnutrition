"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ActivityLevel, Sex } from "@/lib/api";

/** Profile shared by the 3 hero cards: weight entered on slide 1 is reused by slides 2 and 3. */
export interface HeroProfile {
  sex: Sex;
  age: number;
  lb: number;
  heightIn: number;
  level: ActivityLevel;
}

export const DEFAULT_PROFILE: HeroProfile = { sex: "F", age: 34, lb: 140, heightIn: 66, level: "Active" };

const Ctx = createContext<{ profile: HeroProfile; setProfile: (p: Partial<HeroProfile>) => void; touch: () => void } | null>(null);

export function HeroProfileProvider({ children, onInteract }: { children: React.ReactNode; onInteract: () => void }) {
  const [profile, set] = useState(DEFAULT_PROFILE);
  return (
    <Ctx.Provider value={{ profile, setProfile: (p) => { set((x) => ({ ...x, ...p })); onInteract(); }, touch: onInteract }}>
      {children}
    </Ctx.Provider>
  );
}

export function useHeroProfile() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useHeroProfile hors HeroProfileProvider");
  return v;
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Animates a number toward its target (ease-out, ~320 ms). Immediate under reduced motion. */
export function useTween(target: number, ms = 320) {
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (reduced) { setValue(target); from.current = target; return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const v = a + (target - a) * (1 - Math.pow(1 - k, 3));
      setValue(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, reduced]);
  return value;
}

/** Calls fn(signal) after `delay` ms of stability; cancels the previous call. */
export function useDebouncedEffect(fn: (signal: AbortSignal) => void, deps: unknown[], delay = 300) {
  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(() => fn(ctrl.signal), delay);
    return () => { clearTimeout(t); ctrl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export const nf0 = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 });
export const nf1 = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 1 });
export const feetInches = (inches: number) => `${Math.floor(inches / 12)}′ ${inches % 12}″`;

/** Floating Glass card. `solid` = more opaque (light background, mobile). */
export function GlassCard({ children, title, className = "" }: { children: React.ReactNode; title: string; className?: string }) {
  return (
    <div
      className={`hero-card rounded-[28px] border border-white/60 bg-white/80 p-5 text-spruce shadow-[0_30px_80px_-30px_rgba(10,30,22,0.55),0_12px_40px_-24px_rgba(62,142,65,0.45)] backdrop-blur-xl transition-transform duration-300 sm:p-7 lg:bg-white/85 lg:hover:-translate-y-[3px] ${className}`}
    >
      <h2 className="font-display text-xl font-bold sm:text-[1.35rem]">{title}</h2>
      <div className="mt-5">{children}</div>
    </div>
  );
}

export function Slider({ label, value, min, max, step = 1, display, onChange }:
  { label: string; value: number; min: number; max: number; step?: number; display: string; onChange: (n: number) => void }) {
  return (
    <label className="flex flex-col">
      <span className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-semibold tabular-nums">{display}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))} className="hero-range h-9 w-full cursor-pointer" />
    </label>
  );
}

export function SelectField({ label, value, onChange, children }:
  { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}
        className="min-h-11 rounded-xl border border-line bg-white/90 px-3 text-[0.95rem] outline-none focus:border-leaf focus:ring-2 focus:ring-leaf/20">
        {children}
      </select>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }:
  { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="grid rounded-full bg-spruce/[0.06] p-1" style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={`min-h-10 rounded-full px-3 text-sm font-semibold transition-colors ${value === o.id ? "bg-spruce text-white shadow" : "text-spruce/70 hover:text-spruce"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
