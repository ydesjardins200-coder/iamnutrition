"use client";

import Link from "next/link";
import heroPhoto from "@/assets/heroes/professionnels.jpg";
import { CtaBand, PhotoHero, StickyCta } from "../marketing/PhotoHero";
import { Arrow, Bullet, Glass, Kicker, Reveal, StatusChip } from "../marketing/Blocks";
import { ClientFile, FollowUp, HeroDashboard, Laptop, MealPlanMini } from "./ProScreens";

/*
 * Pro portal: phase 2, NOT built yet (/pro shows a placeholder).
 * Already real and shared with the portal: the needs calculation engine (identical to Dominic's Excel)
 * and the database of 1,100+ foods. Everything else is presented as "prévu".
 * CTA: /contact (existing route) — no fake form or fake confirmation.
 */

const STEPS = [
  { n: "01", title: "Évaluation", text: "Comprendre le profil et les objectifs du client.", points: ["Informations générales", "Habitudes alimentaires", "Antécédents et objectifs"], icon: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4" },
  { n: "02", title: "Calcul", text: "Estimer les besoins nutritionnels.", points: ["Calories et macronutriments", "Eau et fibres", "Ajustement selon l'objectif"], icon: "M4 3h16v18H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2" },
  { n: "03", title: "Plan de repas", text: "Construire un plan adapté aux préférences.", points: ["Plan de la semaine", "Plan par équivalences", "Liste d'épicerie"], icon: "M4 3v8a3 3 0 0 0 6 0V3M7 3v18M18 3v18M18 3c-5 4-5 9 0 11" },
  { n: "04", title: "Suivi", text: "Visualiser les progrès et ajuster le plan.", points: ["Révisions régulières", "Questionnaire de suivi", "Ajustements du plan"], icon: "M3 20h18M5 17l5-5 4 3 5-8" },
];

const TOOLS: { title: string; text: string; status: "dispo" | "prevu"; icon: string }[] = [
  { title: "Base de plus de 1 100 aliments", text: "Valeurs du Fichier canadien sur les éléments nutritifs, triées par groupe.", status: "dispo", icon: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" },
  { title: "Calcul des besoins", text: "Le même moteur que l'app, vérifié contre la méthode d'origine.", status: "dispo", icon: "M4 3h16v18H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2" },
  { title: "Index glycémique et équivalences", text: "Tableaux de référence pour bâtir les plans.", status: "prevu", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
  { title: "Questionnaires", text: "Évaluation complète et questionnaire de suivi.", status: "prevu", icon: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4" },
  { title: "Suppléments recommandés", text: "Une sélection par client, ajoutée au dossier.", status: "prevu", icon: "M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7ZM7 10l7 7" },
  { title: "Export PDF", text: "Le plan à remettre au client.", status: "prevu", icon: "M6 2h8l5 5v15H6zM14 2v6h5M9 15h6M9 18h5" },
];

export function ProPage() {
  return (
    <div className="relative isolate overflow-hidden">
      <div aria-hidden className="pro-bg absolute inset-x-0 bottom-0 top-[88svh] -z-10" />
      <StickyCta text="Le portail pro ouvre bientôt." primary={{ href: "/contact", label: "Demander un accès pro" }} />
      <PhotoHero image={heroPhoto} alt="Une professionnelle discute de nutrition avec sa cliente dans une cuisine lumineuse" position="55% 45%"
        kicker="Pour les professionnels" title="Ta méthode." accent="Un espace pour tout gérer."
        text="De l'évaluation au suivi, accompagne chaque client avec un portail complet, simple et intuitif. Le portail ouvre bientôt : réserve ta place."
        primary={{ href: "/contact", label: "Demander un accès pro" }} secondary={{ href: "#suite", label: "Découvrir le portail" }}
        trust={["Le même calcul que la méthode d'origine", "Plus de 1 100 aliments d'ici", "Données protégées (Loi 25)"]} />

      {/* ---------- Portal preview ---------- */}
      <section id="suite" className="mx-auto grid max-w-[1240px] scroll-mt-24 items-center gap-12 px-6 pb-16 pt-20 sm:px-8 lg:grid-cols-[0.8fr_1.2fr] lg:pb-24 lg:pt-28">
        <Reveal>
          <h2 className="font-display text-3xl font-bold leading-[1.08] text-spruce sm:text-[2.6rem]">Un aperçu du portail.</h2>
          <p className="mt-4 max-w-md text-lg text-spruce/75">Tes clients, leurs besoins, leurs plans et leur suivi, au même endroit.</p>
          <ul className="mt-6 space-y-3">
            {["Un dossier par client", "Le même calcul que la méthode d'origine", "Plans de repas flexibles", "Suivi des révisions"].map((b) => <Bullet key={b}>{b}</Bullet>)}
          </ul>
          <Link href="/contact" className="btn-primary mt-8 min-h-12 !px-6">Réserver ma place <Arrow /></Link>
        </Reveal>
        <Reveal delay={1}><Laptop active={1}><HeroDashboard /></Laptop></Reveal>
      </section>

      {/* ---------- Process ---------- */}
      <section id="processus" className="pro-tint relative scroll-mt-24 py-20 lg:py-28">
        <div className="mx-auto max-w-[1240px] px-6 sm:px-8">
          <Reveal className="mx-auto max-w-2xl text-center">
            <h2 className="font-display text-3xl font-bold text-spruce sm:text-[2.6rem]">Un processus simple et efficace</h2>
            <p className="mt-3 text-lg text-spruce/75">De la première rencontre au suivi, chaque étape a sa place dans le portail.</p>
          </Reveal>
          <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.n} className="relative">
                <Reveal delay={i} className="h-full">
                  <Glass className="relative h-full p-5 pt-7">
                    <span className="absolute -top-3.5 left-5 grid h-8 w-8 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#6fc06f,#3e8e41_50%,#1f5a2a)] font-display text-sm font-bold text-white ring-4 ring-white/80">{s.n}</span>
                    <div className="flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-sprout/70 text-spruce"><Svg d={s.icon} /></span>
                      <h3 className="font-display text-xl font-bold text-spruce">{s.title}</h3>
                    </div>
                    <p className="mt-2 text-sm text-spruce/75">{s.text}</p>
                    <ul className="mt-3 space-y-1.5 text-sm text-spruce">{s.points.map((p) => <li key={p} className="flex gap-2"><span className="text-leaf">✓</span>{p}</li>)}</ul>
                  </Glass>
                </Reveal>
                {i < STEPS.length - 1 && <span aria-hidden className="absolute -right-3 top-1/2 z-10 hidden -translate-y-1/2 text-leaf lg:block"><Arrow /></span>}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- Client management ---------- */}
      <Split title="Tout au même endroit." kicker="Gestion des clients" icon="M8 8a3 3 0 1 0 0-.01M2 20v-2a6 6 0 0 1 12 0v2M16 9a2.5 2.5 0 1 0 0-.01M14 15a5 5 0 0 1 8 4v1"
        text="Centralise les informations de tes clients : évaluation, besoins, plan de repas, suivi et notes, dans un seul dossier."
        bullets={["Dossier complet par client", "Historique des évaluations et des révisions", "Objectifs, préférences et notes"]}
        visual={<Laptop active={1}><ClientFile /></Laptop>} hint="Clique sur les onglets du dossier." />

      {/* ---------- Meal plans ---------- */}
      <Split reverse tint title="Des plans simples et flexibles." kicker="Plans de repas" icon="M4 3v8a3 3 0 0 0 6 0V3M7 3v18M18 3v18M18 3c-5 4-5 9 0 11"
        text="Bâtis le plan de la semaine, ou un plan d'une journée par équivalences. Les totaux se comparent aux cibles du client pendant que tu travailles."
        bullets={["Plus de 1 100 aliments de Santé Canada", "Deux méthodes : semaine ou équivalences", "Liste d'épicerie à partir du plan"]}
        visual={<Laptop active={3}><MealPlanMini /></Laptop>} />

      {/* ---------- Follow-up ---------- */}
      <Split title="Des progrès faciles à visualiser." kicker="Suivi et progression" icon="M3 20h18M5 17l5-5 4 3 5-8"
        text="À chaque révision, le client répond au questionnaire de suivi et tu ajustes son plan à partir de ses résultats."
        bullets={["Graphiques de progression", "Poids et mensurations", "Notes et ajustements du plan"]}
        visual={<Laptop active={4}><FollowUp /></Laptop>} />

      <div className="mx-auto max-w-[1240px] px-6 sm:px-8">
        <Reveal><CtaBand title="Tu veux faire partie des premiers?" text="Écris-nous : on te contacte dès l'ouverture du portail."
          primary={{ href: "/contact", label: "Demander un accès pro" }} secondary={{ href: "/fonctionnalites", label: "Voir l'app client" }} /></Reveal>
      </div>

      {/* ---------- Tools ---------- */}
      <section className="pro-tint relative py-20 lg:py-28">
        <div className="mx-auto max-w-[1240px] px-6 sm:px-8">
          <Reveal className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold text-spruce sm:text-[2.6rem]">Des outils pour ta pratique.</h2>
            <p className="mt-3 text-lg text-spruce/75">Deux sont déjà en place dans l&apos;app. Les autres arrivent avec le portail.</p>
          </Reveal>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TOOLS.map((t, i) => (
              <li key={t.title}>
                <Reveal delay={i % 3} className="h-full">
                  <Glass className="flex h-full gap-4 p-5">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sprout/70 text-spruce"><Svg d={t.icon} /></span>
                    <div>
                      <h3 className="font-semibold text-spruce">{t.title}</h3>
                      <p className="mt-1 text-sm text-spruce/70">{t.text}</p>
                      <div className="mt-2.5"><StatusChip s={t.status} /></div>
                    </div>
                  </Glass>
                </Reveal>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="mx-auto max-w-[1240px] px-6 pb-8 pt-20 sm:px-8 lg:pt-28">
        <Reveal>
          <div className="flex flex-col items-start gap-6 overflow-hidden rounded-[32px] bg-[radial-gradient(circle_at_85%_15%,#2f6e48,#12372a_55%,#0b2419)] p-8 text-white shadow-[0_40px_80px_-40px_rgba(6,24,17,.8)] sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold sm:text-[2.6rem]">Le portail pro ouvre bientôt.</h2>
              <p className="mt-3 max-w-xl text-sprout/85">Écris-nous pour faire partie des premiers professionnels à l&apos;utiliser.</p>
            </div>
            <Link href="/contact" className="btn-light min-h-12 shrink-0 !px-7">Demander un accès pro <Arrow /></Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

function Split({ title, kicker, icon, text, bullets, visual, reverse = false, tint = false, hint }: {
  title: string; kicker: string; icon: string; text: string; bullets: string[]; visual: React.ReactNode; reverse?: boolean; tint?: boolean; hint?: string;
}) {
  return (
    <section className={`relative ${tint ? "pro-tint" : ""}`}>
      <div className={`mx-auto grid max-w-[1240px] items-center gap-12 px-6 py-20 sm:px-8 lg:gap-14 lg:py-28 ${reverse ? "lg:grid-cols-[1.2fr_0.8fr]" : "lg:grid-cols-[0.8fr_1.2fr]"}`}>
        <Reveal className={reverse ? "lg:order-2" : ""}>
          <div className="flex flex-wrap items-center gap-3"><Kicker icon={<Svg d={icon} />} label={kicker} /><StatusChip s="prevu" /></div>
          <h2 className="mt-4 font-display text-3xl font-bold leading-[1.08] text-spruce sm:text-[2.6rem]">{title}</h2>
          <p className="mt-4 max-w-md text-lg text-spruce/75">{text}</p>
          <ul className="mt-6 space-y-3">{bullets.map((b) => <Bullet key={b}>{b}</Bullet>)}</ul>
          {hint && <p className="mt-5 text-sm text-spruce/60">{hint}</p>}
        </Reveal>
        <Reveal delay={1} className={reverse ? "lg:order-1" : ""}>{visual}</Reveal>
      </div>
    </section>
  );
}

const Svg = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);
