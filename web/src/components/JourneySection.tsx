"use client";

import {
  ArrowRight, Bell, ChartColumn, Check, CookingPot, Database, Droplets, FileDown, RefreshCw, ScanLine, ShieldCheck, Smartphone, Target, UserRound,
} from "lucide-react";
import { animate } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { FeatureDetail } from "./FeatureLightbox";

// The detail dialog (and its animation code) loads only when a feature is opened.
const FeatureLightbox = dynamic(() => import("./FeatureLightbox").then((m) => m.FeatureLightbox), { ssr: false });
import { usePrefersReducedMotion } from "./hero/shared";
import { FoodsMock, GoalsMock, HabitsMock, InstallMock, PrivacyMock, RecipesMock, RemindersMock, ScanMock, UpdatesMock } from "./phone/FeatureScreens";

const STEPS = [
  { title: "Parle-nous de toi", text: "Quelques questions sur ton mode de vie." },
  { title: "Reçois tes cibles", text: "Tes besoins en calories et en macronutriments." },
  { title: "Suis ton plan", text: "Des outils simples pour passer à l'action." },
];

/** `soon`: not delivered yet in the app; shown as such so nothing is promised that does not exist. */
const FEATURES: FeatureDetail[] = [
  { Icon: ScanLine, title: "Scan des aliments", text: "Ajoute tes aliments en un instant.", Mock: ScanMock,
    long: "Pointe ton téléphone sur le code-barres d'un produit emballé : il s'ajoute à ton journal avec ses valeurs nutritives (base Open Food Facts).",
    points: ["Code-barres des produits emballés", "Valeurs nutritives ajoutées automatiquement", "Portion ajustable avant l'ajout"] },
  { Icon: Database, title: "Aliments d'ici", text: "Plus de 1 100 aliments de Santé Canada.", Mock: FoodsMock,
    long: "Plus de 1 100 aliments tirés du Fichier canadien sur les éléments nutritifs de Santé Canada, avec des portions qu'on utilise vraiment.",
    points: ["Recherche rapide, même sans accents", "Calories, protéines, glucides, lipides et fibres par portion", "Totaux par repas et pour la journée"] },
  { Icon: CookingPot, title: "Tes recettes", text: "Les valeurs de tes plats, calculées.", Mock: RecipesMock,
    long: "Ta lasagne, ton smoothie du matin : entre les ingrédients une fois, l'app calcule les valeurs nutritives par portion et tu l'ajoutes à ton journal en un geste.",
    points: ["Ingrédients pris dans la base d'aliments", "Valeurs par portion calculées automatiquement", "Ajout au journal comme n'importe quel aliment"] },
  { Icon: Droplets, title: "Eau et sommeil", text: "Suis tes habitudes quotidiennes.", Mock: HabitsMock,
    long: "Ta cible d'eau est calculée selon ton poids. Coche tes verres et note tes heures de sommeil pour voir ta semaine d'un coup d'œil.",
    points: ["Cible d'eau personnalisée", "Sommeil comparé à la cible de 7 à 9 heures", "Ta semaine en un seul écran"] },
  { Icon: Bell, title: "Rappels", text: "Ne rate plus tes objectifs.", Mock: RemindersMock,
    long: "Des rappels doux sur ton téléphone, au bon moment, pour garder tes bonnes habitudes sans y penser. Les messages ne contiennent jamais tes données de santé.",
    points: ["Repas, eau, pesée et bilan de la semaine", "Tu choisis lesquels recevoir", "Sur iPhone : une fois l'app ajoutée à l'écran d'accueil"] },
  { Icon: Target, title: "Objectifs", text: "Perdre, maintenir ou prendre de la masse.", Mock: GoalsMock,
    long: "Choisis ton objectif et ton délai : on calcule ton rythme par semaine et on te dit s'il est réaliste.",
    points: ["Perdre, maintenir ou prendre de la masse", "Rythme hebdomadaire calculé selon ton poids et ton délai", "Avertissement si le rythme est trop rapide"] },
  { Icon: Smartphone, title: "App sur ton téléphone", text: "Sur ton écran d'accueil, comme une app.", Mock: InstallMock,
    long: "Ajoute I AM NUTRITION à ton écran d'accueil : elle s'ouvre en plein écran, directement sur ta journée, sans passer par un magasin d'applications.",
    points: ["iPhone et Android", "Plein écran, ouverture directe sur ta journée", "Toujours la dernière version, rien à mettre à jour"] },
  { Icon: ShieldCheck, title: "Données protégées", text: "Tes données, sous ton contrôle.", Mock: PrivacyMock,
    long: "Tes données de santé sont chiffrées, ne sont jamais vendues et servent seulement à calculer tes recommandations, conformément à la Loi 25 du Québec.",
    points: ["Données chiffrées et jamais vendues", "Partage avec ton professionnel seulement si tu le choisis", "Consultation, correction et suppression de ton compte"] },
  { Icon: RefreshCw, title: "Mises à jour", text: "De nouvelles fonctions régulièrement.", Mock: UpdatesMock,
    long: "L'application évolue sans rien installer : les nouveautés arrivent directement dans ton navigateur.",
    points: ["Aucune mise à jour à installer", "Nouveautés annoncées dans l'app", "Tes données conservées d'une version à l'autre"] },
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

const PATH_D = "M0 65 C140 5 250 110 400 58 S680 12 810 67 S1050 102 1200 38";
const MOBILE_MARKS = [0.12, 0.5, 0.88];

/**
 * The 3 steps: a progress runs along the green line; each bubble goes from red (to do)
 * to green (done) when the progress reaches it. Played once on entering the viewport.
 */
function Steps() {
  const [ref, seen] = useInViewOnce<HTMLDivElement>(0.35);
  const reduced = usePrefersReducedMotion();
  const pathRef = useRef<SVGPathElement>(null);
  const lineBox = useRef<HTMLDivElement>(null);
  const spheres = useRef<(HTMLSpanElement | null)[]>([]);
  const [progress, setProgress] = useState(0);
  const [marks, setMarks] = useState([0.2, 0.52, 0.84]);

  // Fraction of the path where each bubble sits (measured, follows resizing).
  useEffect(() => {
    const measure = () => {
      const p = pathRef.current, box = lineBox.current;
      if (!p || !box || box.clientWidth === 0) return;
      const L = p.getTotalLength();
      const pts = Array.from({ length: 241 }, (_, i) => p.getPointAtLength((L * i) / 240).x);
      const r = box.getBoundingClientRect();
      setMarks(spheres.current.map((el) => {
        if (!el) return 0;
        const e = el.getBoundingClientRect();
        const x = ((e.left + e.width / 2 - r.left) / r.width) * 1200;
        const k = pts.findIndex((px) => px >= x);
        return k < 0 ? 1 : k / 240;
      }));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    if (!seen) return;
    if (reduced) { setProgress(1); return; }
    const c = animate(0, 1, { duration: 3.4, ease: [0.45, 0.05, 0.35, 1], delay: 0.3, onUpdate: setProgress });
    return () => c.stop();
  }, [seen, reduced]);

  // Position of the luminous dot (SVG 1200×120 coordinates → % / px of the box).
  let dot: { left: string; top: number } | null = null;
  const p = pathRef.current;
  if (p && progress > 0 && progress < 1) {
    const pt = p.getPointAtLength(p.getTotalLength() * progress);
    dot = { left: `${(pt.x / 1200) * 100}%`, top: 6 + (pt.y / 120) * 110 };
  }

  return (
    <div ref={ref}>
      <h2 id="etapes-titre" className="text-center text-4xl font-extrabold sm:text-5xl">Trois étapes pour des résultats concrets</h2>

      {/* Desktop: horizontal path */}
      <div ref={lineBox} className="relative mt-14 hidden lg:block">
        <svg aria-hidden viewBox="0 0 1200 120" preserveAspectRatio="none" className="absolute inset-x-0 top-[6px] h-[110px] w-full overflow-visible">
          <defs>
            <linearGradient id="journey-line">
              <stop stopColor="#3e8e41" stopOpacity="0" /><stop offset=".5" stopColor="#3e8e41" stopOpacity=".3" /><stop offset="1" stopColor="#3e8e41" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="journey-progress">
              <stop stopColor="#9fdc76" stopOpacity=".2" /><stop offset=".15" stopColor="#6fc06f" /><stop offset="1" stopColor="#3e8e41" />
            </linearGradient>
          </defs>
          {/* Watermark (path to cover) */}
          <path d={PATH_D} fill="none" stroke="url(#journey-line)" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {/* Progress: glow + solid line */}
          <path d={PATH_D} fill="none" stroke="#6fc06f" strokeWidth="10" strokeLinecap="round" opacity=".25" pathLength={1}
            strokeDasharray="1 1" strokeDashoffset={1 - progress} vectorEffect="non-scaling-stroke" style={{ filter: "blur(4px)" }} />
          <path ref={pathRef} d={PATH_D} fill="none" stroke="url(#journey-progress)" strokeWidth="3.5" strokeLinecap="round" pathLength={1}
            strokeDasharray="1 1" strokeDashoffset={1 - progress} vectorEffect="non-scaling-stroke" />
        </svg>
        {dot && (
          <span aria-hidden className="pointer-events-none absolute z-0 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_4px_rgba(111,192,111,.55),0_0_22px_6px_rgba(111,192,111,.65)]"
            style={{ left: dot.left, top: dot.top }} />
        )}
        <ol className="relative z-10 grid grid-cols-3 gap-8">
          {STEPS.map((s, i) => {
            const done = progress >= marks[i];
            return (
              <li key={s.title} className="flex items-center gap-5 lg:pl-[6%]">
                <Sphere n={i + 1} done={done} ref={(el) => { spheres.current[i] = el; }} />
                <div>
                  <h3 className="text-xl font-bold">{s.title}</h3>
                  <p className="mt-1 max-w-[16rem] text-base text-spruce/75">{s.text}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Mobile: vertical cards; the line fills from top to bottom */}
      <ol className="relative mt-10 flex flex-col gap-4 lg:hidden">
        <span aria-hidden className="absolute bottom-8 left-[2.45rem] top-8 w-[2px] bg-[repeating-linear-gradient(180deg,rgba(62,142,65,.35)_0_4px,transparent_4px_10px)]" />
        <span aria-hidden className="absolute left-[2.45rem] top-8 w-[3px] -translate-x-[0.5px] rounded-full bg-gradient-to-b from-[#9fdc76] to-leaf shadow-[0_0_10px_rgba(111,192,111,.7)]"
          style={{ height: `calc((100% - 4rem) * ${progress})` }} />
        {STEPS.map((s, i) => (
          <li key={s.title} className="relative flex items-center gap-4 rounded-3xl border border-white/70 bg-white/70 p-4 shadow-[0_10px_30px_-20px_rgba(18,55,42,0.45)]">
            <Sphere n={i + 1} small done={progress >= MOBILE_MARKS[i]} />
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

/** Numbered sphere: red (to do) → green (done), with a pulse when it switches. */
function Sphere({ n, small = false, done, ref }: { n: number; small?: boolean; done: boolean; ref?: React.Ref<HTMLSpanElement> }) {
  const size = small ? "h-14 w-14 text-2xl" : "h-[5.5rem] w-[5.5rem] text-[2.1rem]";
  return (
    <span ref={ref} aria-label={`Étape ${n}${done ? " (complétée)" : ""}`}
      className={`relative grid shrink-0 place-items-center rounded-full ${size} font-display font-extrabold text-white ring-[6px] ring-white/70 transition-[transform,box-shadow] duration-500 ${done ? "scale-105 shadow-[0_14px_30px_-10px_rgba(62,142,65,.75)]" : "shadow-[0_14px_28px_-12px_rgba(140,35,24,0.55)]"}`}>
      <span aria-hidden className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#f28b7d_0%,#d64535_45%,#8c2318_100%)] shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18),inset_0_6px_12px_rgba(255,255,255,0.25)]" />
      <span aria-hidden className={`absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#6fc06f_0%,#3e8e41_45%,#1f5a2a_100%)] shadow-[inset_0_-6px_12px_rgba(0,0,0,0.18),inset_0_6px_12px_rgba(255,255,255,0.25)] transition-opacity duration-500 ${done ? "opacity-100" : "opacity-0"}`} />
      {done && <span aria-hidden className="journey-pulse absolute -inset-1 rounded-full ring-4 ring-[#9fdc76]" />}
      <span aria-hidden className="absolute left-[22%] top-[14%] h-[28%] w-[40%] rounded-full bg-white/35 blur-[2px]" />
      <span className="relative">{n}</span>
    </span>
  );
}

/* ---------------- B. 9 features ---------------- */

function Features() {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="rounded-[32px] border border-white/70 bg-white/55 p-6 shadow-[0_30px_70px_-40px_rgba(18,55,42,0.45)] backdrop-blur-sm sm:p-8" aria-labelledby="fonctions-titre">
      <h2 id="fonctions-titre" className="text-3xl font-extrabold sm:text-4xl">9 fonctionnalités qui font la différence</h2>
      <p className="mt-2 text-sm text-spruce/65 sm:hidden">Touche une fonction pour voir l&apos;aperçu.</p>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:mt-7 sm:auto-rows-fr sm:gap-3.5 lg:grid-cols-3">
        {FEATURES.map(({ Icon, title, text, soon }, i) => (
          <li key={title}>
          <button type="button" onClick={() => setOpen(i)} aria-haspopup="dialog"
            className="group flex h-full w-full flex-col items-start gap-3 rounded-2xl border border-line/80 bg-white/90 p-4 text-left sm:flex-row sm:gap-4 shadow-[0_8px_20px_-16px_rgba(18,55,42,0.4)] transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 hover:border-leaf/40 hover:shadow-[0_18px_30px_-18px_rgba(18,55,42,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white bg-[linear-gradient(135deg,#ffffff,#d6ebc4)] sm:h-12 sm:w-12 text-leaf shadow-[0_6px_14px_-8px_rgba(62,142,65,0.7),inset_0_1px_0_#fff]">
              <Icon size={24} strokeWidth={2} aria-hidden />
            </span>
            <div className="min-w-0">
              <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold leading-snug sm:text-[1.05rem]">
                {title}
                {soon && <span className="rounded-full bg-[#fcefd6] px-2 py-0.5 text-xs font-semibold text-[#7a4c0c]">Bientôt</span>}
                <span className="sr-only"> : voir le détail</span>
              </h3>
              <p className="mt-0.5 hidden text-base leading-snug text-spruce/75 sm:block">{text}</p>
              <span className="mt-2 hidden items-center gap-1 text-sm font-semibold text-leaf opacity-80 sm:inline-flex transition group-hover:gap-2 group-hover:opacity-100">
                Voir l&apos;aperçu <ArrowRight size={14} aria-hidden />
              </span>
            </div>
          </button>
          </li>
        ))}
      </ul>
      {open !== null && <FeatureLightbox items={FEATURES} index={open} onClose={() => setOpen(null)} onIndex={setOpen} />}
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
