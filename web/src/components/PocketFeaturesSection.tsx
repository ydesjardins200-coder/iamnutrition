"use client";

import { useEffect, useRef, useState } from "react";
import { ExerciseScreen, HabitsScreen, IntegrationsScreen, LogScreen, PlanScreen, ProgressScreen } from "./phone/PocketScreens";

const FEATURES = [
  { Screen: LogScreen, title: "Suivi alimentaire", text: "Journal simple et rapide", icon: "leaf" },
  { Screen: PlanScreen, title: "Plan de repas", text: "Semaine et liste d'épicerie", icon: "utensils" },
  { Screen: HabitsScreen, title: "Habitudes", text: "Eau, pas, sommeil, protéines", icon: "check" },
  { Screen: ProgressScreen, title: "Progrès", text: "Suis ton évolution", icon: "chart" },
  { Screen: ExerciseScreen, title: "Exercice", text: "Tes activités et calories dépensées", icon: "activity" },
  { Screen: IntegrationsScreen, title: "Intégrations", text: "Garmin, Fitbit, Strava, Oura · bientôt", icon: "link" },
] as const;

// Slight perspective: the two middle phones are brought forward.
const POSE = [
  "xl:[transform:perspective(1200px)_rotateY(7deg)]",
  "xl:[transform:perspective(1200px)_rotateY(4deg)]",
  "xl:[transform:perspective(1200px)_translateY(-14px)_scale(1.04)]",
  "xl:[transform:perspective(1200px)_translateY(-14px)_scale(1.04)]",
  "xl:[transform:perspective(1200px)_rotateY(-4deg)]",
  "xl:[transform:perspective(1200px)_rotateY(-7deg)]",
];

/**
 * "Tout ce qu'il faut, dans ta poche" section: the 6 real app screens (drawn in code).
 * Desktop ≥1280: row with light perspective. Below: touch carousel with scroll-snap.
 */
