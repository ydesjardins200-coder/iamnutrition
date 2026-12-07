"use client";

import { motion, useMotionTemplate, useSpring } from "motion/react";
import Image from "next/image";
import { useEffect, useState } from "react";
import photo from "@/assets/home/accueil-journee.webp";
import { usePrefersReducedMotion } from "../hero/shared";
import { EASE, Heading, useOnScreen } from "./fx";

/** The four moments, with where their object sits in the photo (share of its width). */
const MOMENTS = [
  { time: "7 h", label: "Déjeuner", at: 0.2, text: "Tu notes ton repas en quelques secondes : recherche, code-barres ou copie du repas d'hier." },
  { time: "15 h", label: "Collation", at: 0.405, text: "Un coup d'œil et tu vois ce qu'il te reste : calories, protéines, eau. Rien à calculer." },
  { time: "17 h", label: "Séance", at: 0.61, text: "Ta séance du jour t'attend. Sinon, « J'ai marché 30 min » et c'est compté dans ta journée." },
  { time: "18 h", label: "Souper", at: 0.86, text: "Une recette qui entre dans ce qu'il te reste, et ton supplément au bon moment." },
];
const STAY = 3200;
/** Width of the photo band on phones: wider than the screen, it slides to the object of the moment. */
const BAND = 820;

/**
 * "Une journée où tout se tient": the day plays by itself, moment after moment. The active card lights up with its
 * own countdown, the line above fills up to it and a light falls on its object in the photo underneath
 * (breakfast bowl, snack, shoes, supper). Hover a card (or tap a time on a phone) to stop on it.
 * Phone: one card at a time under four time tabs, and the photo slides to the object.
 */
export function DaySection() {
  const reduced = usePrefersReducedMotion();
  const [root, onScreen] = useOnScreen<HTMLElement>(0.3);
  const [active, setActive] = useState(0);
  const [held, setHeld] = useState(false);
  const playing = onScreen && !held && !reduced;

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setActive((a) => (a + 1) % MOMENTS.length), STAY);
    return () => clearTimeout(t);
  }, [playing, active]);

  const hold = (i: number) => { setActive(i); setHeld(true); };

  const at = useSpring(MOMENTS[0].at * 100, { stiffness: 70, damping: 18 });
  useEffect(() => { at.set(MOMENTS[active].at * 100); }, [active, at]);
  const light = useMotionTemplate`radial-gradient(ellipse 17% 78% at ${at}% 58%, rgba(10,32,24,0) 0%, rgba(10,32,24,0) 55%, rgba(10,32,24,.62) 100%)`;

  return (
    <section ref={root} id="journee" aria-labelledby="journee-titre" className="relative scroll-mt-20 overflow-hidden bg-spruce pt-20 text-white lg:pt-24">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-10 px-5 sm:px-8 lg:gap-12">
        <Heading id="journee-titre" light kicker="Comment ça marche" title="Une journée où tout se tient" lead="Tu ouvres l'app, elle sait déjà où tu en es." />

        {/* Phone: the four times as tabs */}
        <div className="flex gap-2 lg:hidden" role="group" aria-label="Moments de la journée">
          {MOMENTS.map((m, i) => (
            <button key={m.time} type="button" onClick={() => hold(i)} aria-pressed={active === i}
              className={`min-h-11 flex-1 rounded-full border text-[0.95rem] font-semibold transition-colors ${active === i ? "border-sprout bg-sprout text-spruce" : "border-white/25 text-white"}`}>
              {m.time}
            </button>
          ))}
        </div>

        {/* Line of the day (wide screens): fills up to the active moment */}
        <div aria-hidden className="relative -mb-4 hidden h-3 lg:block">
          <div className="absolute inset-x-[12.5%] top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-white/15">
            <motion.div className="h-full origin-left rounded-full bg-sprout" initial={false} animate={{ scaleX: active / (MOMENTS.length - 1) }} transition={{ duration: 0.8, ease: EASE }} />
          </div>
          {MOMENTS.map((m, i) => (
            <motion.span key={m.time} className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: `${12.5 + i * 25}%` }}
              initial={false} animate={{ backgroundColor: i <= active ? "#d6ebc4" : "#12372a", borderColor: i <= active ? "#d6ebc4" : "rgba(255,255,255,.35)", scale: i === active ? 1.5 : 1 }}
              transition={{ duration: 0.4 }} />
          ))}
        </div>

        <ol className="grid gap-5 lg:grid-cols-4" onPointerLeave={() => setHeld(false)}>
          {MOMENTS.map((m, i) => {
            const on = active === i;
            return (
              <motion.li key={m.time} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.7, delay: i * 0.09, ease: EASE }} className={on ? "" : "hidden lg:block"}
                onPointerEnter={(e) => { if (e.pointerType === "mouse") hold(i); }} aria-current={on ? "step" : undefined}>
                <div className={`relative flex h-full flex-col gap-1.5 overflow-hidden rounded-[22px] p-6 transition-[background-color,transform,box-shadow] duration-500 ${on ? "bg-[#245a45] shadow-[0_26px_50px_-30px_rgba(0,0,0,.8)] lg:-translate-y-2" : "bg-spruce-2"}`}>
                  <span className={`font-display text-[1.9rem] font-bold leading-tight transition-colors duration-500 ${on ? "text-white" : "text-white/75"}`}>{m.time}</span>
                  <span className="text-[0.8rem] font-bold uppercase tracking-[0.1em] text-sprout">{m.label}</span>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-sprout-2">{m.text}</p>
                  {/* Countdown of the active moment */}
                  <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
                    {on && playing && <motion.span key={`${active}-run`} className="block h-full origin-left bg-sprout" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: STAY / 1000, ease: "linear" }} />}
                    {on && !playing && <span className="block h-full bg-sprout" />}
                  </span>
                </div>
              </motion.li>
            );
          })}
        </ol>
      </div>

      {/* The photo of the day, seen from above. Phone: a wide strip that slides; wide screens: the whole strip. */}
      <div className="relative mx-auto mt-8 h-[230px] max-w-[1500px] overflow-hidden lg:mt-2 lg:h-auto lg:[mask-image:linear-gradient(90deg,transparent,#000_7%,#000_93%,transparent)]">
        <div className="day-pan relative h-full lg:!w-full lg:!transform-none" style={{ width: BAND, "--x": `${MOMENTS[active].at * BAND}px` } as React.CSSProperties}>
          <div className="relative h-full lg:aspect-[1672/430] lg:h-auto">
            <Image src={photo} alt="Vus de haut sur un fond vert foncé : un bol de déjeuner, une collation de noix et de pomme, des souliers de course et une assiette de souper"
              fill sizes="(min-width: 1024px) min(100vw, 1500px), 820px" quality={80} className="object-cover object-bottom" />
            {/* Everything dims except the object of the moment: the light travels from one to the next. */}
            <motion.span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: light }} />
          </div>
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-[linear-gradient(180deg,var(--spruce),rgba(18,55,42,0))]" />
      </div>
    </section>
  );
}
