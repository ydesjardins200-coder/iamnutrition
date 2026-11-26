"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { LayoutGroup, motion, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import activite from "@/assets/hero/activite.jpg";
import alimentation from "@/assets/hero/alimentation.jpg";
import objectifs from "@/assets/hero/objectifs.jpg";
import { ActivityCard } from "./ActivityCard";
import { GoalCard } from "./GoalCard";
import { NutritionCalculator } from "./NutritionCalculator";
import { HeroProfileProvider, SlideActivation, useMediaQuery, usePrefersReducedMotion } from "./shared";

type Trust = { short?: string; icon: "leaf" | "fork" | "phone" | "run" | "target" | "chart" | "macro" | "flame" | "dumbbell"; text: string };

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
  /** CSS treatment of the photo (no change to the file), e.g. brightening midtones. */
  photoFilter?: string;
  /** Opacity of the glass card (0–1): more transparent on light photos, more opaque on dark ones. */
  glass: number;
  /** Specific title width/size (separation from the subject). */
  titleClass?: string;
  textClass?: string;
  trust: Trust[];
  Card: () => React.ReactElement;
}


const SLIDES: Slide[] = [
  {
    id: "alimentation", name: "Nutrition", line1: "Mange mieux.", line2: "Sans te priver.",
    text: "Un plan adapté à tes besoins, avec des aliments simples et équilibrés. Bien manger peut être facile et savoureux.",
    cta: { href: "/calculateur", label: "Calculer mes besoins gratuitement" },
    photo: alimentation, photoAlt: "Femme souriante qui mange un bol santé dans une cuisine lumineuse", objectPosition: "44% 35%",
    trust: [{ icon: "leaf", text: "Basé sur les données de Santé Canada", short: "Données de Santé Canada" }, { icon: "fork", text: "Des aliments d'ici, simples et savoureux", short: "Aliments d'ici" }, { icon: "macro", text: "Calories, macros, eau et fibres", short: "Macros, eau et fibres" }],
    glass: 0.6,
    Card: NutritionCalculator,
  },
  {
    id: "activite", name: "Exercice", line1: "Bouge à ton rythme.", line2: "Progresse pour vrai.",
    text: "Combine une alimentation adaptée avec une activité physique que tu aimes. Des résultats durables, sans pression.",
    cta: { href: "/calculateur", label: "Calculer mes besoins gratuitement" },
    photo: activite, photoAlt: "Homme qui court sur un sentier de montagne au-dessus d'un lac, au coucher du soleil", objectPosition: "0% 30%", objectPositionMobile: "33% 30%",
    trust: [{ icon: "run", text: "Des activités pour tous les niveaux", short: "Tous les niveaux" }, { icon: "flame", text: "Ta dépense calculée selon ton poids", short: "Dépense selon ton poids" }, { icon: "dumbbell", text: "Course, vélo, marche, musculation", short: "Course, vélo, muscu" }],
    glass: 0.64,
    // Narrower title: keeps the runner's face and torso clear.
    titleClass: "xl:max-w-[10ch] xl:text-[3.9rem] 2xl:text-[4.3rem]", textClass: "xl:max-w-[25rem]",
    Card: ActivityCard,
  },
  {
    id: "objectifs", name: "Objectifs", line1: "Tes objectifs. Ton rythme.", line2: "Ton plan.",
    text: "Que tu veuilles perdre du poids, prendre de la masse ou simplement mieux manger, on t'aide à avancer avec un plan clair et réaliste.",
    cta: { href: "/inscription", label: "Créer mon plan gratuit" },
    photo: objectifs, photoAlt: "Randonneur assis sur un rocher qui contemple un lac et les montagnes au coucher du soleil", objectPosition: "52% 55%",
    trust: [{ icon: "target", text: "Des objectifs réalistes et personnalisés", short: "Objectifs réalistes" }, { icon: "chart", text: "Un suivi simple et motivant", short: "Suivi motivant" }, { icon: "phone", text: "Accessible sur ton téléphone et ordinateur", short: "Téléphone et ordi" }],
    glass: 0.8,
    // Darker photo: midtones brightened in CSS, sunset preserved.
    photoFilter: "brightness(1.14) contrast(1.04) saturate(1.05)",
    Card: GoalCard,
  },
];

const AUTOPLAY_MS = 7000;

/**
 * Full-screen hero, 3 slides. A card is mounted the first time its slide shows, then stays mounted (state preserved).
 * Autoplay 7 s: paused on hover/focus, stopped for good after any interaction,
 * disabled under prefers-reduced-motion.
 */
