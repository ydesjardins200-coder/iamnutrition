"use client";

import { motion, useMotionValue, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import photo from "@/assets/home/accueil-hero.webp";
import { usePrefersReducedMotion } from "../hero/shared";
import { ArrowIcon, EASE } from "./fx";

const WORDS = ["Mange.", "Bouge.", "Complète."];
const TICKS = ["Méthode I AM NUTRITION", "Données de Santé Canada", "Téléphone et ordi"];

/**
 * Home hero: the photo fills the screen from the right, the text sits on the pale wall at its left.
 * Under 1280 px the photo is a rounded card under the floating menu.
 * Motion: words come in one by one, the underline draws itself, the photo breathes (slow zoom) and
 * follows the scroll, three small notes float over the plate, the shoulder and the jar and lean with the pointer.
 */
export function HomeHero() {
  const root = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: root, offset: ["start start", "end start"] });
  const photoY = useTransform(scrollYProgress, [0, 1], ["0%", reduced ? "0%" : "9%"]);
  const mx = useSpring(useMotionValue(0), { stiffness: 60, damping: 16 });
  const my = useSpring(useMotionValue(0), { stiffness: 60, damping: 16 });

  const onMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reduced || e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(((e.clientX - r.left) / r.width - 0.5) * 2);
    my.set(((e.clientY - r.top) / r.height - 0.5) * 2);
  };

  const enter = (i: number) => ({
    initial: { opacity: 0, y: 24 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, delay: 0.1 + i * 0.09, ease: EASE },
  });

  return (
    <section ref={root} onPointerMove={onMove} className="relative isolate overflow-hidden bg-paper pt-[5.25rem] lg:pt-24 xl:pt-0">
      {/* Photo: a rounded card on phones and tablets, the whole right side from 1280 px. Its left edge melts into the page. */}
      <motion.div style={{ y: photoY }}
        className="relative mx-3.5 h-[250px] overflow-hidden rounded-3xl sm:mx-8 sm:h-[360px] lg:h-[420px] xl:absolute xl:inset-y-0 xl:left-[12%] xl:mx-0 xl:h-auto xl:w-full xl:rounded-none min-[1560px]:left-auto min-[1560px]:right-[-180px] min-[1560px]:w-[1500px]">
        <div className="hero-breathe absolute inset-0">
          <Image src={photo} alt="Un homme en vêtements d'entraînement mange un bol de poulet, de riz et de brocoli au comptoir, à côté d'une gourde et d'un pot de supplément"
            fill priority placeholder="blur" sizes="(min-width: 1280px) 100vw, 94vw" quality={82} className="object-cover object-[100%_30%] xl:object-[50%_24%]" />
        </div>
        <div aria-hidden className="absolute inset-0 hidden bg-[linear-gradient(90deg,var(--paper)_0%,var(--paper)_22%,rgba(244,247,241,0)_36%)] xl:block" />
        <Notes mx={mx} my={my} />
      </motion.div>

      <div className="relative mx-auto flex w-full max-w-[1240px] items-center px-5 pb-10 pt-7 sm:px-8 xl:min-h-[clamp(660px,54vw,820px)] xl:pb-40 xl:pt-32">
        <div className="flex w-full flex-col gap-5 xl:w-[min(540px,46%)] xl:gap-[22px]">
          <motion.p {...enter(0)} className="text-[0.78rem] font-bold uppercase tracking-[0.14em] text-leaf-dark">Mieux-être, version complète</motion.p>
          <h1 className="font-display text-[2.45rem] font-bold leading-[1.03] sm:text-[3.25rem] lg:text-[3.75rem] xl:text-[4.3rem]">
            {WORDS.map((w, i) => (
              <span key={w} className="inline-block overflow-hidden pb-[0.08em] align-bottom">
                <motion.span className="inline-block" initial={{ y: "105%" }} animate={{ y: 0 }} transition={{ duration: 0.75, delay: 0.15 + i * 0.13, ease: EASE }}>{w}&nbsp;</motion.span>
              </span>
            ))}
            <span className="relative block w-fit text-leaf-dark">
              <span className="inline-block overflow-hidden pb-[0.12em] align-bottom">
                <motion.span className="inline-block" initial={{ y: "105%" }} animate={{ y: 0 }} transition={{ duration: 0.75, delay: 0.56, ease: EASE }}>Un seul plan.</motion.span>
              </span>
              <svg aria-hidden viewBox="0 0 300 14" preserveAspectRatio="none" className="absolute -bottom-1 left-0 h-[0.16em] w-full text-leaf" fill="none">
                <motion.path d="M3 9c48-6 96-7 146-5 50 1 100 3 148 1" stroke="currentColor" strokeWidth="5" strokeLinecap="round"
                  initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: 1.05, ease: EASE }} />
              </svg>
            </span>
          </h1>
          <motion.p {...enter(5)} className="max-w-[30em] text-[1.06rem] leading-relaxed text-[#33503f] sm:text-lg">
            Le seul plan d&apos;ici où ton assiette, ton entraînement et tes suppléments se parlent. Pas trois applis : une.
          </motion.p>
          <motion.div {...enter(6)} className="mt-1 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link href="/inscription" className="home-sheen group inline-flex min-h-[54px] items-center justify-center gap-2.5 rounded-full bg-leaf-dark px-7 text-base font-semibold text-white shadow-[0_16px_34px_-14px_rgba(47,114,50,.9)] transition hover:bg-spruce">
              Créer mon plan gratuit
              <span className="transition-transform duration-300 group-hover:translate-x-1"><ArrowIcon /></span>
            </Link>
            <a href="#journee" className="inline-flex min-h-[54px] items-center justify-center rounded-full border border-[#c9d6c2] bg-white px-7 text-base font-semibold text-spruce transition hover:border-leaf hover:text-leaf-dark">
              Voir comment ça marche
            </a>
          </motion.div>
          <motion.ul {...enter(7)} className="flex flex-wrap gap-x-5 gap-y-2 text-[0.92rem] font-medium text-[#33503f]">
            {TICKS.map((t) => (
              <li key={t} className="flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="text-leaf-dark"><path d="M5 12l5 5L20 7" /></svg>
                {t}
              </li>
            ))}
          </motion.ul>
        </div>
      </div>
    </section>
  );
}

