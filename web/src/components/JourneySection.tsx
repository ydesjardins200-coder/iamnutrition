"use client";

import {
  ArrowRight, Bell, ChartColumn, Check, CookingPot, Database, Droplets, FileDown, RefreshCw, ScanLine, ShieldCheck, Target, UserRound, WifiOff,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

const STEPS = [
  { title: "Parle-nous de toi", text: "Quelques questions sur ton mode de vie." },
  { title: "Reçois tes cibles", text: "Tes besoins en calories et en macronutriments." },
  { title: "Suis ton plan", text: "Des outils simples pour passer à l'action." },
];

/** `soon`: not delivered yet in the app; shown as such so nothing is promised that does not exist. */
const FEATURES: { Icon: LucideIcon; title: string; text: string; soon?: boolean }[] = [
  { Icon: ScanLine, title: "Scan des aliments", text: "Ajoute tes aliments en un instant.", soon: true },
  { Icon: Database, title: "Aliments d'ici", text: "Plus de 1 100 aliments de Santé Canada." },
  { Icon: CookingPot, title: "Recettes", text: "Des idées simples et savoureuses.", soon: true },
  { Icon: Droplets, title: "Eau et sommeil", text: "Suis tes habitudes quotidiennes." },
  { Icon: Bell, title: "Rappels", text: "Ne rate plus tes objectifs.", soon: true },
  { Icon: Target, title: "Objectifs", text: "Perdre, maintenir ou prendre de la masse." },
  { Icon: WifiOff, title: "Mode hors ligne", text: "Ton plan, même sans réseau.", soon: true },
  { Icon: ShieldCheck, title: "Données protégées", text: "Tes données, sous ton contrôle." },
  { Icon: RefreshCw, title: "Mises à jour", text: "De nouvelles fonctions régulièrement." },
];

const PRO_POINTS = ["Dossier complet par client", "Évaluation en 9 sections", "Plan de repas hebdomadaire ou par équivalences", "Suppléments recommandés", "Export PDF"];

function useInViewOnce<T extends Element>(threshold = 0.25) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, seen] as const;
}

/** Section after "Dans ta poche": (A) 3 steps, (B) 9 features, (C) pro portal. */
export function JourneySection() {
  return (
    <section className="relative isolate overflow-hidden py-24 sm:py-28" aria-labelledby="etapes-titre">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[url('/backgrounds/journey.svg')] bg-cover bg-center" />
      <div className="mx-auto w-full max-w-[1380px] px-5 sm:px-8">
        <Steps />
        <div className="mt-20 grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-stretch">
          <Features />
          <ProPanel />
        </div>
      </div>
    </section>
  );
}

/* ---------------- A. Steps ---------------- */

