"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import course from "@/assets/fonctionnalites/course_montagne.jpg";
import cuisineLifestyle from "@/assets/fonctionnalites/cuisine_lifestyle.jpg";
import cuisineSaine from "@/assets/fonctionnalites/cuisine_saine.jpg";
import { compute, feetInchesToCm, lbToKg } from "@/lib/engine";
import { MacroOrbit } from "../hero/MacroOrbit";
import { nf0 } from "../hero/shared";
import { FoodsMock } from "../phone/FeatureScreens";
import { ExerciseScreen, LogScreen, PlanScreen, ProgressScreen } from "../phone/PocketScreens";

/* ------------------------------------------------------------------ */
/* Availability: confirmed in the code (2026-10-21).                   */
/*   Disponible: needs calculation, food search + totals, exercise expenditure.
/*   En développement: daily journal, weight tracking, meal plans, habits.
/*   À venir: barcode, community, integrations.                        */
/* ------------------------------------------------------------------ */
type Status = "dispo" | "dev" | "venir";
const STATUS: Record<Status, { label: string; cls: string }> = {
  dispo: { label: "Disponible", cls: "bg-[#e3f2df] text-[#235c26] ring-[#3e8e41]/25" },
  dev: { label: "En développement", cls: "bg-[#fcefd6] text-[#7a4c0c] ring-[#e9a23b]/30" },
  venir: { label: "À venir", cls: "bg-[#efe6f2] text-[#5a3b65] ring-[#7d5a86]/25" },
};

/** Example: hero default profile (woman, 34 years, 140 lb, 5'6", active), computed by the engine. */
const EXAMPLE = compute({ age: 34, sex: "F", weightKg: lbToKg(140), heightCm: feetInchesToCm(5, 6), activityLevel: "Active" });