export function PocketFeaturesSection() {
  const track = useRef<HTMLUListElement>(null);
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState(false);

  // Scroll-in appearance (once).
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Carousel "n / 6" indicator.
  const onScroll = () => {
    const t = track.current;
    if (!t) return;
    const items = Array.from(t.children) as HTMLElement[];
    const center = t.scrollLeft + t.clientWidth / 2;
    let best = 0, dist = Infinity;
    items.forEach((it, i) => { const d = Math.abs(it.offsetLeft + it.offsetWidth / 2 - center); if (d < dist) { dist = d; best = i; } });
    setActive(best);
  };

  const scrollTo = (i: number) => {
    const t = track.current;
    const it = t?.children[Math.max(0, Math.min(FEATURES.length - 1, i))] as HTMLElement | undefined;
    if (t && it) t.scrollTo({ left: it.offsetLeft - (t.clientWidth - it.offsetWidth) / 2, behavior: "smooth" });
  };

  return (
    <section ref={root} aria-labelledby="poche-titre" className="relative isolate overflow-hidden py-24 sm:py-28 xl:py-32">
      {/* Vector botanical background (scalable SVG) + decorative curve behind the phones */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-20 bg-[url('/backgrounds/poche.svg')] bg-cover bg-center" />
      <svg aria-hidden viewBox="0 0 1440 180" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-[46%] -z-10 hidden h-40 w-full opacity-30 xl:block">
        <path d="M0 110 C200 5 290 160 480 90 S770 15 960 95 S1260 155 1440 55" stroke="#7CE889" strokeWidth="14" fill="none" opacity=".35" style={{ filter: "blur(8px)" }} />
        <path d="M0 110 C200 5 290 160 480 90 S770 15 960 95 S1260 155 1440 55" stroke="#6CD57B" strokeWidth="3" fill="none" />
      </svg>

      <div className="mx-auto w-full max-w-[1380px] px-5 sm:px-8">
        <div className="mx-auto max-w-5xl text-center">
          <h2 id="poche-titre" className="text-4xl font-extrabold sm:text-5xl xl:text-[3.6rem]">Tout ce qu&apos;il faut, dans ta poche</h2>
          <p className="mt-4 text-lg text-spruce/75 sm:text-xl">Une application complète pour t&apos;aider à mieux manger, bouger et progresser.</p>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-leaf/25 bg-white/70 px-4 py-2 text-sm font-semibold text-leaf shadow-sm backdrop-blur">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-leaf/60 motion-reduce:animate-none" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-leaf" /></span>
            Les écrans sont interactifs : essaie-les
          </p>
        </div>

        <ul
          ref={track}
          onScroll={onScroll}
          aria-label="Fonctionnalités de l'application"
          className="-mx-5 mt-14 flex snap-x snap-mandatory gap-5 overflow-x-auto px-[calc(50%-120px)] pb-6 pt-16 [scrollbar-width:none] sm:-mx-8 md:mx-0 md:grid md:grid-cols-3 md:gap-x-4 md:gap-y-20 md:overflow-visible md:px-0 md:snap-none xl:flex xl:mx-0 xl:snap-none xl:justify-between xl:gap-2 xl:overflow-visible xl:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {FEATURES.map(({ Screen, title, text, icon }, i) => (
            <li key={title} aria-label={`${i + 1} sur ${FEATURES.length} : ${title}`}
              className={`pocket-item group flex w-[240px] shrink-0 snap-center flex-col items-center md:w-auto xl:w-[200px] ${visible ? "pocket-in" : "opacity-0"}`}
              style={{ animationDelay: `${i * 70}ms` }}>
              <div className={`relative transition-transform duration-[250ms] ease-out ${POSE[i]} xl:group-hover:[transform:perspective(1200px)_translateY(-10px)_scale(1.025)]`}>
                <GlassIcon name={icon} delay={i * 0.6} />
                <div className="relative rounded-[40px] shadow-[0_28px_50px_-28px_rgba(18,55,42,0.55)] transition-shadow duration-[250ms] [zoom:0.846] md:[zoom:0.78] xl:[zoom:0.735] xl:group-hover:shadow-[0_40px_70px_-30px_rgba(18,55,42,0.6)]">
                  <Screen />
                  {/* Light reflection on the glass */}
                  <div aria-hidden className="pointer-events-none absolute inset-[9px] rounded-[32px] bg-[linear-gradient(125deg,rgba(255,255,255,0.28)_0%,rgba(255,255,255,0)_32%)]" />
                </div>
              </div>
              <div className="mt-6 flex flex-col items-center text-center">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-spruce font-display text-sm font-bold text-white">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-2 text-xl font-bold">{title}</h3>
                <p className="text-base text-spruce/70">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        {/* Carousel controls (below 1280 px) */}
        <div className="mt-2 flex items-center justify-center gap-4 md:hidden">
          <button type="button" onClick={() => scrollTo(active - 1)} disabled={active === 0} aria-label="Fonctionnalité précédente"
            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface disabled:opacity-40">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
          </button>
          <span className="min-w-14 text-center font-display font-semibold tabular-nums" aria-live="polite">{active + 1} / {FEATURES.length}</span>
          <button type="button" onClick={() => scrollTo(active + 1)} disabled={active === FEATURES.length - 1} aria-label="Fonctionnalité suivante"
            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface disabled:opacity-40">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </div>
      </div>
    </section>
  );
}

/** Frosted glass icon above each phone, slow float (disabled under reduced motion). */
function GlassIcon({ name, delay }: { name: string; delay: number }) {
  return (
    <div aria-hidden className="pocket-float absolute -top-14 left-1/2 z-10 grid h-16 w-16 -translate-x-1/2 place-items-center rounded-[20px] border-2 border-[#a8d8b0]/80 bg-[linear-gradient(135deg,rgba(255,255,255,0.95),rgba(214,235,196,0.7))] text-leaf shadow-[0_14px_30px_-14px_rgba(18,55,42,0.45)] backdrop-blur"
      style={{ animationDelay: `${delay}s` }}>
      <GlassGlyph name={name} />
    </div>
  );
}

function GlassGlyph({ name }: { name: string }) {
  const p = { width: 28, height: 28, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (name) {
    case "leaf": return <svg {...p}><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" /><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" /></svg>;
    case "utensils": return <svg {...p} stroke="#e9a23b"><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" /></svg>;
    case "check": return <svg {...p}><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></svg>;
    case "chart": return <svg {...p}><path d="M3 3v18h18" /><path d="M18 17V9M13 17V5M8 17v-3" /></svg>;
    case "activity": return <svg {...p} stroke="#7d5a86"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>;
    case "users": return <svg {...p} stroke="#7d5a86"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    default: return <svg {...p}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>;
  }
}
