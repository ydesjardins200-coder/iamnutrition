"use client";

import { motion } from "motion/react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useState } from "react";
import bol from "@/assets/heroes/fonc-bol.jpg";
import legumes from "@/assets/heroes/fonc-legumes.jpg";
import suivi from "@/assets/heroes/fonc-suivi.jpg";
import { compute, feetInchesToCm, lbToKg } from "@/lib/engine";
import { CtaBand, StickyCta } from "../marketing/PhotoHero";
import { Arrow, Bullet, Glass, Kicker, Reveal, StatusChip, type Status } from "../marketing/Blocks";
import { MacroOrbit } from "../hero/MacroOrbit";
import { nf0, usePrefersReducedMotion } from "../hero/shared";
import { ExerciseScreen, HabitsScreen, LogScreen, PlanScreen, ProgressScreen } from "../phone/PocketScreens";
import { JournalDemo } from "./JournalDemo";

/* ------------------------------------------------------------------ */
/* /fonctionnalites V2. Goal: try the product, then the free calculator.
/* Availability confirmed in the code (2026-10-21):
/*   Disponible: needs calculation, food search + totals, exercise expenditure.
/*   Also available since 2026-10-24: daily journal, weight tracking, habits, meal plans (Premium).
/*   Since 2026-10-26: barcode scan, own foods and recipes, plan templates (Premium), reminders, weekly recap.
/*   À venir: favorites, community, integrations.
/* ------------------------------------------------------------------ */

const EXAMPLE = compute({ age: 34, sex: "F", weightKg: lbToKg(140), heightCm: feetInchesToCm(5, 6), activityLevel: "Active" });