export function FeaturesPage() {
  return (
    <div className="relative isolate overflow-hidden">
      <Background />

      {/* ---------------- Hero ---------------- */}
      <section className="relative mx-auto grid max-w-[1240px] items-center gap-12 px-6 pb-20 pt-12 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:pb-28 lg:pt-20">
        <Reveal>
          <h1 className="font-display text-[2.7rem] font-extrabold leading-[1.02] text-spruce sm:text-6xl">Tout ce dont tu as besoin pour avancer.</h1>
          <p className="mt-5 max-w-lg text-lg text-spruce/80">Une application simple pour mieux manger, bouger et atteindre tes objectifs. Voici ce qui est offert aujourd&apos;hui et ce qui arrive bientôt.</p>
          <a href="#nutrition" className="btn-primary mt-8 min-h-12 !px-6 text-base shadow-[0_14px_30px_-12px_rgba(62,142,65,.8)]">Découvrir les fonctionnalités <Arrow down /></a>
          <p className="mt-4 text-sm text-spruce/65">Les écrans sont des aperçus interactifs, avec des données d&apos;exemple.</p>
        </Reveal>
        <Reveal delay={1} className="relative mx-auto flex w-full max-w-[600px] items-start justify-center">
          <Phone className="relative z-0 -mr-14 mt-12 hidden -rotate-6 sm:block" zoom={0.66}><LogScreen /></Phone>
          <Phone className="relative z-10" zoom={0.8}><PlanScreen /></Phone>
          <Phone className="relative z-0 -ml-14 mt-12 hidden rotate-6 sm:block" zoom={0.66}><ProgressScreen /></Phone>
        </Reveal>
      </section>

      {/* ---------------- Nutrition ---------------- */}
      <Feature id="nutrition" status="dispo" icon={<LeafIcon />} kicker="Nutrition" title="Des recommandations adaptées à toi."
        text="Tes besoins en calories et la répartition de tes macronutriments, calculés selon ton profil, ton activité et ton objectif."
        bullets={["Métabolisme de base selon l'équation de Mifflin-St Jeor", "Protéines, glucides et lipides en fourchettes", "Cible ajustée à ton objectif, eau et fibres"]}
        cta={{ href: "/calculateur", label: "Calculer mes besoins gratuitement" }}
        visual={
          <div className="relative mx-auto flex w-full max-w-[520px] items-center justify-center gap-6">
            <Glass className="w-full max-w-[400px] p-6">
              <p className="text-sm font-semibold text-spruce">Exemple de besoins quotidiens</p>
              <div className="mt-4 flex items-center gap-5">
                <div className="shrink-0 rounded-full bg-[radial-gradient(circle_at_40%_30%,rgba(255,255,255,.9),rgba(255,255,255,.35)_70%)] p-2 shadow-[inset_0_2px_8px_rgba(18,55,42,.14),0_18px_28px_-18px_rgba(18,55,42,.5)]">
                  <MacroOrbit kcal={EXAMPLE.targetKcal} proteinG={EXAMPLE.proteinRefG} carbG={EXAMPLE.carbG.mid} fatG={EXAMPLE.fatG.mid} size={128} caption="kcal" />
                </div>
                <ul className="min-w-0 flex-1 space-y-2 text-sm">
                  {[["Protéines", EXAMPLE.proteinRefG, "#3e8e41"], ["Glucides", EXAMPLE.carbG.mid, "#e9a23b"], ["Lipides", EXAMPLE.fatG.mid, "#7d5a86"]].map(([l, g, c]) => (
                    <li key={String(l)} className="flex items-center gap-2 whitespace-nowrap"><span className="h-2.5 w-2.5 rounded-full" style={{ background: String(c) }} /><span className="text-spruce/75">{l}</span><b className="ml-auto pl-3 tabular-nums text-spruce">{nf0.format(Number(g))} g</b></li>
                  ))}
                </ul>
              </div>
              <p className="mt-4 text-xs text-spruce/60">Femme, 34 ans, 140 lb, 5 pi 6 po, active. Calculé par le moteur de l&apos;app.</p>
            </Glass>
          </div>
        } />

      {/* ---------------- Food journal ---------------- */}
      <Feature reverse tint id="journal" status="dispo" statusNote="Recherche · journal quotidien en développement" icon={<ForkIcon />} kicker="Journal alimentaire" title="Suis facilement ce que tu manges."
        text="Trouve tes aliments dans la base de Santé Canada, choisis ta portion et vois les totaux de ton repas."
        bullets={["Plus de 1 100 aliments d'ici, recherche sans accents", "Portions en grammes, millilitres ou unités", "Totaux de calories, protéines, glucides, lipides et fibres"]}
        later={["Journal de la journée : en développement", "Code-barres : à venir"]}
        visual={
          <div className="relative mx-auto flex w-full max-w-[540px] justify-center">
            <Photo src={cuisineSaine} alt="Femme qui mange un bol santé dans une cuisine lumineuse" className="absolute bottom-6 left-0 hidden h-48 w-56 sm:block" pos="30% 70%" />
            <Phone zoom={0.86}><FoodsMock /></Phone>
          </div>
        } />

      {/* ---------------- Activity ---------------- */}
      <Feature id="activite" status="dispo" icon={<RunIcon />} kicker="Activité physique" title="Chaque mouvement compte."
        text="Ajoute ton activité et vois une estimation des calories dépensées, calculée selon ton poids."
        bullets={["12 activités : course, marche, vélo, musculation, elliptique et plus", "Dépense estimée selon l'intensité et la durée", "Ajoutée à ta dépense quotidienne dans tes besoins"]}
        later={["Synchronisation avec tes appareils : à venir"]}
        visual={
          <div className="relative mx-auto flex w-full max-w-[540px] justify-center">
            <Photo src={course} alt="Homme qui court sur un sentier de montagne" className="absolute right-0 top-8 hidden h-56 w-56 sm:block" pos="45% 40%" />
            <Phone zoom={0.86}><ExerciseScreen /></Phone>
          </div>
        } />

      {/* ---------------- Meal plans ---------------- */}
      <Feature reverse tint id="plans" status="dev" statusNote="Inclus avec Premium" icon={<PlateIcon />} kicker="Plans de repas" title="Des repas simples et savoureux."
        text="Un plan pour la semaine qui respecte tes cibles, avec ta liste d'épicerie prête à cocher."
        bullets={["Repas construits selon tes protéines, glucides et lipides", "Remplacement d'un aliment par un équivalent", "Liste d'épicerie générée à partir du plan"]}
        visual={
          <div className="relative mx-auto flex w-full max-w-[540px] justify-center">
            <Photo src={cuisineLifestyle} alt="Ingrédients frais sur un comptoir de cuisine" className="absolute bottom-4 right-0 hidden h-48 w-52 sm:block" pos="12% 85%" />
            <Phone zoom={0.86}><PlanScreen /></Phone>
          </div>
        } />

      {/* ---------------- Goals & progress ---------------- */}
      <section id="progres" className="relative mx-auto max-w-[1240px] px-6 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <Glass className="grid items-center gap-10 p-6 sm:p-10 lg:grid-cols-[1fr_auto]">
            <div>
              <Kicker icon={<ChartIcon />} label="Objectifs et progrès" />
              <h2 className="mt-3 font-display text-3xl font-bold leading-tight text-spruce sm:text-4xl">Un plan clair pour aller plus loin.</h2>
              <p className="mt-4 max-w-lg text-spruce/75">Perdre, maintenir ou prendre de la masse : choisis ton rythme et suis ton évolution dans le temps.</p>
              <ul className="mt-6 space-y-3">
                <Bullet>Objectif et rythme (graduel, recommandé ou soutenu) <StatusChip s="dispo" small /></Bullet>
                <Bullet>Alerte si ta cible de calories devient trop basse <StatusChip s="dispo" small /></Bullet>
                <Bullet>Suivi du poids et courbe de progression <StatusChip s="dev" small /></Bullet>
              </ul>
            </div>
            <Phone zoom={0.78} className="mx-auto"><ProgressScreen /></Phone>
          </Glass>
        </Reveal>
      </section>

      {/* ---------------- Habits & community ---------------- */}
      <section className="relative mx-auto grid max-w-[1240px] gap-5 px-6 pb-20 sm:px-8 md:grid-cols-2 lg:pb-28">
        <Reveal>
          <Glass className="h-full p-7">
            <div className="flex items-start justify-between gap-3"><Kicker icon={<CheckIcon />} label="Habitudes" /><StatusChip s="dev" /></div>
            <h3 className="mt-3 font-display text-2xl font-bold text-spruce">De petites actions, chaque jour.</h3>
            <p className="mt-2 text-spruce/75">Eau, pas, protéines, légumes et sommeil : coche tes habitudes et garde ta série.</p>
          </Glass>
        </Reveal>
        <Reveal delay={1}>
          <Glass className="h-full p-7">
            <div className="flex items-start justify-between gap-3"><Kicker icon={<UsersIcon />} label="Communauté" /><StatusChip s="venir" /></div>
            <h3 className="mt-3 font-display text-2xl font-bold text-spruce">Avancer, ensemble.</h3>
            <p className="mt-2 text-spruce/75">Partage tes réussites et relève des défis avec d&apos;autres membres. Tu choisiras ce qui est public.</p>
          </Glass>
        </Reveal>
      </section>

      {/* ---------------- Integrations ---------------- */}
      <section className="relative mx-auto max-w-[1240px] px-6 pb-20 sm:px-8 lg:pb-28">
        <Reveal>
          <Glass className="flex flex-col gap-6 p-7 sm:p-9 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-md">
              <div className="flex items-center gap-3"><Kicker icon={<LinkIcon />} label="Intégrations" /><StatusChip s="venir" /></div>
              <h2 className="mt-3 font-display text-2xl font-bold text-spruce sm:text-3xl">Connecte tes appareils préférés.</h2>
              <p className="mt-2 text-spruce/75">Tes pas, ton sommeil et tes entraînements se synchroniseront automatiquement. Apple Santé n&apos;est pas accessible à partir d&apos;une application web.</p>
            </div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {["Garmin", "Fitbit", "Strava", "Oura"].map((n) => (
                <li key={n} className="flex flex-col items-center justify-center rounded-2xl border border-white bg-white/80 px-5 py-4 text-center shadow-[0_10px_20px_-16px_rgba(18,55,42,.5)]">
                  <span className="font-display text-lg font-bold text-spruce">{n}</span>
                  <span className="text-xs text-spruce/60">À venir</span>
                </li>
              ))}
            </ul>
          </Glass>
        </Reveal>
      </section>

      {/* ---------------- Final CTA ---------------- */}
      <section className="relative mx-auto max-w-[1240px] px-6 pb-8 sm:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-[32px] bg-[radial-gradient(circle_at_85%_15%,#2f6e48,#12372a_55%,#0b2419)] px-7 py-12 text-center text-white shadow-[0_40px_80px_-40px_rgba(6,24,17,.8)] sm:px-12 sm:py-16">
            <h2 className="mx-auto max-w-2xl font-display text-3xl font-bold leading-tight sm:text-5xl">Commence par connaître tes besoins.</h2>
            <p className="mx-auto mt-4 max-w-lg text-sprout/85">Deux minutes, gratuit, sans compte.</p>
            <Link href="/calculateur" className="btn-light mt-8 min-h-12 !px-7 text-base">Calculer mes besoins gratuitement <Arrow /></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

/* ------------------------------ Blocks ------------------------------ */

function Feature({ id, reverse = false, tint = false, status, statusNote, icon, kicker, title, text, bullets, later, cta, visual }: {
  id: string; reverse?: boolean; tint?: boolean; status: Status; statusNote?: string; icon: React.ReactNode; kicker: string; title: string; text: string;
  bullets: string[]; later?: string[]; cta?: { href: string; label: string }; visual: React.ReactNode;
}) {
  return (
    <section id={id} className={`relative scroll-mt-24 ${tint ? "features-tint" : ""}`}>
      <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-6 py-20 sm:px-8 lg:grid-cols-[1fr_1.08fr] lg:gap-16 lg:py-28">
        <Reveal className={reverse ? "lg:order-2" : ""}>
          <div className="flex flex-wrap items-center gap-3"><Kicker icon={icon} label={kicker} /><StatusChip s={status} />{statusNote && <span className="text-sm text-spruce/65">{statusNote}</span>}</div>
          <h2 className="mt-4 max-w-lg font-display text-3xl font-bold leading-[1.08] text-spruce sm:text-[2.6rem]">{title}</h2>
          <p className="mt-4 max-w-md text-lg text-spruce/75">{text}</p>
          <ul className="mt-6 space-y-3">{bullets.map((b) => <Bullet key={b}>{b}</Bullet>)}</ul>
          {later && <ul className="mt-4 space-y-1.5">{later.map((l) => <li key={l} className="flex items-center gap-2 text-sm text-spruce/65"><span className="h-1.5 w-1.5 rounded-full bg-[#e9a23b]" />{l}</li>)}</ul>}
          {cta && <Link href={cta.href} className="btn-primary mt-8 min-h-12 !px-6">{cta.label} <Arrow /></Link>}
        </Reveal>
        <Reveal delay={1} className={reverse ? "lg:order-1" : ""}>{visual}</Reveal>
      </div>
    </section>
  );
}

function Background() {
  return (
    <div aria-hidden className="absolute inset-0 -z-10">
      <div className="features-bg absolute inset-0" />
    </div>
  );
}

function Phone({ children, zoom, className = "" }: { children: React.ReactNode; zoom: number; className?: string }) {
  return (
    <div className={`relative drop-shadow-[0_30px_40px_rgba(18,55,42,.22)] ${className}`} style={{ zoom }}>
      {children}
    </div>
  );
}

function Photo({ src, alt, className, pos }: { src: StaticImageData; alt: string; className: string; pos: string }) {
  return (
    <div className={`overflow-hidden rounded-[24px] border-4 border-white shadow-[0_24px_40px_-24px_rgba(18,55,42,.6)] ${className}`}>
      <Image src={src} alt={alt} fill sizes="240px" className="object-cover" style={{ objectPosition: pos }} />
    </div>
  );
}

const Glass = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <div className={`plan-glass rounded-[26px] ${className}`}>{children}</div>
);

function Kicker({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-2.5 font-semibold text-leaf">
      <span className="grid h-10 w-10 place-items-center rounded-2xl border border-white bg-[linear-gradient(135deg,#ffffff,#d6ebc4)] shadow-[0_8px_16px_-10px_rgba(62,142,65,.8),inset_0_1px_0_#fff]">{icon}</span>
      {label}
    </span>
  );
}

function StatusChip({ s, small = false }: { s: Status; small?: boolean }) {
  return <span className={`inline-flex shrink-0 items-center rounded-full font-semibold ring-1 ${STATUS[s].cls} ${small ? "ml-1 px-2 py-0.5 text-[11px] align-middle" : "px-2.5 py-1 text-xs"}`}>{STATUS[s].label}</span>;
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-3 text-spruce">
      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sprout text-leaf"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg></span>
      <span>{children}</span>
    </li>
  );
}

