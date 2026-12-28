"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { chooseCalculatorGoal } from "@/lib/carry";
import { usePrefersReducedMotion } from "../hero/shared";
import { EASE, Heading, Rise, useOnScreen } from "./fx";

/** Example week for each goal (made-up figures, marked "Exemple" on the card). */
const GOALS = [
  { id: "Lose", label: "Perdre du poids", weight: "−0,6 kg", streak: "12 jours", onTarget: "5 j sur 7", bars: [78, 88, 54, 82, 92, 46, 80], hit: [1, 1, 0, 1, 1, 0, 1] },
  { id: "Maintain", label: "Maintenir", weight: "+0,1 kg", streak: "23 jours", onTarget: "6 j sur 7", bars: [84, 80, 86, 62, 88, 82, 85], hit: [1, 1, 1, 0, 1, 1, 1] },
  { id: "Gain", label: "Prendre de la masse", weight: "+0,3 kg", streak: "9 jours", onTarget: "4 j sur 7", bars: [90, 58, 94, 86, 52, 96, 60], hit: [1, 0, 1, 1, 0, 1, 0] },
] as const;
const DAYS = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * "Pars de ton objectif": pick a goal and the example week changes with it (figures flip, bars grow again).
 * It cycles by itself until the visitor picks one. Leads to the calculator, then to sign-up.
 */
export function GoalsSection() {
  const reduced = usePrefersReducedMotion();
  const [card, onScreen] = useOnScreen<HTMLDivElement>(0.35);
  const [pick, setPick] = useState(0);
  const [chosen, setChosen] = useState(false);
  const g = GOALS[pick];

  useEffect(() => {
    if (chosen || reduced || !onScreen) return;
    const t = setTimeout(() => setPick((p) => (p + 1) % GOALS.length), 3800);
    return () => clearTimeout(t);
  }, [chosen, reduced, onScreen, pick]);

  return (
    <section id="objectifs" aria-labelledby="objectifs-titre" className="scroll-mt-24 py-20 lg:py-28">
      <div className="mx-auto grid w-full max-w-[1240px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16">
        <div className="flex flex-col gap-6">
          <Heading id="objectifs-titre" kicker="Objectifs" title="Pars de ton objectif. On calcule le reste."
            lead="Dis-nous où tu veux aller. Tu repars avec tes besoins de la journée, puis l'app te montre chaque semaine si tu avances." />
          <Rise i={3}>
            <div className="flex flex-wrap gap-2.5" role="group" aria-label="Choisir un objectif pour voir un exemple de semaine">
              {GOALS.map((x, i) => (
                <button key={x.id} type="button" aria-pressed={pick === i} onClick={() => { setPick(i); setChosen(true); }}
                  className={`relative min-h-11 rounded-full border px-[18px] text-[0.95rem] font-semibold transition-colors ${pick === i ? "border-spruce text-white" : "border-[#c9d6c2] bg-surface text-spruce hover:border-leaf"}`}>
                  {pick === i && <motion.span layoutId="goal-pill" className="absolute inset-0 rounded-full bg-spruce" transition={{ type: "spring", stiffness: 320, damping: 28 }} />}
                  <span className="relative">{x.label}</span>
                </button>
              ))}
            </div>
          </Rise>
          <Rise i={4}>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <Link href="/calculateur" onNavigate={() => { if (chosen) chooseCalculatorGoal(g.id); }}
                className="home-sheen inline-flex min-h-[52px] items-center rounded-full bg-leaf-dark px-7 text-base font-semibold text-white transition hover:bg-spruce">Calculer mes besoins</Link>
              <span className="text-sm text-[#44604f]">Deux minutes, sans compte.</span>
            </div>
          </Rise>
        </div>

        <Rise y={40} amount={0.3}>
          <div ref={card} className="flex flex-col gap-5 rounded-[26px] border border-line bg-surface p-6 shadow-[0_30px_60px_-40px_rgba(18,55,42,.5)] sm:p-7" aria-hidden>
            <div className="flex items-baseline justify-between">
              <span className="font-display text-[1.35rem] font-bold">Bilan de la semaine</span>
              <span className="text-[0.8rem] font-semibold text-[#44604f]">Exemple</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              <Stat label="Poids" value={g.weight} k={g.id} />
              <Stat label="Série" value={g.streak} k={g.id} />
              <Stat label="Sur la cible" value={g.onTarget} k={g.id} />
            </div>
            <div className="grid h-[150px] grid-cols-7 items-end gap-2.5 px-1 sm:gap-3">
              {DAYS.map((d, i) => (
                <div key={i} className="flex h-full flex-col items-center justify-end gap-2">
                  <motion.div className="w-full rounded-[10px]" initial={false}
                    animate={{ height: onScreen || reduced ? `${g.bars[i]}%` : "0%", backgroundColor: g.hit[i] ? "#12372a" : "#b9d6a8" }}
                    transition={{ type: "spring", stiffness: 140, damping: 16, delay: i * 0.05 }} />
                  <span className="text-[0.8rem] text-[#44604f]">{d}</span>
                </div>
              ))}
            </div>
            <div className="home-shimmer flex items-center gap-2.5 rounded-[14px] bg-sprout-2 px-3.5 py-3 text-sm">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
              Vitamines et minéraux de la semaine, avec Premium
            </div>
          </div>
        </Rise>
      </div>
    </section>
  );
}

/** A figure of the example week: the old value leaves upward, the new one comes from below. */
function Stat({ label, value, k }: { label: string; value: string; k: string }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-paper px-3 py-3 sm:px-4 sm:py-3.5">
      <span className="block text-[0.78rem] text-[#44604f]">{label}</span>
      <span className="relative block h-8">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span key={k} className="absolute inset-0 font-display text-base font-bold leading-8 sm:text-2xl" style={{ textWrap: "nowrap" }}
            initial={{ y: 22, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -22, opacity: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
    </div>
  );
}