const STRIP: { label: string; href: string; status: Status; d: string }[] = [
  { label: "Calcul nutritionnel", href: "#nutrition", status: "dispo", d: "M4 3h16v18H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2" },
  { label: "Journal alimentaire", href: "#journal", status: "dispo", d: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" },
  { label: "Plans de repas", href: "#plans", status: "dispo", d: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z" },
  { label: "Suivi et progrès", href: "#suivi", status: "dispo", d: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
  { label: "Activité physique", href: "#suivi", status: "dispo", d: "M14 4.5a1.8 1.8 0 1 0 0 .01M6 21l3.5-5.5 3 2.5V22M9.5 15.5 11 10l-3 1-2 3M11 10l3.5 1 2 3.5 3 .5" },
  { label: "Intégrations", href: "#plus", status: "venir", d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" },
];

export function FeaturesPage() {
  const reduced = usePrefersReducedMotion();
  const item = (i: number) => ({
    initial: reduced ? false : { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, delay: 0.1 + i * 0.08, ease: [0.2, 0.8, 0.2, 1] as const },
  });

  return (
    <div className="relative isolate overflow-hidden">
      <Background />
      <StickyCta text="Tes besoins en 2 minutes, gratuitement." primary={{ href: "/calculateur", label: "Calculer mes besoins" }} secondary={{ href: "/tarifs", label: "Voir les tarifs" }} />

      {/* ---------------- Hero (light, 2 phones) ---------------- */}
      <section className="relative mx-auto grid max-w-[1240px] items-center gap-10 px-6 pb-10 pt-10 sm:px-8 md:grid-cols-[1fr_0.95fr] md:gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-16 lg:pt-16">
        <div>
          <motion.p {...item(0)} className="text-sm font-semibold text-leaf">Tout dans une seule application</motion.p>
          <motion.h1 {...item(1)} className="mt-3 font-display text-[2.6rem] font-extrabold leading-[1.02] text-spruce sm:text-6xl md:text-[2.75rem] lg:text-6xl xl:text-[4.2rem]">
            Mange mieux. <span className="block">Vis mieux.</span><span className="block text-leaf">À ton rythme.</span>
          </motion.h1>
          <motion.p {...item(2)} className="mt-5 max-w-lg text-lg text-spruce/80">Des outils simples pour connaître tes besoins, noter ce que tu manges et suivre tes progrès. Essaie les écrans : ils sont interactifs.</motion.p>
          <motion.div {...item(3)} className="mt-8 flex flex-wrap items-center gap-4">
            <Link href="/calculateur" className="btn-primary min-h-12 !px-6 text-base shadow-[0_14px_30px_-12px_rgba(62,142,65,.8)]">Calculer mes besoins gratuitement <Arrow /></Link>
            <a href="#journal" className="inline-flex min-h-12 items-center font-semibold text-spruce underline-offset-4 hover:underline">Essayer le journal</a>
          </motion.div>
          <motion.ul {...item(4)} className="mt-10 flex flex-wrap gap-x-7 gap-y-3 text-sm text-spruce">
            {[["Sans jugement", "M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14ZM5 19c3-4 6-7 10-9"], ["Basé sur la science", "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"], ["Accessible partout", "M7 2.5h10v19H7zM11 18.5h2"]].map(([t, d]) => (
              <li key={t} className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-2xl border border-white bg-white/80 text-leaf shadow-[0_8px_16px_-12px_rgba(18,55,42,.6)]"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg></span>{t}
              </li>
            ))}
          </motion.ul>
        </div>
        <motion.div initial={reduced ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
          className="relative mx-auto flex h-[470px] w-full max-w-[520px] justify-center sm:h-[520px] md:h-[460px] lg:h-[520px]">
          <span aria-hidden className="absolute bottom-6 left-1/2 h-[380px] w-[380px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(214,235,196,.9),rgba(214,235,196,0)_70%)]" />
          <Phone className="hero-bob absolute left-[6%] top-0 z-10 -rotate-[4deg]" zoom={0.8}><LogScreen /></Phone>
          <Phone className="absolute right-[2%] top-16 hidden rotate-[5deg] sm:block" zoom={0.7}><PlanScreen /></Phone>
        </motion.div>
      </section>

      {/* ---------------- 6 capabilities strip ---------------- */}
      <nav aria-label="Fonctionnalités" className="mx-auto max-w-[1240px] px-6 sm:px-8">
        <ul className="plan-glass grid grid-cols-2 gap-1 rounded-[26px] p-3 sm:grid-cols-3 lg:grid-cols-6">
          {STRIP.map((x) => (
            <li key={x.label}>
              <a href={x.href} className="group flex h-full flex-col items-center gap-2 rounded-2xl px-2 py-4 text-center transition hover:bg-white/80 focus-visible:outline-2 focus-visible:outline-leaf">
                <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sprout/70 text-spruce transition group-hover:bg-leaf group-hover:text-white"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={x.d} /></svg></span>
                <span className="text-sm font-semibold text-spruce">{x.label}</span>
                {x.status !== "dispo" && <StatusChip s={x.status} small />}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* ---------------- Nutrition (calculation) ---------------- */}
      <Feature id="nutrition" status="dispo" icon={<LeafIcon />} kicker="Calcul nutritionnel" title="Tes besoins, calculés pour toi."
        text="Calories, protéines, glucides, lipides, eau et fibres selon ton profil, ton activité et ton objectif."
        bullets={["Équation de Mifflin-St Jeor", "Fourchettes de macros reconnues", "Cible ajustée à ton objectif"]}
        cta={{ href: "/calculateur", label: "Calculer mes besoins" }}
        visual={
          <Glass className="mx-auto w-full max-w-[420px] p-6">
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
            <p className="mt-4 text-xs text-spruce/60">Exemple : femme, 34 ans, 140 lb, 5 pi 6 po, active. Calculé par le moteur de l&apos;app.</p>
          </Glass>
        } />

      {/* ---------------- Food journal (interactive demo) ---------------- */}
      <Feature reverse tint id="journal" status="dispo" icon={<ForkIcon />} kicker="Journal alimentaire" title="Note tes repas en quelques secondes."
        text="Cherche un aliment, ajoute-le : les calories et les macros de ton repas se mettent à jour. Essaie dans le téléphone."
        bullets={["Plus de 1 100 aliments de Santé Canada, recherche sans accents", "Scan du code-barres des produits emballés", "Tes propres aliments et recettes, valeurs par portion", "Copie d'un repas ou de la journée d'hier en un geste"]}
        later={["Favoris : à venir"]}
        visual={
          <div className="relative mx-auto flex w-full max-w-[540px] justify-center">
            <Photo src={bol} alt="Bol de saumon, quinoa et légumes vu de haut" className="absolute -right-4 top-10 hidden h-64 w-64 rounded-full sm:block" pos="50% 50%" />
            <Phone zoom={0.92} className="relative z-10"><JournalDemo /></Phone>
          </div>
        } />

      {/* ---------------- Meal plans ---------------- */}
      <Feature id="plans" status="dispo" statusNote="Inclus avec Premium" icon={<PlateIcon />} kicker="Plans de repas" title="Des repas adaptés à tes objectifs."
        text="Un plan pour la journée ou la semaine qui respecte tes cibles, avec ta liste d'épicerie prête à cocher. Touche les jours et l'onglet Épicerie."
        bullets={["Repas construits selon tes macros", "Plans types préparés par I AM NUTRITION, ajustés à tes cibles", "Vue jour ou semaine", "Liste d'épicerie à partir du plan"]}
        cta={{ href: "/tarifs", label: "Voir Premium", ghost: true }}
        visual={
          <div className="relative mx-auto flex w-full max-w-[540px] justify-center">
            <Photo src={legumes} alt="Légumes et fruits verts frais" className="absolute -left-4 bottom-6 hidden h-52 w-60 sm:block" pos="50% 50%" />
            <Phone zoom={0.92} className="relative z-10"><PlanScreen /></Phone>
          </div>
        } />

      <div className="mx-auto max-w-[1240px] px-6 sm:px-8">
        <Reveal><CtaBand title="Commence par tes besoins." text="Calories, protéines, glucides, lipides, eau et fibres : gratuit, sans compte."
          primary={{ href: "/calculateur", label: "Calculer mes besoins" }} secondary={{ href: "/inscription", label: "Créer un compte" }} /></Reveal>
      </div>

      {/* ---------------- Tracking (tabs) ---------------- */}
      <TrackingSection />

      {/* ---------------- Community & integrations ---------------- */}
      <section id="plus" className="relative mx-auto grid max-w-[1240px] scroll-mt-24 gap-5 px-6 pb-20 sm:px-8 md:grid-cols-2 lg:pb-28">
        <Reveal>
          <Glass className="h-full p-7">
            <div className="flex items-start justify-between gap-3"><Kicker icon={<UsersIcon />} label="Communauté" /><StatusChip s="venir" /></div>
            <h3 className="mt-3 font-display text-2xl font-bold text-spruce">Avancer, ensemble.</h3>
            <p className="mt-2 text-spruce/75">Partage tes réussites et relève des défis avec d&apos;autres membres. Tu choisiras ce qui est public.</p>
          </Glass>
        </Reveal>
        <Reveal delay={1}>
          <Glass className="h-full p-7">
            <div className="flex items-start justify-between gap-3"><Kicker icon={<LinkIcon />} label="Intégrations" /><StatusChip s="venir" /></div>
            <h3 className="mt-3 font-display text-2xl font-bold text-spruce">Tes appareils, synchronisés.</h3>
            <ul className="mt-4 grid grid-cols-4 gap-2">
              {["Garmin", "Fitbit", "Strava", "Oura"].map((n) => <li key={n} className="rounded-xl border border-white bg-white/80 px-2 py-2.5 text-center text-sm font-semibold text-spruce">{n}</li>)}
            </ul>
            <p className="mt-3 text-sm text-spruce/65">Apple Santé n&apos;est pas accessible à partir d&apos;une application web.</p>
          </Glass>
        </Reveal>
      </section>

      {/* ---------------- Final CTA ---------------- */}
      <section className="relative mx-auto max-w-[1240px] px-6 pb-8 sm:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-[32px] bg-[radial-gradient(circle_at_85%_15%,#2f6e48,#12372a_55%,#0b2419)] px-7 py-12 text-center text-white shadow-[0_40px_80px_-40px_rgba(6,24,17,.8)] sm:px-12 sm:py-16">
            <h2 className="mx-auto max-w-2xl font-display text-3xl font-bold leading-tight sm:text-5xl">Commence par connaître tes besoins.</h2>
            <p className="mx-auto mt-4 max-w-lg text-sprout/85">Deux minutes, gratuit, sans compte.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/calculateur" className="btn-light min-h-12 !px-7 text-base">Calculer mes besoins gratuitement <Arrow /></Link>
              <Link href="/tarifs" className="inline-flex min-h-12 items-center rounded-full px-6 font-semibold text-white ring-1 ring-white/40 hover:bg-white/10">Voir les forfaits</Link>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

const TABS = [
  { id: "poids", label: "Poids", status: "dispo" as Status, Screen: ProgressScreen, text: "Ta courbe de poids et ta tendance sur 4 ou 12 semaines." },
  { id: "activite", label: "Activité", status: "dispo" as Status, Screen: ExerciseScreen, text: "Tes activités de la journée et la dépense estimée selon ton poids." },
  { id: "habitudes", label: "Habitudes", status: "dispo" as Status, Screen: HabitsScreen, text: "Eau, pas, protéines, légumes et sommeil : coche et garde ta série." },
];

function TrackingSection() {
  const [tab, setTab] = useState(0);
  const T = TABS[tab];
  return (
    <section id="suivi" className="relative scroll-mt-24">
      <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-6 py-20 sm:px-8 lg:grid-cols-[1.08fr_1fr] lg:gap-16 lg:py-28">
        <Reveal className="relative mx-auto flex w-full max-w-[560px] justify-center">
          <Photo src={suivi} alt="Femme assise au bord d'un lac de montagne" className="absolute inset-y-6 -left-2 hidden w-[62%] sm:block" pos="40% 50%" />
          <Phone zoom={0.92} className="relative z-10 sm:ml-[34%]"><div key={T.id} className="fx-fade"><T.Screen /></div></Phone>
        </Reveal>
        <Reveal delay={1}>
          <Kicker icon={<ChartIcon />} label="Suivi et progression" />
          <h2 className="mt-4 max-w-lg font-display text-3xl font-bold leading-[1.08] text-spruce sm:text-[2.6rem]">Visualise tes progrès. Reste motivé.</h2>
          <p className="mt-4 max-w-md text-lg text-spruce/75">Poids, activité et habitudes : trois vues simples pour voir l&apos;effet de tes efforts. Données d&apos;exemple.</p>
          <div role="tablist" aria-label="Vues de suivi" className="mt-6 inline-grid grid-cols-3 gap-1 rounded-2xl bg-spruce/[0.06] p-1">
            {TABS.map((t, i) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}
                className={`min-h-11 rounded-xl px-4 text-sm font-semibold transition ${tab === i ? "bg-spruce text-white shadow" : "text-spruce/70 hover:text-spruce"}`}>{t.label}</button>
            ))}
          </div>
          <div role="tabpanel" className="mt-4 flex items-start gap-3"><p className="text-spruce/80">{T.text}</p><StatusChip s={T.status} /></div>
          <Link href="/inscription" className="btn-ghost mt-8 min-h-12 border-white bg-white/80 !px-6">Créer mon compte gratuit <Arrow /></Link>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------ Blocks ------------------------------ */

function Feature({ id, reverse = false, tint = false, status, statusNote, icon, kicker, title, text, bullets, later, cta, visual }: {
  id: string; reverse?: boolean; tint?: boolean; status: Status; statusNote?: string; icon: React.ReactNode; kicker: string; title: string; text: string;
  bullets: string[]; later?: string[]; cta?: { href: string; label: string; ghost?: boolean }; visual: React.ReactNode;
}) {
  return (
    <section id={id} className={`relative scroll-mt-24 ${tint ? "bg-white/45" : ""}`}>
      <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-6 py-20 sm:px-8 lg:grid-cols-[1fr_1.08fr] lg:gap-16 lg:py-28">
        <Reveal className={reverse ? "lg:order-2" : ""}>
          <div className="flex flex-wrap items-center gap-3"><Kicker icon={icon} label={kicker} /><StatusChip s={status} />{statusNote && <span className="text-sm text-spruce/65">{statusNote}</span>}</div>
          <h2 className="mt-4 max-w-lg font-display text-3xl font-bold leading-[1.08] text-spruce sm:text-[2.6rem]">{title}</h2>
          <p className="mt-4 max-w-md text-lg text-spruce/75">{text}</p>
          <ul className="mt-6 space-y-3">{bullets.map((b) => <Bullet key={b}>{b}</Bullet>)}</ul>
          {later && <ul className="mt-4 space-y-1.5">{later.map((l) => <li key={l} className="flex items-center gap-2 text-sm text-spruce/65"><span className="h-1.5 w-1.5 rounded-full bg-[#e9a23b]" />{l}</li>)}</ul>}
          {cta && <Link href={cta.href} className={`${cta.ghost ? "btn-ghost border-white bg-white/80" : "btn-primary"} mt-8 min-h-12 !px-6`}>{cta.label} <Arrow /></Link>}
        </Reveal>
        <Reveal delay={1} className={reverse ? "lg:order-1" : ""}>{visual}</Reveal>
      </div>
    </section>
  );
}

function Background() {
  return (
    <div aria-hidden className="absolute inset-0 -z-10">
      <div className="features-v2 absolute inset-0" />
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

/* Icons */
const ic = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const LeafIcon = () => <svg {...ic}><path d="M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14Z" /><path d="M5 19c3-4 6-7 10-9" /></svg>;
const ForkIcon = () => <svg {...ic}><path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" /></svg>;
const PlateIcon = () => <svg {...ic}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /></svg>;
const ChartIcon = () => <svg {...ic}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
const UsersIcon = () => <svg {...ic}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
const LinkIcon = () => <svg {...ic}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>;