function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ transitionDelay: seen ? `${delay * 100}ms` : "0ms" }}
      className={`transition-[opacity,transform] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none ${seen ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0 motion-reduce:translate-y-0 motion-reduce:opacity-100"} ${className}`}>
      {children}
    </div>
  );
}

/* Icons */
const ic = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const LeafIcon = () => <svg {...ic}><path d="M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14Z" /><path d="M5 19c3-4 6-7 10-9" /></svg>;
const ForkIcon = () => <svg {...ic}><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" /></svg>;
const RunIcon = () => <svg {...ic}><circle cx="14" cy="4.5" r="1.8" /><path d="m6 21 3.5-5.5 3 2.5V22M9.5 15.5 11 10l-3 1-2 3M11 10l3.5 1 2 3.5 3 .5" /></svg>;
const PlateIcon = () => <svg {...ic}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /></svg>;
const ChartIcon = () => <svg {...ic}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
const CheckIcon = () => <svg {...ic}><circle cx="12" cy="12" r="9" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg>;
const UsersIcon = () => <svg {...ic}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
const LinkIcon = () => <svg {...ic}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>;
const Arrow = ({ down = false }: { down?: boolean }) => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={down ? "M12 5v14M6 13l6 6 6-6" : "M5 12h14M13 6l6 6-6 6"} /></svg>;
