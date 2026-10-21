"use client";

import { animate, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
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

export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    setMatch(mq.matches);
    const on = () => setMatch(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

/* ---------- Slide activation: replays the entry and the chart drawing on every display ---------- */

const SlideCtx = createContext<{ active: boolean; activation: number }>({ active: true, activation: 1 });

export function SlideActivation({ active, children }: { active: boolean; children: React.ReactNode }) {
  const [activation, setActivation] = useState(0);
  useEffect(() => { if (active) setActivation((n) => n + 1); }, [active]);
  return <SlideCtx.Provider value={{ active, activation }}>{children}</SlideCtx.Provider>;
}

export const useSlideActivation = () => useContext(SlideCtx);

/** false then true shortly after each activation of the slide: drives the chart drawing. */
export function useDrawn(delay = 280) {
  const { active, activation } = useSlideActivation();
  const reduced = usePrefersReducedMotion();
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (reduced) { setDrawn(true); return; }
    setDrawn(false);
    if (!active) return;
    const t = setTimeout(() => setDrawn(true), delay);
    return () => clearTimeout(t);
  }, [active, activation, reduced, delay]);
  return drawn;
}

/* ---------- Floating Glass 3D panel ---------- */

const EASE = [0.2, 0.8, 0.2, 1] as const;

/**
 * Glass panel tilted in 3D (desktop ≥1024 only): rotateY(-5°) rotateX(3°), ±2° extra on hover,
 * stabilized while typing. Entry 800 ms on each slide display. Flat on mobile and under reduced motion
 * (the static tilt is kept on desktop, without animation).
 * Depth levels: panel (0) → <Lift level={1}> charts → <Lift level={2}> stat tiles.
 */
export function GlassCard({ children, title, className = "" }: { children: React.ReactNode; title: string; className?: string }) {
  const desktop = useMediaQuery("(min-width: 1280px)");
  const finePointer = useMediaQuery("(hover: hover) and (pointer: fine)");
  const reduced = usePrefersReducedMotion();
  const { active, activation } = useSlideActivation();
  const [editing, setEditing] = useState(false);
  const entry = useRef<HTMLDivElement>(null);

  // Hover: pointer position normalized to -1..1, smoothed by a spring.
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 140, damping: 20 }), sy = useSpring(my, { stiffness: 140, damping: 20 });
  const rotateY = useTransform(sx, (v) => (desktop ? -4 + v * 2 : 0));
  const rotateX = useTransform(sy, (v) => (desktop ? 2 - v * 2 : 0));

  // Layout effect: the starting keyframe is applied before paint (no flash).
  useLayoutEffect(() => {
    const el = entry.current;
    if (!el || !active || reduced) return;
    const ctrl = animate(el,
      { opacity: [0, 1], y: [28, 0], rotateX: desktop ? [8, 0] : [0, 0], rotateY: desktop ? [-10, 0] : [0, 0] },
      { duration: 0.85, ease: EASE });
    return () => ctrl.stop();
  }, [active, activation, reduced, desktop]);

  const settle = () => { mx.set(0); my.set(0); };
  const onMove = (e: React.PointerEvent) => {
    if (!desktop || !finePointer || reduced || editing) return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - r.left) / r.width) * 2 - 1);
    my.set(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const isField = (t: EventTarget) => ["INPUT", "SELECT", "TEXTAREA"].includes((t as HTMLElement).tagName);

  return (
    <div className="relative xl:[perspective:1400px]">
      {/* Contact shadow under the floating card (does not tilt) */}
      <span aria-hidden className="pointer-events-none absolute inset-x-[10%] -bottom-10 hidden h-16 rounded-[50%] bg-[radial-gradient(closest-side,rgba(4,18,12,.55),transparent)] blur-md xl:block" />
      <div ref={entry} className="xl:[transform-style:preserve-3d]">
        <motion.div
          style={{ rotateX, rotateY }}
          onPointerMove={onMove}
          onPointerLeave={settle}
          onFocusCapture={(e) => { if (isField(e.target)) { setEditing(true); settle(); } }}
          onBlurCapture={(e) => { if (isField(e.target)) setEditing(false); }}
          className={`glass-3d relative rounded-[28px] p-5 text-spruce sm:p-7 ${className}`}
        >
          {/* Layer 0: glass (blur + translucent green-tinted gradient), top reflection, deep shadow */}
          <span aria-hidden className="glass-3d-surface absolute inset-0 rounded-[28px]" />
          <span aria-hidden className="glass-3d-edge pointer-events-none absolute inset-0 rounded-[28px]" />
          <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[28px] bg-[linear-gradient(125deg,rgba(255,255,255,.45)_0%,rgba(255,255,255,0)_34%)]" />
          <div className="relative xl:[transform:translateZ(12px)]">
            <h2 className="font-display text-xl font-bold sm:text-[1.35rem]">{title}</h2>
            <div className="mt-5">{children}</div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

/** Raised layer of the 3D panel: 1 = charts, 2 = floating stat tiles. */
export function Lift({ level = 1, className = "", children }: { level?: 1 | 2; className?: string; children: React.ReactNode }) {
  return <div className={`${level === 1 ? "lift-1" : "lift-2"} ${className}`}>{children}</div>;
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