/** Three notes pinned on the photo: one per part of the plan (wide screens only, decorative). */
function Notes({ mx, my }: { mx: MotionValue<number>; my: MotionValue<number> }) {
  const NOTES = [
    { cls: "left-[37%] top-[40%]", depth: 16, delay: 1.1, bob: "7s", label: "Complète", text: "Supplément du jour", icon: "M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7ZM7 10l7 7" },
    { cls: "left-[50%] top-[14%]", depth: 26, delay: 1.3, bob: "8.5s", label: "Bouge", text: "Séance faite · 35 min", icon: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" },
    { cls: "left-[53%] top-[58%]", depth: 20, delay: 1.5, bob: "6.5s", label: "Mange", text: "Protéines : 98 sur 132 g", icon: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" },
  ];
  return (
    <div aria-hidden className="absolute inset-0 hidden xl:block">
      {NOTES.map((n) => <Note key={n.label} n={n} mx={mx} my={my} />)}
    </div>
  );
}

function Note({ n, mx, my }: { n: { cls: string; depth: number; delay: number; bob: string; label: string; text: string; icon: string }; mx: MotionValue<number>; my: MotionValue<number> }) {
  const x = useTransform(mx, (v) => v * n.depth);
  const y = useTransform(my, (v) => v * n.depth * 0.7);
  return (
    <motion.div className={`absolute ${n.cls}`} style={{ x, y }}
      initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 16, delay: n.delay }}>
      <div className="hero-bob flex items-center gap-3 rounded-2xl border border-white/70 bg-white/85 py-2.5 pl-2.5 pr-4 shadow-[0_18px_40px_-18px_rgba(18,55,42,.55)] backdrop-blur-md" style={{ animationDuration: n.bob }}>
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-sprout-2 text-spruce">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={n.icon} /></svg>
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-[0.68rem] font-bold uppercase tracking-[0.12em] text-leaf-dark">{n.label}</span>
          <span className="whitespace-nowrap text-[0.88rem] font-semibold text-spruce">{n.text}</span>
        </span>
      </div>
    </motion.div>
  );
}