export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  // Photos: the first one at once, the others after the page has loaded (keeps the first paint light).
  const [shown, setShown] = useState<Set<number>>(() => new Set([0]));
  useEffect(() => {
    const t = setTimeout(() => setShown(new Set(SLIDES.map((_, i) => i))), 6000); // just before the first autoplay (7 s)
    return () => clearTimeout(t);
  }, []);
  useEffect(() => { setShown((s) => (s.has(index) ? s : new Set([...s, index]))); }, [index]);
  // Cards: only the first one at load (lighter hydration on phones), the others when their slide first shows.
  const [visited, setVisited] = useState<Set<number>>(() => new Set([0]));
  useEffect(() => { setVisited((s) => (s.has(index) ? s : new Set([...s, index]))); }, [index]);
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

  // Immersive photos: scroll parallax (the photo moves slower than the page)
  // + slight pointer parallax on desktop. Disabled under reduced motion.
  const finePointer = useMediaQuery("(hover: hover) and (pointer: fine) and (min-width: 1280px)");
  const { scrollYProgress } = useScroll({ target: root, offset: ["start start", "end start"] });
  const scrollY = useTransform(scrollYProgress, [0, 1], ["0%", reduced ? "0%" : "9%"]);
  const px = useMotionValue(0), py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 60, damping: 20 }), sy = useSpring(py, { stiffness: 60, damping: 20 });
  const onPointerMove = (e: React.PointerEvent) => {
    if (!finePointer || reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set(-(((e.clientX - r.left) / r.width) * 2 - 1) * 14);
    py.set(-(((e.clientY - r.top) / r.height) * 2 - 1) * 8);
  };

  return (
    <HeroProfileProvider onInteract={stop}>
      <section
        ref={root}
        aria-roledescription="carrousel"
        aria-label="Présentation d'I AM NUTRITION"
        className="relative isolate overflow-hidden bg-paper xl:min-h-[100vh] xl:min-h-[100svh] xl:bg-spruce"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(e) => { if (!root.current?.contains(e.relatedTarget as Node)) setPaused(false); }}
        onKeyDown={onKeyDown}
        onPointerMove={onPointerMove}
      >
        {/* Backgrounds: photo (or provisional gradient) + contrast overlays per slide */}
        <div className="absolute inset-x-0 top-0 -z-10 h-[76svh] min-h-[520px] overflow-hidden md:h-[min(76svh,700px)] xl:h-full">
          <motion.div className="absolute -inset-x-6 -top-[6%] h-[118%]" style={{ y: scrollY }}>
          <motion.div className="absolute inset-0" style={{ x: sx, y: sy }}>
          {SLIDES.map((s, i) => (
            <div key={s.id} className={`absolute inset-0 transition-opacity duration-700 ${i === index ? "opacity-100" : "opacity-0"}`} aria-hidden={i !== index}>
              {s.photo && shown.has(i) ? (
                <Image src={s.photo} alt={i === index ? s.photoAlt ?? "" : ""} fill priority={i === 0} placeholder="blur" sizes="100vw"
                  className="object-cover [object-position:var(--op-m)] xl:[object-position:var(--op)]"
                  style={{ "--op": s.objectPosition ?? "50% 50%", "--op-m": s.objectPositionMobile ?? s.objectPosition ?? "50% 50%", filter: s.photoFilter } as React.CSSProperties} />
              ) : (
                <div className="absolute inset-0 bg-spruce" />
              )}
            </div>
          ))}
          </motion.div>
          </motion.div>
          {/* Legibility: dark gradient under the text (left on desktop, bottom on mobile) */}
          {/* Same treatment on all 3 slides: spruce gradient on the left (title), discreet darkening at the bottom (dock). */}
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(12,38,29,0.55)_0%,rgba(12,38,29,0)_20%,rgba(12,38,29,0.25)_42%,rgba(12,38,29,0.78)_62%,rgba(12,38,29,0.92)_100%)] xl:bg-[linear-gradient(90deg,rgba(12,38,29,0.8)_0%,rgba(12,38,29,0.55)_26%,rgba(12,38,29,0.12)_46%,rgba(12,38,29,0)_60%)]" />
          <div className="absolute inset-x-0 bottom-0 hidden h-56 bg-[linear-gradient(0deg,rgba(12,38,29,0.6),rgba(12,38,29,0))] xl:block" />
          <div className="absolute inset-x-0 top-0 hidden h-40 bg-[linear-gradient(180deg,rgba(12,38,29,0.45),rgba(12,38,29,0))] xl:block" />
        </div>

        <div className="relative mx-auto grid w-full max-w-[1440px] gap-8 px-5 pb-10 sm:px-8 xl:min-h-[100svh] xl:grid-cols-[minmax(0,1fr)_minmax(0,580px)] 2xl:max-w-[1760px] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,620px)] 2xl:px-28 xl:items-center xl:gap-12 xl:pb-0 xl:pt-24 xl:px-24">
          {/* Text column */}
          <div className="flex min-h-[calc(76svh-1rem)] flex-col justify-end pt-24 text-white md:min-h-[min(calc(76svh-1rem),684px)] xl:min-h-0 xl:justify-center xl:pb-32 xl:pt-0" aria-live={stopped ? "polite" : "off"}>
            {SLIDES.map((s, i) => (
              <div key={s.id} hidden={i !== index} className="hero-in mt-6 xl:mt-0" role="group" aria-roledescription="diapositive" aria-label={`${i + 1} sur ${SLIDES.length} : ${s.name}`}>
                <h1 className={`font-display text-[2.7rem] font-extrabold leading-[1.02] sm:text-6xl xl:text-[4.6rem] ${s.titleClass ?? ""}`}>
                  <span className="block">{s.line1}</span>
                  <span className="block text-[#9fdc76]">{s.line2}</span>
                </h1>
                <p className={`mt-5 max-w-[34rem] text-[1.05rem] text-white/90 sm:text-lg ${s.textClass ?? ""}`}>{s.text}</p>
                <Link href={s.cta.href} className="btn-primary mt-7 min-h-12 !px-6 text-base shadow-[0_12px_30px_-10px_rgba(62,142,65,0.8)]">
                  {s.cta.label}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </Link>
              </div>
            ))}
            {/* Slide selector (mobile/tablet): under the text, like the dock on desktop. */}
            <div className="mt-8"><MobileTabs index={index} onPick={userGo} /></div>
          </div>

          {/* Cards: all mounted, only one shown */}
          <div className="relative xl:pb-28">
            {SLIDES.map((s, i) => (
              <div key={s.id} hidden={i !== index}>
                <div style={{ "--glass-a": s.glass } as React.CSSProperties}>
                  {visited.has(i) && <SlideActivation active={i === index}><s.Card /></SlideActivation>}
                </div>
              </div>
            ))}
          </div>

          {/* Mobile: the 3 points of the active slide under the card */}
          <ul className="grid gap-3 text-sm text-spruce sm:grid-cols-3 xl:hidden">
            {slide.trust.map((t) => (
              <li key={t.text} className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-leaf/15 text-leaf"><TrustIcon name={t.icon} /></span>
                <span className="leading-snug">{t.text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Desktop: floating dock = slide navigation. The active section opens up
            (white pill sliding over, 3 points, autoplay progress ring). */}
        <nav aria-label="Choisir une diapositive" className="absolute inset-x-0 bottom-7 hidden justify-center px-6 xl:flex">
          <LayoutGroup>
            <div className="relative flex items-center gap-1.5 rounded-full border border-white/15 bg-[linear-gradient(180deg,rgba(18,55,42,.55),rgba(6,22,16,.6))] p-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_30px_60px_-25px_rgba(0,0,0,.75)] backdrop-blur-2xl backdrop-saturate-150">
              {SLIDES.map((s, i) => {
                const on = i === index;
                return (
                  <motion.button key={s.id} layout type="button" onClick={() => userGo(i)} aria-current={on ? "true" : undefined}
                    aria-label={`${s.name} : ${s.trust.map((t) => t.text).join(", ")}`}
                    transition={{ layout: { duration: reduced ? 0 : 0.45, ease: [0.2, 0.8, 0.2, 1] } }}
                    className={`relative flex min-h-12 items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9fdc76] ${on ? "gap-4 py-2 pl-6 pr-2.5 text-spruce" : "gap-2.5 px-5 py-2.5 text-white/85 transition-colors hover:bg-white/[0.06] hover:text-white"}`}>
                    {on && <motion.span layoutId="dock-active" aria-hidden className="absolute inset-0 -z-10 rounded-full bg-[linear-gradient(180deg,#fff,#f1f7ee)] shadow-[inset_0_-1px_0_rgba(18,55,42,.08),0_10px_24px_-10px_rgba(0,0,0,.5)]"
                      transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 34 }} />}
                    {!on && <span className="text-[#9fdc76]"><TrustIcon name={s.trust[0].icon} size={18} /></span>}
                    <motion.span layout="position" className="font-display text-[1.05rem] font-bold">{s.name}</motion.span>
                    {on && (
                      <>
                        <span aria-hidden className="h-6 w-px bg-spruce/15" />
                        {s.trust.map((t, k) => (
                          <motion.span key={t.text} className="flex items-center gap-1.5 whitespace-nowrap text-[0.86rem] font-semibold"
                            initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + k * 0.07 }}>
                            <span className="text-leaf"><TrustIcon name={t.icon} size={17} /></span>
                            <span className="hidden xl:inline">{t.short ?? t.text}</span>
                          </motion.span>
                        ))}
                        <DockRing key={`${index}-${stopped || reduced}`} done={stopped || reduced} paused={paused} />
                      </>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </LayoutGroup>
        </nav>

        {/* Arrows (desktop) */}
        <button type="button" onClick={() => userGo(index - 1)} aria-label="Diapositive précédente"
          className="absolute left-4 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/12 text-white ring-1 ring-white/35 backdrop-blur transition hover:bg-white/25 xl:grid xl:left-6">
          <Chevron dir="left" />
        </button>
        <button type="button" onClick={() => userGo(index + 1)} aria-label="Diapositive suivante"
          className="absolute right-4 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/12 text-white ring-1 ring-white/35 backdrop-blur transition hover:bg-white/25 xl:grid xl:right-6">
          <Chevron dir="right" />
        </button>
      </section>
    </HeroProfileProvider>
  );
}

/** Mobile: the 3 sections (Nutrition, Exercice, Objectifs) as slide navigation. */
function MobileTabs({ index, onPick }: { index: number; onPick: (i: number) => void }) {
  return (
    <div className="grid grid-cols-3 gap-1 rounded-full bg-white/12 p-1 ring-1 ring-white/25 backdrop-blur xl:hidden" role="group" aria-label="Choisir une diapositive">
      {SLIDES.map((s, i) => (
        <button key={s.id} type="button" onClick={() => onPick(i)} aria-current={i === index ? "true" : undefined}
          className={`min-h-11 rounded-full px-2 text-sm font-semibold transition-colors ${i === index ? "bg-white text-spruce shadow" : "text-white/85"}`}>
          {s.name}
        </button>
      ))}
    </div>
  );
}

/** Autoplay progress ring of the active section (full when autoplay is stopped). */
function DockRing({ done, paused }: { done: boolean; paused: boolean }) {
  const r = 11, c = 2 * Math.PI * r;
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden className="shrink-0 -rotate-90">
      <circle cx="15" cy="15" r={r} fill="none" stroke="#12372a" strokeOpacity=".12" strokeWidth="3.5" />
      <circle cx="15" cy="15" r={r} fill="none" stroke="#3e8e41" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={c}
        className={done ? "" : "hero-ring"}
        style={{ strokeDashoffset: done ? 0 : c, ["--ring" as string]: c, animationDuration: `${AUTOPLAY_MS}ms`, animationPlayState: paused ? "paused" : "running" } as React.CSSProperties} />
    </svg>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d={dir === "left" ? "M19 12H5M11 6l-6 6 6 6" : "M5 12h14M13 6l6 6-6 6"} /></svg>;
}

function TrustIcon({ name, size = 20 }: { name: Trust["icon"]; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "leaf": return <svg {...p}><path d="M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14Z" /><path d="M5 19c3-4 6-7 10-9" /></svg>;
    case "fork": return <svg {...p}><path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1.5-2.5 4-2.5 7H17V3Zm1 7v11" /></svg>;
    case "phone": return <svg {...p}><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>;
    case "run": return <svg {...p}><circle cx="14" cy="4.5" r="1.8" /><path d="m6 21 3.5-5.5 3 2.5V22M9.5 15.5 11 10l-3 1-2 3M11 10l3.5 1 2 3.5 3 .5" /></svg>;
    case "macro": return <svg {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5V12l6 6" /></svg>;
    case "flame": return <svg {...p}><path d="M12 21c-3.9 0-6.5-2.6-6.5-6 0-3.7 3-5.6 3.6-9.2 2 1.3 3 3.2 3 5 1-.6 1.7-1.6 1.9-2.8 2 1.6 4.5 4.2 4.5 7 0 3.4-2.6 6-6.5 6Z" /></svg>;
    case "dumbbell": return <svg {...p}><path d="M3 10v4M6 8v8M18 8v8M21 10v4M6 12h12" /></svg>;
    case "target": return <svg {...p}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></svg>;
    default: return <svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
  }
}
