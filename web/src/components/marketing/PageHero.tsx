"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { ArrowIcon, EASE } from "../home/fx";

type Cta = { href: string; label: string };

/** In-page anchors stay plain links; the rest goes through the router. */
const A = ({ c, className, children }: { c: Cta; className: string; children: React.ReactNode }) =>
  c.href.startsWith("#") ? <a href={c.href} className={className}>{children}</a> : <Link href={c.href} className={className}>{children}</Link>;

/**
 * Hero of the inner pages (Fonctionnalités, Tarifs, Professionnels, À propos), in the manner of the home page:
 * small green kicker, big title whose lines rise one after the other, an accent line underlined by a stroke that
 * draws itself, lead, two rounded buttons, ticks. `visual` sits at the right (under the text on phones).
 */
export function PageHero({ kicker, lines, accent, lead, primary, secondary, ticks, visual, children, wideVisual = false, compact = false }: {
  kicker: string; lines: string[]; accent?: string; lead: string; primary?: Cta; secondary?: Cta; ticks?: string[];
  visual?: React.ReactNode; children?: React.ReactNode; wideVisual?: boolean; compact?: boolean;
}) {
  const enter = (i: number) => ({
    initial: { opacity: 0, y: 22 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, delay: 0.1 + i * 0.09, ease: EASE },
  });
  const n = lines.length;

  return (
    <section className={`mx-auto grid w-full max-w-[1240px] items-center gap-10 px-5 pt-8 sm:px-8 lg:gap-12 ${compact ? "pb-8 lg:pb-10 lg:pt-8" : "pb-12 lg:pb-20 lg:pt-14"} ${visual ? (wideVisual ? "lg:grid-cols-[0.9fr_1.1fr]" : "lg:grid-cols-2") : ""}`}>
      <div className="flex flex-col gap-5">
        <motion.p {...enter(0)} className="text-[0.78rem] font-bold uppercase tracking-[0.14em] text-leaf-dark">{kicker}</motion.p>
        <h1 className={`font-display text-[2.3rem] font-bold leading-[1.04] sm:text-[3.1rem] xl:text-[3.75rem] ${visual ? "" : "max-w-[18ch]"}`}>
          {lines.map((l, i) => (
            <span key={l} className="block overflow-hidden pb-[0.1em]">
              <motion.span className="block" initial={{ y: "105%" }} animate={{ y: 0 }} transition={{ duration: 0.75, delay: 0.15 + i * 0.12, ease: EASE }}>{l}</motion.span>
            </span>
          ))}
          {accent && (
            <span className="relative block w-fit text-leaf-dark">
              <span className="block overflow-hidden pb-[0.12em]">
                <motion.span className="block" initial={{ y: "105%" }} animate={{ y: 0 }} transition={{ duration: 0.75, delay: 0.15 + n * 0.12, ease: EASE }}>{accent}</motion.span>
              </span>
              <svg aria-hidden viewBox="0 0 300 14" preserveAspectRatio="none" className="absolute -bottom-0.5 left-0 h-[0.16em] w-full text-leaf" fill="none">
                <motion.path d="M3 9c48-6 96-7 146-5 50 1 100 3 148 1" stroke="currentColor" strokeWidth="5" strokeLinecap="round"
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: 0.6 + n * 0.12, ease: EASE }} />
              </svg>
            </span>
          )}
        </h1>
        <motion.p {...enter(4)} className="max-w-[32em] text-[1.06rem] leading-relaxed text-[#33503f] sm:text-lg">{lead}</motion.p>
        {primary && (
        <motion.div {...enter(5)} className="mt-1 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <A c={primary} className="home-sheen group inline-flex min-h-[54px] items-center justify-center gap-2.5 rounded-full bg-leaf-dark px-7 text-base font-semibold text-white shadow-[0_16px_34px_-14px_rgba(47,114,50,.9)] transition hover:bg-spruce">
              {primary.label}<span className="transition-transform duration-300 group-hover:translate-x-1"><ArrowIcon /></span>
            </A>
            {secondary && (
              <A c={secondary} className="inline-flex min-h-[54px] items-center justify-center rounded-full border border-[#c9d6c2] bg-white px-7 text-base font-semibold text-spruce transition hover:border-leaf hover:text-leaf-dark">{secondary.label}</A>
            )}
          </motion.div>
        )}
        {ticks && (
          <motion.ul {...enter(6)} className="flex flex-wrap gap-x-5 gap-y-2 text-[0.92rem] font-medium text-[#33503f]">
            {ticks.map((t) => (
              <li key={t} className="flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-leaf-dark"><path d="M5 12l5 5L20 7" /></svg>
                {t}
              </li>
            ))}
          </motion.ul>
        )}
        {children}
      </div>
      {visual && (
        <motion.div initial={{ opacity: 0, y: 34 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.35, ease: EASE }}>{visual}</motion.div>
      )}
    </section>
  );
}
