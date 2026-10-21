"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import activite from "@/assets/hero/activite.jpg";
import alimentation from "@/assets/hero/alimentation.jpg";
import objectifs from "@/assets/hero/objectifs.jpg";
import { ActivityCard } from "./ActivityCard";
import { GoalCard } from "./GoalCard";
import { NutritionCalculator } from "./NutritionCalculator";
import { HeroProfileProvider, SlideActivation, usePrefersReducedMotion } from "./shared";

type Trust = { icon: "leaf" | "fork" | "phone" | "run" | "target" | "chart"; text: string };

interface Slide {
  id: string;
  name: string;
  line1: string;
  line2: string;
  text: string;
  cta: { href: string; label: string };
  photo?: StaticImageData;
  photoAlt?: string;
  objectPosition?: string;
  /** Framing below 1024 px (defaults to objectPosition). */
  objectPositionMobile?: string;
  trust: Trust[];
  Card: () => React.ReactElement;
}

const PHONE: Trust = { icon: "phone", text: "Accessible sur ton téléphone et ordinateur" };
const SCIENCE: Trust = { icon: "leaf", text: "Basé sur la science et les données de Santé Canada" };

const SLIDES: Slide[] = [
  {
    id: "alimentation", name: "Alimentation", line1: "Mange mieux.", line2: "Sans te priver.",
    text: "Un plan adapté à tes besoins, avec des aliments simples et équilibrés. Bien manger peut être facile et savoureux.",
    cta: { href: "/calculateur", label: "Calculer mes besoins gratuitement" },
    photo: alimentation, photoAlt: "Femme souriante qui mange un bol santé dans une cuisine lumineuse", objectPosition: "44% 35%",
    trust: [SCIENCE, { icon: "fork", text: "Des aliments d'ici, simples et savoureux" }, PHONE],
    Card: NutritionCalculator,
  },
  {
    id: "activite", name: "Activité", line1: "Bouge à ton rythme.", line2: "Progresse pour vrai.",
    text: "Combine une alimentation adaptée avec une activité physique que tu aimes. Des résultats durables, sans pression.",
    cta: { href: "/calculateur", label: "Calculer mes besoins gratuitement" },
    photo: activite, photoAlt: "Homme qui court sur un sentier de montagne au-dessus d'un lac, au coucher du soleil", objectPosition: "0% 30%", objectPositionMobile: "33% 30%",
    trust: [SCIENCE, { icon: "run", text: "Des activités pour tous les niveaux" }, PHONE],
    Card: ActivityCard,
  },
  {
    id: "objectifs", name: "Objectifs", line1: "Tes objectifs. Ton rythme.", line2: "Ton plan.",
    text: "Que tu veuilles perdre du poids, prendre de la masse ou simplement mieux manger, on t'aide à avancer avec un plan clair et réaliste.",
    cta: { href: "/inscription", label: "Créer mon plan gratuit" },
    photo: objectifs, photoAlt: "Randonneur assis sur un rocher qui contemple un lac et les montagnes au coucher du soleil", objectPosition: "52% 55%",
    trust: [{ icon: "target", text: "Des objectifs réalistes et personnalisés" }, { icon: "chart", text: "Un suivi simple et motivant" }, PHONE],
    Card: GoalCard,
  },
];

const AUTOPLAY_MS = 7000;

/**
 * Full-screen hero, 3 slides. Every card stays mounted (state preserved between slides).
 * Autoplay 7 s: paused on hover/focus, stopped for good after any interaction,
 * disabled under prefers-reduced-motion.
 */
