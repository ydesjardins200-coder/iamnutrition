"use client";

/** Motion building blocks of the home page. Everything here stands still under "reduce motion". */
import { motion, useInView, useMotionTemplate, useMotionValue, useSpring } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../hero/shared";

export const EASE = [0.2, 0.8, 0.2, 1] as const;

/** Lifts and fades its children in when they reach the screen (once). `i` staggers siblings. */
export function Rise({ children, i = 0, y = 28, className = "", amount = 0.2 }: {
  children: React.ReactNode; i?: number; y?: number; className?: string; amount?: number;
}) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }} transition={{ duration: 0.75, delay: i * 0.09, ease: EASE }}>
      {children}
    </motion.div>
  );
}

/** Section heading: kicker, title and lead come in one after the other. */
export function Heading({ kicker, title, lead, light = false, center = false, id }: {
  kicker: string; title: string; lead?: string; light?: boolean; center?: boolean; id?: string;
}) {
  return (
    <div className={`flex max-w-2xl flex-col gap-3 ${center ? "mx-auto items-center text-center" : ""}`}>
      <Rise><p className={`text-[0.8rem] font-bold uppercase tracking-[0.14em] ${light ? "text-sprout" : "text-leaf-dark"}`}>{kicker}</p></Rise>
      <Rise i={1}><h2 id={id} className="font-display text-[2rem] font-bold leading-[1.08] sm:text-[2.75rem]">{title}</h2></Rise>
      {lead && <Rise i={2}><p className={`text-lg leading-relaxed ${light ? "text-sprout" : "text-[#33503f]"}`}>{lead}</p></Rise>}
    </div>
  );
}

/**
 * Plays steps 0..count-1 in a loop while `active`, each for its own duration (ms).
 * Under reduced motion it rests on `still` (the most telling step) and never moves.
 */
export function useSteps(durations: number[], active: boolean, still: number, startDelay = 0) {
  const reduced = usePrefersReducedMotion();
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (reduced || !active) return;
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    const next = () => { i = (i + 1) % durations.length; setStep(i); t = setTimeout(next, durations[i]); };
    setStep(0);
    t = setTimeout(next, durations[0] + startDelay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, active]);
  return reduced ? still : step;
}

/** True while the element is on screen (to pause the loops that nobody sees). */
export function useOnScreen<T extends Element>(amount = 0.35) {
  const ref = useRef<T>(null);
  const on = useInView(ref, { amount });
  return [ref, on] as const;
}

/**
 * Card that leans toward the pointer, with a light that follows it (mouse only).
 * Touch screens and reduced motion get a plain card.
 */
export function Tilt({ children, className = "", max = 7 }: { children: React.ReactNode; className?: string; max?: number }) {
  const reduced = usePrefersReducedMotion();
  const rx = useSpring(0, { stiffness: 170, damping: 16 });
  const ry = useSpring(0, { stiffness: 170, damping: 16 });
  const gx = useMotionValue(50);
  const gy = useMotionValue(0);
  const glow = useSpring(0, { stiffness: 120, damping: 20 });
  const light = useMotionTemplate`radial-gradient(420px circle at ${gx}% ${gy}%, rgba(255,255,255,.55), rgba(255,255,255,0) 60%)`;

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reduced || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    ry.set((px - 0.5) * 2 * max);
    rx.set((0.5 - py) * 2 * max);
    gx.set(px * 100);
    gy.set(py * 100);
    glow.set(1);
  };
  const leave = () => { rx.set(0); ry.set(0); glow.set(0); };

  return (
    <motion.div onPointerMove={move} onPointerLeave={leave} className={`relative [transform-style:preserve-3d] ${className}`}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 1100 }}>
      {children}
      <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-[inherit] mix-blend-soft-light" style={{ background: light, opacity: glow }} />
    </motion.div>
  );
}

/** The check mark that draws itself. */
export function DrawnCheck({ on, size = 14, stroke = 3, delay = 0, className = "" }: { on: boolean; size?: number; stroke?: number; delay?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }} transition={{ duration: 0.4, delay: on ? delay : 0, ease: EASE }} />
    </svg>
  );
}

export const ArrowIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);

export const CheckIcon = ({ className = "text-leaf-dark" }: { className?: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`mt-[5px] shrink-0 ${className}`}><path d="M5 12l5 5L20 7" /></svg>
);
