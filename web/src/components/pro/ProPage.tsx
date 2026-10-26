"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useRef, useState } from "react";
import { StickyCta } from "../marketing/PhotoHero";
import { Arrow, Bullet, Glass, Reveal, StatusChip } from "../marketing/Blocks";
import { usePrefersReducedMotion } from "../hero/shared";
import { PlanScreen } from "../phone/PocketScreens";
import { ProAccessForm } from "./ProAccessForm";
import { ClientFile, FollowUp, HeroDashboard, Laptop, MealPlanMini } from "./ProScreens";

/*
 * /professionnels V2. Goal: qualified pro access requests (form #acces → POST /api/pro/access-requests).
 * Pro portal: phase 2, NOT built yet. Real today: the needs calculation engine (identical to Dominic's
 * Excel) and the database of 1,100+ foods. Since 2026-10-24 the portal itself is live (access granted by the admin):
 * client files, Excel questionnaires, meal plans per client, PDF export. Sharing with the client app (consent) and reference tables: live since 2026-10-24.
 * No time savings, dates or client results promised.
 */

const STEPS = [
  { n: "01", title: "Évaluation", text: "Questionnaire d'évaluation et objectifs du client.", nav: 2, icon: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4" },
  { n: "02", title: "Calcul", text: "Calories, macros, eau et fibres selon le profil.", nav: 1, icon: "M4 3h16v18H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2" },
  { n: "03", title: "Plan de repas", text: "Plan de la semaine et liste d'épicerie.", nav: 3, icon: "M4 3v8a3 3 0 0 0 6 0V3M7 3v18M18 3v18M18 3c-5 4-5 9 0 11" },
  { n: "04", title: "Suivi", text: "Graphiques, notes et ajustements du plan.", nav: 4, icon: "M3 20h18M5 17l5-5 4 3 5-8" },
];

const TOOLS: { title: string; text: string; status: "dispo" | "prevu"; icon: string }[] = [
  { title: "Base de plus de 1 100 aliments", text: "Valeurs du Fichier canadien sur les éléments nutritifs, triées par groupe.", status: "dispo", icon: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" },
  { title: "Calcul des besoins", text: "Le même moteur que l'app, vérifié contre la méthode d'origine.", status: "dispo", icon: "M4 3h16v18H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2" },
  { title: "Index glycémique et équivalences", text: "Index glycémique, mesures de cuisine, substituts de protéines et apports recommandés.", status: "dispo", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
  { title: "Questionnaires", text: "Habitudes alimentaires et révision, les questions de ta méthode.", status: "dispo", icon: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4" },
  { title: "Suppléments recommandés", text: "Une sélection par client, visible dans son app.", status: "dispo", icon: "M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7ZM7 10l7 7" },
  { title: "Export PDF", text: "Le plan et la liste d'épicerie à remettre au client.", status: "dispo", icon: "M6 2h8l5 5v15H6zM14 2v6h5M9 15h6M9 18h5" },
];

const FAQ = [
  ["Comment obtenir l'accès?", "Remplis le formulaire avec le courriel de ton compte I AM NUTRITION (crée-le au besoin). On vérifie ta demande, on active ton accès et tu reçois un courriel de confirmation."],
  ["Qui peut demander un accès?", "Les professionnels qui accompagnent des clients en nutrition ou en activité physique : nutritionnistes, kinésiologues, entraîneurs, naturopathes et autres intervenants."],
  ["Le calcul est-il le même que dans l'app?", "Oui. Le portail utilise le même moteur de calcul que l'app, vérifié contre la méthode d'origine."],
  ["Combien coûtera le portail?", "Le prix n'est pas encore fixé. Faire une demande ne t'engage à rien."],
  ["Que faites-vous de mes renseignements?", "Ton nom, ton courriel et ton type de pratique servent seulement à te contacter au sujet du portail. Tu peux demander leur suppression en tout temps."],
] as const;

export function ProPage() {
  const reduced = usePrefersReducedMotion();
  const item = (i: number) => ({
    initial: reduced ? false : { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, delay: 0.1 + i * 0.08, ease: [0.2, 0.8, 0.2, 1] as const },
  });

  return (
    <div className="relative isolate overflow-hidden">
      <div aria-hidden className="features-v2 absolute inset-0 -z-10" />
      <StickyCta text="Le portail pro est ouvert sur demande." primary={{ href: "#acces", label: "Demander un accès pro" }} />

      {/* ---------------- Hero ---------------- */}
      <section className="relative mx-auto grid max-w-[1320px] items-center gap-10 px-6 pb-14 pt-10 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:pb-20 lg:pt-16">
        <div>
          <motion.p {...item(0)} className="text-sm font-semibold uppercase tracking-[0.12em] text-leaf">Pour les professionnels</motion.p>
          <motion.h1 {...item(1)} className="mt-3 font-display text-[2.5rem] font-extrabold leading-[1.03] text-spruce sm:text-[3.4rem] xl:text-[3.9rem]">
            Un outil complet pour mieux accompagner tes clients.
          </motion.h1>
          <motion.p {...item(2)} className="mt-5 max-w-lg text-lg text-spruce/80">Dossiers, évaluation, calcul des besoins, plans de repas et suivi, dans un portail pensé pour les professionnels. Le portail est ouvert sur demande : on active ton accès après vérification.</motion.p>
          <motion.div {...item(3)} className="mt-6"><StatusChip s="dispo" /></motion.div>
          <motion.div {...item(4)} className="mt-6 flex flex-wrap items-center gap-4">
            <a href="#acces" className="btn-primary min-h-12 !px-6 text-base shadow-[0_14px_30px_-12px_rgba(62,142,65,.8)]">Demander un accès pro <Arrow /></a>
            <a href="#parcours" className="inline-flex min-h-12 items-center font-semibold text-spruce underline-offset-4 hover:underline">Voir l&apos;aperçu du portail</a>
          </motion.div>
          <motion.ul {...item(5)} className="mt-9 grid max-w-lg grid-cols-3 gap-3 text-center text-[13px] leading-snug text-spruce">
            {[["Même calcul que la méthode d'origine", "M4 3h16v18H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2"], ["1 100+ aliments de Santé Canada", "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"], ["Pensé pour la Loi 25", "M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"]].map(([t, d]) => (
              <li key={t} className="flex flex-col items-center gap-2">
                <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white bg-white/80 text-leaf shadow-[0_8px_16px_-12px_rgba(18,55,42,.6)]"><Svg d={d} /></span>{t}
              </li>
            ))}
          </motion.ul>
        </div>
        <motion.div initial={reduced ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, delay: 0.3, ease: [0.2, 0.8, 0.2, 1] }}>
          <Laptop active={1}><HeroDashboard /></Laptop>
        </motion.div>
      </section>

      {/* ---------------- Journey + central demo ---------------- */}
      <Journey />

      {/* ---------------- Pro + client ---------------- */}
      <section className="relative mx-auto grid max-w-[1240px] items-center gap-12 px-6 py-20 sm:px-8 lg:grid-cols-[0.85fr_1.15fr] lg:py-28">
        <Reveal>
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-leaf">Une expérience connectée</p>
          <h2 className="mt-3 font-display text-3xl font-bold leading-[1.08] text-spruce sm:text-[2.6rem]">Toi et tes clients, sur la même plateforme.</h2>
          <p className="mt-4 max-w-md text-lg text-spruce/75">Tu bâtis le plan dans le portail; ton client le retrouve dans l&apos;app I AM NUTRITION. Avec son consentement, tu suis son journal, ses pesées et ses habitudes.</p>
          <div className="mt-4"><StatusChip s="dispo" /></div>
          <ul className="mt-6 space-y-3">
            {["Dossier complet par client", "Plan de repas partagé avec l'app", "Journal du client, avec son consentement", "Accès sécurisé, réservé aux professionnels"].map((b) => <Bullet key={b}>{b}</Bullet>)}
          </ul>
          <a href="#acces" className="btn-primary mt-8 min-h-12 !px-6">Demander un accès pro <Arrow /></a>
        </Reveal>
        <Reveal delay={1} className="relative pb-10 sm:pb-0 sm:pr-20">
          <Laptop active={4}><FollowUp /></Laptop>
          <div className="absolute -bottom-2 right-0 hidden drop-shadow-[0_30px_40px_rgba(18,55,42,.25)] sm:block" style={{ zoom: 0.62 }}>
            <PlanScreen />
          </div>
        </Reveal>
      </section>

      {/* ---------------- Tools ---------------- */}
      <section className="relative mx-auto max-w-[1240px] px-6 pb-20 sm:px-8 lg:pb-28">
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
      </section>

      {/* ---------------- Form + FAQ ---------------- */}
      <section id="acces" className="relative mx-auto grid max-w-[1240px] scroll-mt-24 gap-10 px-6 pb-20 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:pb-28">
        <Reveal>
          <div className="overflow-hidden rounded-[32px] bg-[radial-gradient(circle_at_85%_10%,#2f6e48,#12372a_55%,#0b2419)] p-1.5 shadow-[0_40px_80px_-40px_rgba(6,24,17,.8)]">
            <div className="px-6 pb-5 pt-7 text-white sm:px-8">
              <h2 className="font-display text-3xl font-bold sm:text-[2.4rem]">Demande ton accès pro.</h2>
              <p className="mt-2 max-w-md text-sprout/85">Trois champs, aucun engagement. Utilise le courriel de ton compte : on t&apos;écrit dès que ton accès est activé.</p>
            </div>
            <div className="rounded-[26px] bg-paper p-6 sm:p-8"><ProAccessForm /></div>
          </div>
        </Reveal>
        <Reveal delay={1}>
          <h2 className="font-display text-2xl font-bold text-spruce sm:text-3xl">Questions fréquentes</h2>
          <div className="mt-5 divide-y divide-spruce/10 rounded-[22px] bg-white/70 px-5 ring-1 ring-white">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-semibold text-spruce [&::-webkit-details-marker]:hidden">
                  {q}<span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-sprout text-leaf transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-2 text-spruce/75">{a}</p>
              </details>
            ))}
          </div>
          <p className="mt-5 text-sm text-spruce/65">Tu cherches l&apos;app pour toi-même? <Link href="/fonctionnalites" className="font-semibold text-spruce underline">Voir les fonctionnalités</Link> ou <Link href="/calculateur" className="font-semibold text-spruce underline">calculer tes besoins</Link>.</p>
        </Reveal>
      </section>
    </div>
  );
}