export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const reduced = usePrefersReducedMotion();
  const root = useRef<HTMLElement>(null);

  const stop = useCallback(() => setStopped(true), []);
  const go = useCallback((i: number) => { setIndex((i + SLIDES.length) % SLIDES.length); }, []);
  const userGo = (i: number) => { stop(); go(i); };

  useEffect(() => {
    if (reduced || paused || stopped) return;
    const t = setTimeout(() => go(index + 1), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [index, paused, stopped, reduced, go]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (e.key === "ArrowRight") { e.preventDefault(); userGo(index + 1); }
    if (e.key === "ArrowLeft") { e.preventDefault(); userGo(index - 1); }
  };

  const slide = SLIDES[index];

  return (
    <HeroProfileProvider onInteract={stop}>
      <section
        ref={root}
        aria-roledescription="carrousel"
        aria-label="Présentation d'I AM NUTRITION"
        className="relative isolate overflow-hidden bg-paper lg:min-h-[100vh] lg:min-h-[100svh] lg:bg-spruce"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(e) => { if (!root.current?.contains(e.relatedTarget as Node)) setPaused(false); }}
        onKeyDown={onKeyDown}
      >
        {/* Backgrounds: photo (or provisional gradient) + contrast overlays per slide */}
        <div className="absolute inset-x-0 top-0 -z-10 h-[76svh] min-h-[520px] lg:h-full">
          {SLIDES.map((s, i) => (
            <div key={s.id} className={`absolute inset-0 transition-opacity duration-700 ${i === index ? "opacity-100" : "opacity-0"}`} aria-hidden={i !== index}>
              {s.photo ? (
                <Image src={s.photo} alt={i === index ? s.photoAlt ?? "" : ""} fill priority={i === 0} placeholder="blur" sizes="100vw"
                  className="object-cover [object-position:var(--op-m)] lg:[object-position:var(--op)]"
                  style={{ "--op": s.objectPosition ?? "50% 50%", "--op-m": s.objectPositionMobile ?? s.objectPosition ?? "50% 50%" } as React.CSSProperties} />
              ) : (
                <div className="absolute inset-0 bg-spruce" />
              )}
            </div>
          ))}
          {/* Legibility: dark gradient under the text (left on desktop, bottom on mobile) */}
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,30,22,0.55)_0%,rgba(10,30,22,0)_20%,rgba(10,30,22,0.25)_42%,rgba(10,30,22,0.78)_62%,rgba(10,30,22,0.92)_100%)] lg:bg-[linear-gradient(90deg,rgba(10,30,22,0.78)_0%,rgba(10,30,22,0.55)_32%,rgba(10,30,22,0.08)_58%,rgba(10,30,22,0)_70%)]" />
          <div className="absolute inset-x-0 bottom-0 hidden h-48 bg-[linear-gradient(0deg,rgba(10,30,22,0.6),rgba(10,30,22,0))] lg:block" />
        </div>

        <div className="relative mx-auto grid w-full max-w-[1440px] gap-8 px-5 pb-10 sm:px-8 lg:min-h-[100svh] lg:grid-cols-[minmax(0,1fr)_minmax(0,600px)] lg:items-center lg:gap-12 lg:px-16 lg:pb-0 lg:pt-24 xl:px-24">
          {/* Text column */}
          <div className="flex min-h-[calc(76svh-1rem)] flex-col justify-end pt-24 text-white lg:min-h-0 lg:justify-center lg:pb-28 lg:pt-0" aria-live={stopped ? "polite" : "off"}>
            <Counter index={index} onPick={userGo} />
            {SLIDES.map((s, i) => (
              <div key={s.id} hidden={i !== index} className="hero-in mt-6" role="group" aria-roledescription="diapositive" aria-label={`${i + 1} sur ${SLIDES.length} : ${s.name}`}>
                <h1 className="font-display text-[2.7rem] font-extrabold leading-[1.02] sm:text-6xl xl:text-[4.6rem]">
                  <span className="block">{s.line1}</span>
                  <span className="block text-[#9fdc76]">{s.line2}</span>
                </h1>
                <p className="mt-5 max-w-[34rem] text-[1.05rem] text-white/90 sm:text-lg">{s.text}</p>
                <Link href={s.cta.href} className="btn-primary mt-7 min-h-12 !px-6 text-base shadow-[0_12px_30px_-10px_rgba(62,142,65,0.8)]">
                  {s.cta.label}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </Link>
              </div>
            ))}
          </div>

          {/* Cards: all mounted, only one shown */}
          <div className="relative lg:pb-24">
            {SLIDES.map((s, i) => (
              <div key={s.id} hidden={i !== index}>
                <SlideActivation active={i === index}><s.Card /></SlideActivation>
              </div>
            ))}
          </div>

          {/* Trust: bottom-left on desktop, under the card on mobile */}
          <ul className="grid gap-3 text-sm text-spruce sm:grid-cols-3 lg:absolute lg:bottom-10 lg:left-16 lg:max-w-[46rem] lg:gap-8 lg:text-white xl:left-24">
            {slide.trust.map((t) => (
              <li key={t.text} className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-leaf/15 text-leaf lg:bg-white/15 lg:text-[#9fdc76] lg:backdrop-blur"><TrustIcon name={t.icon} /></span>
                <span className="leading-snug lg:text-white/90">{t.text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Arrows (desktop) */}
        <button type="button" onClick={() => userGo(index - 1)} aria-label="Diapositive précédente"
          className="absolute left-4 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/12 text-white ring-1 ring-white/35 backdrop-blur transition hover:bg-white/25 lg:grid xl:left-6">
          <Chevron dir="left" />
        </button>
        <button type="button" onClick={() => userGo(index + 1)} aria-label="Diapositive suivante"
          className="absolute right-4 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/12 text-white ring-1 ring-white/35 backdrop-blur transition hover:bg-white/25 lg:grid xl:right-6">
          <Chevron dir="right" />
        </button>
      </section>
    </HeroProfileProvider>
  );
}

function Counter({ index, onPick }: { index: number; onPick: (i: number) => void }) {
  return (
    <div className="flex items-center gap-4">
      <button type="button" onClick={() => onPick(index - 1)} aria-label="Diapositive précédente"
        className="grid h-11 w-11 place-items-center rounded-full bg-white/12 ring-1 ring-white/35 backdrop-blur lg:hidden"><Chevron dir="left" /></button>
      <span className="font-display text-lg tabular-nums"><strong className="text-xl">{String(index + 1).padStart(2, "0")}</strong> <span className="text-white/70">/ {String(SLIDES.length).padStart(2, "0")}</span></span>
      <div className="flex items-center gap-1.5">
        {SLIDES.map((s, i) => (
          <button key={s.id} type="button" onClick={() => onPick(i)} aria-label={`Aller à la diapositive ${i + 1} : ${s.name}`} aria-current={i === index}
            className="grid h-11 place-items-center px-0.5">
            <span className={`block h-1 rounded-full transition-all duration-300 ${i === index ? "w-10 bg-white" : "w-6 bg-white/40"}`} />
          </button>
        ))}
      </div>
      <button type="button" onClick={() => onPick(index + 1)} aria-label="Diapositive suivante"
        className="grid h-11 w-11 place-items-center rounded-full bg-white/12 ring-1 ring-white/35 backdrop-blur lg:hidden"><Chevron dir="right" /></button>
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d={dir === "left" ? "M19 12H5M11 6l-6 6 6 6" : "M5 12h14M13 6l6 6-6 6"} /></svg>;
}

function TrustIcon({ name }: { name: Trust["icon"] }) {
  const p = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "leaf": return <svg {...p}><path d="M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14Z" /><path d="M5 19c3-4 6-7 10-9" /></svg>;
    case "fork": return <svg {...p}><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1.5-2.5 4-2.5 7H17V3Zm1 7v11" /></svg>;
    case "phone": return <svg {...p}><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>;
    case "run": return <svg {...p}><circle cx="14" cy="4.5" r="1.8" /><path d="m6 21 3.5-5.5 3 2.5V22M9.5 15.5 11 10l-3 1-2 3M11 10l3.5 1 2 3.5 3 .5" /></svg>;
    case "target": return <svg {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></svg>;
    default: return <svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
  }
}