function Steps() {
  const [ref, seen] = useInViewOnce<HTMLDivElement>(0.35);
  return (
    <div ref={ref}>
      <h2 id="etapes-titre" className="text-center text-4xl font-extrabold sm:text-5xl">Trois étapes pour des résultats concrets</h2>

      {/* Desktop: horizontal path */}
      <div className="relative mt-14 hidden md:block">
        <svg aria-hidden viewBox="0 0 1200 120" preserveAspectRatio="none" className="absolute inset-x-0 top-[6px] h-[110px] w-full">
          <defs>
            <linearGradient id="journey-line">
              <stop stopColor="#3e8e41" stopOpacity="0" /><stop offset=".5" stopColor="#3e8e41" stopOpacity=".38" /><stop offset="1" stopColor="#3e8e41" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 65 C140 5 250 110 400 58 S680 12 810 67 S1050 102 1200 38" fill="none" stroke="url(#journey-line)" strokeWidth="3"
            pathLength={1} strokeDasharray="1" strokeDashoffset={seen ? 0 : 1} className="journey-draw" />
        </svg>
        <ol className="relative grid grid-cols-3 gap-8">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex items-center gap-5 lg:pl-[6%]">
              <Sphere n={i + 1} />
              <div>
                <h3 className="text-xl font-bold">{s.title}</h3>
                <p className="mt-1 max-w-[16rem] text-base text-spruce/75">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Mobile: vertical cards connected by a line */}
      <ol className="relative mt-10 flex flex-col gap-4 md:hidden">
        <span aria-hidden className="absolute bottom-8 left-[2.45rem] top-8 w-[2px] bg-gradient-to-b from-leaf/10 via-leaf/50 to-leaf/10" />
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative flex items-center gap-4 rounded-3xl border border-white/70 bg-white/70 p-4 shadow-[0_10px_30px_-20px_rgba(18,55,42,0.45)]">
            <Sphere n={i + 1} small />
            <div>
              <h3 className="text-lg font-bold">{s.title}</h3>
              <p className="text-base text-spruce/75">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Numbered sphere in light green glass (real HTML number). */
function Sphere({ n, small = false }: { n: number; small?: boolean }) {
  const size = small ? "h-14 w-14 text-2xl" : "h-[5.5rem] w-[5.5rem] text-[2.1rem]";
  return (
    <span className={`relative grid shrink-0 place-items-center rounded-full ${size} bg-[radial-gradient(circle_at_35%_30%,#6fc06f_0%,#3e8e41_45%,#1f5a2a_100%)] font-display font-extrabold text-white shadow-[0_14px_28px_-12px_rgba(18,55,42,0.6),inset_0_-6px_12px_rgba(0,0,0,0.18),inset_0_6px_12px_rgba(255,255,255,0.25)] ring-[6px] ring-white/70`}>
      <span aria-hidden className="absolute left-[22%] top-[14%] h-[28%] w-[40%] rounded-full bg-white/35 blur-[2px]" />
      <span className="relative">{n}</span>
    </span>
  );
}

/* ---------------- B. 9 features ---------------- */

function Features() {
  return (
    <div className="rounded-[32px] border border-white/70 bg-white/55 p-6 shadow-[0_30px_70px_-40px_rgba(18,55,42,0.45)] backdrop-blur-sm sm:p-8" aria-labelledby="fonctions-titre">
      <h2 id="fonctions-titre" className="text-3xl font-extrabold sm:text-4xl">9 fonctionnalités qui font la différence</h2>
      <ul className="mt-7 grid gap-3.5 sm:auto-rows-fr sm:grid-cols-2 md:grid-cols-3">
        {FEATURES.map(({ Icon, title, text, soon }) => (
          <li key={title} className="flex items-start gap-4 rounded-2xl border border-line/80 bg-white/90 p-4 shadow-[0_8px_20px_-16px_rgba(18,55,42,0.4)] transition-transform duration-200 hover:-translate-y-1">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-white bg-[linear-gradient(135deg,#ffffff,#d6ebc4)] text-leaf shadow-[0_6px_14px_-8px_rgba(62,142,65,0.7),inset_0_1px_0_#fff]">
              <Icon size={24} strokeWidth={2} aria-hidden />
            </span>
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-x-2 text-[1.05rem] font-bold">
                {title}
                {soon && <span className="rounded-full bg-[#fcefd6] px-2 py-0.5 text-xs font-semibold text-[#7a4c0c]">Bientôt</span>}
              </h3>
              <p className="mt-0.5 text-base leading-snug text-spruce/75">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- C. Pro portal ---------------- */

function ProPanel() {
  return (
    <div className="grid overflow-hidden rounded-[32px] border border-white/70 bg-white/80 shadow-[0_30px_70px_-40px_rgba(18,55,42,0.5)] md:grid-cols-2 xl:flex xl:flex-col" aria-labelledby="pros-titre">
      <ProPreview />
      <div className="flex flex-1 flex-col gap-4 p-6 sm:p-8">
        <h2 id="pros-titre" className="text-3xl font-extrabold">Conçu aussi pour les professionnels</h2>
        <p className="text-base text-spruce/75">Un portail complet pour les kinésiologues, entraîneurs et intervenants en nutrition.</p>
        <ul className="flex flex-col gap-2.5">
          {PRO_POINTS.map((t) => (
            <li key={t} className="flex items-start gap-2.5 text-base">
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-leaf text-white"><Check size={13} strokeWidth={3} aria-hidden /></span>{t}
            </li>
          ))}
        </ul>
        <Link href="/professionnels" className="btn mt-auto min-h-12 w-full bg-spruce text-white hover:bg-spruce-2 sm:w-fit sm:!px-6">
          Découvrir le portail pro <ArrowRight size={18} aria-hidden />
        </Link>
      </div>
    </div>
  );
}

/**
 * Preview of the pro portal built in React (no photo: no original HD photo provided).
 * Clearly schematic data: "Client exemple", no real person.
 */
function ProPreview() {
  const sections = [100, 100, 100, 80, 60, 40, 0, 0, 0];
  return (
    <div aria-hidden className="relative flex flex-col justify-center bg-[linear-gradient(140deg,#12372a,#1d4a39)] px-6 pb-8 pt-7 text-white">
      <div className="rounded-2xl bg-white/95 p-4 text-spruce shadow-[0_20px_40px_-20px_rgba(0,0,0,0.5)]">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-sprout text-leaf-dark"><UserRound size={20} /></span>
          <div className="min-w-0 flex-1">
            <div className="font-display font-bold">Client exemple</div>
            <div className="text-xs text-spruce/60">Évaluation en cours</div>
          </div>
          <span className="rounded-full bg-sprout-2 px-2.5 py-1 text-xs font-semibold text-leaf-dark">5 / 9</span>
        </div>
        <div className="mt-4 grid grid-cols-9 gap-1">
          {sections.map((p, i) => (
            <span key={i} className="h-1.5 overflow-hidden rounded-full bg-spruce/10"><span className="block h-full rounded-full bg-leaf" style={{ width: `${p}%` }} /></span>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
          {[["Protéines", "#3e8e41"], ["Glucides", "#e9a23b"], ["Lipides", "#7d5a86"]].map(([l, c]) => (
            <div key={l} className="rounded-xl bg-paper px-2 py-2"><span className="mx-auto mb-1 block h-1.5 w-8 rounded-full" style={{ background: c }} />{l}</div>
          ))}
        </div>
      </div>
      {/* Small floating cards (schematic) */}
      <div className="pointer-events-none absolute -bottom-4 right-5 flex gap-2">
        <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white bg-white/90 text-leaf shadow-lg"><ChartColumn size={24} /></span>
        <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white bg-white/90 text-spruce shadow-lg"><FileDown size={24} /></span>
      </div>
    </div>
  );
}