function Journey() {
  const [step, setStep] = useState(0);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const S = STEPS[step];
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const next = e.key === "ArrowRight" ? (i + 1) % STEPS.length : e.key === "ArrowLeft" ? (i + STEPS.length - 1) % STEPS.length : e.key === "Home" ? 0 : e.key === "End" ? STEPS.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault(); setStep(next); refs.current[next]?.focus();
  };
  return (
    <section id="parcours" className="relative scroll-mt-24 bg-white/45 py-20 lg:py-28">
      <div className="mx-auto max-w-[1240px] px-6 sm:px-8">
        <Reveal className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-leaf">Un parcours simple</p>
          <h2 className="mt-3 font-display text-3xl font-bold leading-[1.08] text-spruce sm:text-[2.6rem]">Tout ce qu&apos;il te faut, au même endroit.</h2>
          <p className="mt-4 text-lg text-spruce/75">De l&apos;évaluation au suivi, chaque étape a sa place dans le portail. Choisis une étape pour la voir.</p>
        </Reveal>
        <div role="tablist" aria-label="Étapes du parcours" className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {STEPS.map((s, i) => {
            const on = i === step;
            return (
              <button key={s.n} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" id={`step-${s.n}`} aria-selected={on} aria-controls="parcours-panel" tabIndex={on ? 0 : -1}
                onClick={() => setStep(i)} onKeyDown={(e) => onKey(e, i)}
                className={`relative flex flex-col items-start gap-2 rounded-[22px] p-4 text-left transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf sm:p-5 ${on ? "bg-spruce text-white shadow-[0_20px_40px_-24px_rgba(18,55,42,.9)]" : "plan-glass text-spruce hover:-translate-y-0.5"}`}>
                <span className={`grid h-9 w-9 place-items-center rounded-full font-display text-sm font-bold ${on ? "bg-leaf-dark text-white" : "bg-sprout text-spruce"}`}>{s.n}</span>
                <span className="font-display text-lg font-bold">{s.title}</span>
                <span className={`text-sm ${on ? "text-sprout/85" : "text-spruce/70"}`}>{s.text}</span>
              </button>
            );
          })}
        </div>
        <div id="parcours-panel" role="tabpanel" aria-labelledby={`step-${S.n}`} className="mt-10">
          <div key={step} className="fx-rise">
            <Laptop active={S.nav}>
              {step === 0 && <ClientFile initial={1} />}
              {step === 1 && <ClientFile initial={0} />}
              {step === 2 && <MealPlanMini />}
              {step === 3 && <FollowUp />}
            </Laptop>
          </div>
        </div>
      </div>
    </section>
  );
}

const Svg = ({ d }: { d: string }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);
