"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { ArrowIcon, EASE } from "./fx";

const BOXES = [
  { href: "#nutrition", kicker: "Nutrition", title: "Mange mieux", text: "Tes calories et tes macros, calculées pour toi.",
    icon: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" },
  { href: "#exercice", kicker: "Exercice", title: "Bouge à ton rythme", text: "Séances, programmes et marche qui compte.",
    icon: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" },
  { href: "#objectifs", kicker: "Objectifs", title: "Suis tes progrès", text: "Poids, série et bilan de la semaine.",
    icon: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" },
];

/**
 * The four boxes that sit astride the bottom of the hero: Nutrition, Exercice, Objectifs, then the free start.
 * Phone: cards to swipe. They rise one after the other; on hover the tile lifts and its icon tips.
 */
export function PillarBar() {
  const item = (i: number) => ({
    initial: { opacity: 0, y: 34 },
    animate: { opacity: 1, y: 0 },
    transition: { type: "spring" as const, stiffness: 150, damping: 18, delay: 0.75 + i * 0.1 },
  });
  return (
    <div className="relative z-10 mx-auto w-full max-w-[1240px] lg:px-8 xl:-mt-[5.5rem]">
      <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-3 [scrollbar-width:none] sm:px-8 lg:grid lg:grid-cols-[1fr_1fr_1fr_250px] lg:gap-0 lg:overflow-visible lg:rounded-[28px] lg:border lg:border-line lg:bg-surface lg:p-4 lg:shadow-[0_30px_60px_-36px_rgba(18,55,42,.5)] [&::-webkit-scrollbar]:hidden">
        {BOXES.map((b, i) => (
          <motion.li key={b.kicker} {...item(i)} className={`w-[240px] shrink-0 snap-start lg:w-auto ${i < 2 ? "lg:border-r lg:border-line" : ""}`}>
            <a href={b.href} className="group flex h-full flex-col gap-2 rounded-[20px] border border-line bg-surface p-4 transition-colors lg:grid lg:grid-cols-[56px_1fr] lg:items-center lg:gap-3.5 lg:rounded-2xl lg:border-0 lg:px-4 lg:py-2 lg:hover:bg-sprout-2/60">
              <span className="flex items-center gap-3 lg:contents">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-sprout-2 text-spruce transition-transform duration-300 ease-out group-hover:-translate-y-1 group-hover:-rotate-6 group-hover:bg-sprout lg:h-14 lg:w-14 lg:rounded-2xl">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={b.icon} /></svg>
                </span>
                <span className="text-xs font-bold uppercase tracking-[0.1em] text-leaf-dark lg:hidden">{b.kicker}</span>
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="hidden text-xs font-bold uppercase tracking-[0.1em] text-leaf-dark lg:block">{b.kicker}</span>
                <span className="font-display text-lg font-bold leading-tight">{b.title}</span>
                <span className="text-sm leading-snug text-[#44604f]">{b.text}</span>
              </span>
            </a>
          </motion.li>
        ))}
        <motion.li {...item(3)} className="w-[240px] shrink-0 snap-start lg:w-auto">
          <Link href="/inscription" className="home-sheen group flex h-full flex-col justify-center gap-1.5 rounded-[20px] bg-spruce px-[18px] py-4 text-white transition-colors hover:bg-spruce-2 lg:rounded-[18px] lg:py-3">
            <span className="self-start rounded-full bg-sprout px-2.5 py-0.5 text-xs font-bold text-spruce">Gratuit</span>
            <span className="mt-1 font-display text-lg font-bold leading-tight">Commence gratuitement</span>
            <span className="flex items-center gap-1.5 text-sm text-sprout">
              Sans carte de crédit
              <span className="home-nudge"><ArrowIcon size={16} /></span>
            </span>
          </Link>
        </motion.li>
      </ul>
    </div>
  );
}

const TRUST = [
  { title: "Méthode I AM NUTRITION", text: "Tes besoins calculés selon ton profil", icon: "M4 3h16v18H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2" },
  { title: "Valeurs de Santé Canada", text: "Plus de 1 100 aliments", icon: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6ZM9 12l2 2 4-4" },
  { title: "Conçu au Québec", text: "En français, pour les gens d'ici", icon: "M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11ZM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" },
  { title: "Annule quand tu veux", text: "Le forfait gratuit reste gratuit", icon: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5" },
];

/** Four reasons to trust the app; each icon pops in turn. */
export function TrustRow() {
  return (
    <div className="mx-auto w-full max-w-[1240px] px-5 pt-7 sm:px-8 lg:pt-10">
      <ul className="grid grid-cols-1 gap-x-6 gap-y-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
        {TRUST.map((t, i) => (
          <motion.li key={t.title} className="flex items-center gap-3.5" initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.6 }} transition={{ duration: 0.6, delay: i * 0.08, ease: EASE }}>
            <motion.span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sprout-2 text-spruce" initial={{ scale: 0.4 }} whileInView={{ scale: 1 }}
              viewport={{ once: true, amount: 0.6 }} transition={{ type: "spring", stiffness: 260, damping: 13, delay: 0.1 + i * 0.08 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>
            </motion.span>
            <span className="leading-snug">
              <span className="block text-[0.95rem] font-semibold">{t.title}</span>
              <span className="block text-[0.85rem] text-[#44604f]">{t.text}</span>
            </span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
