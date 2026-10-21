"use client";

import Link from "next/link";
import heroPhoto from "@/assets/heroes/tarifs.jpg";
import { PLANS } from "@/lib/format";
import { CtaBand, PhotoHero, StickyCta } from "../marketing/PhotoHero";
import { useId, useState } from "react";
import { PlanCards } from "../PlanCards";
import { PremiumPanel } from "../PricingSection";
import { Arrow, Bullet, Glass, Reveal, StatusChip } from "../marketing/Blocks";
import { ProgressScreen } from "../phone/PocketScreens";

/**
 * /tarifs: 4 plans (real data PLANS + Stripe checkout via PlanCards), Premium benefits,
 * why Premium (honest status: features in development), FAQ based on the
 * conditions of use and the real billing (Stripe Checkout + Abonnement portal).
 */
const FAQ = [
  { q: "Est-ce que je peux annuler mon abonnement?", a: "Oui, en tout temps, à partir de la page Abonnement de ton compte. Ton accès Premium reste actif jusqu'à la fin de la période déjà payée." },
  { q: "Que paie-t-on pour 6 mois ou 12 mois?", a: "Le prix affiché est le total de la période : 49,99 $ pour 6 mois (environ 8,33 $ par mois) ou 79,99 $ pour 12 mois (environ 6,66 $ par mois), taxes en sus. Le forfait 1 mois coûte 9,99 $ par mois." },
  { q: "Est-ce que l'abonnement se renouvelle?", a: "Oui, il se renouvelle automatiquement à la fin de chaque période, au prix alors en vigueur. Nous t'avisons de tout changement de prix à l'avance." },
  { q: "Comment se fait le paiement?", a: "Par carte, sur la page de paiement sécurisée de Stripe. Nous ne conservons pas tes numéros de carte." },
  { q: "Est-ce que je peux changer de forfait?", a: "Tu gères ton abonnement à partir de la page Abonnement, qui ouvre le portail sécurisé de Stripe. Tu peux aussi annuler, puis choisir un autre forfait à la fin de ta période." },
  { q: "Qu'arrive-t-il à mes données?", a: "Tes données sont chiffrées, ne sont jamais vendues et servent seulement à calculer tes recommandations. Tu peux les consulter, les corriger ou supprimer ton compte en tout temps." },
];

export function TarifsPage({ notice }: { notice?: React.ReactNode }) {
  return (
    <div className="relative isolate overflow-hidden">
      <div aria-hidden className="pricing-bg absolute inset-x-0 bottom-0 top-[88svh] -z-10" />
      <StickyCta text="Gratuit pour commencer." primary={{ href: "/inscription", label: "Commencer gratuitement" }} secondary={{ href: "#forfaits", label: "Voir les forfaits" }} />

      <PhotoHero image={heroPhoto} alt="Repas santé et téléphone sur une table de café" position="40% 50%"
        kicker="Tarifs" title="Un plan qui évolue" accent="avec toi."
        text="Commence gratuitement. Passe à Premium quand tu veux : un seul Premium, trois durées, annulable en tout temps."
        primary={{ href: "/inscription", label: "Commencer gratuitement" }} secondary={{ href: "#forfaits", label: "Voir les forfaits" }}
        trust={["Gratuit pour commencer", "Annulable en tout temps", "Paiement sécurisé par Stripe"]}
        aside={<PriceTeaser />} />
      {notice && <div className="mx-auto max-w-[1240px] px-6 pt-6 sm:px-8">{notice}</div>}

      {/* ---------- 4 plans ---------- */}
      <section id="forfaits" aria-label="Forfaits" className="mx-auto max-w-[1240px] scroll-mt-24 px-6 pt-16 sm:px-8 lg:pt-20">
        <Reveal className="mb-10 max-w-2xl"><h2 className="font-display text-3xl font-bold text-spruce sm:text-[2.6rem]">Choisis ton forfait.</h2><p className="mt-3 text-lg text-spruce/75">Les 3 forfaits Premium donnent accès aux mêmes fonctions : seule la durée change.</p></Reveal>
        <Reveal><PlanCards withFree glass /></Reveal>
        <Reveal delay={1} className="mt-6"><PremiumPanel /></Reveal>
      </section>

      {/* ---------- Why Premium ---------- */}
      <section className="mx-auto grid max-w-[1240px] items-center gap-12 px-6 py-20 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:py-28">
        <Reveal>
          <h2 className="font-display text-3xl font-bold leading-[1.08] text-spruce sm:text-[2.6rem]">Pourquoi passer à Premium?</h2>
          <p className="mt-4 max-w-lg text-lg text-spruce/75">Le gratuit te donne tes besoins et le suivi de base. Premium t&apos;aide à passer à l&apos;action, semaine après semaine.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              { t: "Planifier", d: "Un plan de repas pour la semaine et la liste d'épicerie." },
              { t: "Suivre", d: "Des analyses de tes progrès au fil des semaines." },
              { t: "Ajuster", d: "Des recommandations qui suivent ton évolution." },
            ].map((b) => (
              <Glass key={b.t} className="p-5">
                <h3 className="font-display text-lg font-bold text-spruce">{b.t}</h3>
                <p className="mt-1.5 text-sm text-spruce/75">{b.d}</p>
              </Glass>
            ))}
          </div>
          <ul className="mt-6 space-y-2.5">
            <Bullet>Les fonctions Premium sont en développement <StatusChip s="dev" small /></Bullet>
            <Bullet>Le calcul de tes besoins et la recherche d&apos;aliments sont déjà disponibles <StatusChip s="dispo" small /></Bullet>
          </ul>
          <Link href="/fonctionnalites" className="btn-ghost mt-8 min-h-12 border-white bg-white/80 !px-6">Voir toutes les fonctionnalités <Arrow /></Link>
        </Reveal>
        <Reveal delay={1} className="flex justify-center">
          <div className="drop-shadow-[0_30px_40px_rgba(18,55,42,.22)]" style={{ zoom: 0.8 }}><ProgressScreen /></div>
        </Reveal>
      </section>

      <div className="mx-auto max-w-[1240px] px-6 pb-20 sm:px-8">
        <Reveal><CtaBand title="Pas encore prêt pour Premium?" text="Commence avec le gratuit : tes besoins, la recherche d'aliments et le suivi de base."
          primary={{ href: "/inscription", label: "Commencer gratuitement" }} secondary={{ href: "/calculateur", label: "Calculer mes besoins" }} /></Reveal>
      </div>

      {/* ---------- FAQ ---------- */}
      <section className="mx-auto max-w-[1240px] px-6 pb-20 sm:px-8 lg:pb-24" aria-labelledby="faq-tarifs">
        <Reveal>
          <h2 id="faq-tarifs" className="font-display text-3xl font-bold text-spruce sm:text-[2.6rem]">Tout ce que tu dois savoir.</h2>
          <FaqGrid />
          <p className="mt-5 text-sm text-spruce/65">Les détails sont dans nos <Link href="/conditions" className="underline">conditions d&apos;utilisation</Link> et notre <Link href="/confidentialite" className="underline">politique de confidentialité</Link>.</p>
        </Reveal>
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="mx-auto max-w-[1240px] px-6 pb-8 sm:px-8">
        <Reveal>
          <div className="flex flex-col items-start gap-6 rounded-[32px] bg-[radial-gradient(circle_at_85%_15%,#2f6e48,#12372a_55%,#0b2419)] p-8 text-white shadow-[0_40px_80px_-40px_rgba(6,24,17,.8)] sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-3xl font-bold sm:text-[2.6rem]">Prêt à commencer?</h2>
              <p className="mt-3 max-w-xl text-sprout/85">Crée ton compte gratuit. Tu pourras passer à Premium quand tu veux.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/inscription" className="btn-light min-h-12 !px-7">Commencer gratuitement <Arrow /></Link>
              <a href="#forfaits" className="btn-ghost min-h-12 border-white/40 bg-transparent !px-6 text-white hover:bg-white/10">Voir les forfaits</a>
            </div>
          </div>
        </Reveal>
      </section>
    </div>
  );
}

function FaqGrid() {
  const [open, setOpen] = useState<number | null>(null);
  const id = useId();
  return (
    <div className="mt-8 grid items-start gap-3 md:grid-cols-2">
      {FAQ.map((f, i) => {
        const isOpen = open === i;
        return (
          <div key={f.q} className="plan-glass rounded-2xl">
            <h3>
              <button type="button" id={`${id}-b${i}`} aria-expanded={isOpen} aria-controls={`${id}-p${i}`} onClick={() => setOpen(isOpen ? null : i)}
                className="flex min-h-14 w-full items-center justify-between gap-4 rounded-2xl px-5 py-3 text-left font-semibold text-spruce focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf">
                {f.q}
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" className={`shrink-0 text-leaf transition-transform duration-200 motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`} aria-hidden><path d="m6 9 6 6 6-6" /></svg>
              </button>
            </h3>
            <div id={`${id}-p${i}`} role="region" aria-labelledby={`${id}-b${i}`} className={`grid transition-[grid-template-rows] duration-200 motion-reduce:transition-none ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
              <div className="overflow-hidden" inert={!isOpen}><p className="px-5 pb-4 text-spruce/75">{f.a}</p></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Floating hero card: the "Meilleur choix" plan (real prices, PLANS). */
function PriceTeaser() {
  const best = PLANS.find((p) => p.badge) ?? PLANS[PLANS.length - 1];
  return (
    <div className="plan-best w-[320px] rounded-[26px] p-6 text-white">
      <div className="flex items-center justify-between"><span className="font-display text-lg font-bold text-sprout">{best.label}</span><span className="rounded-full bg-citrus px-2.5 py-0.5 text-xs font-bold text-spruce">{best.badge}</span></div>
      <div className="mt-3 font-display text-5xl font-extrabold tracking-tight">{best.price}</div>
      <div className="mt-1 text-sm text-sprout/85">soit {best.perMonth}, taxes en sus</div>
      <a href="#forfaits" className="btn-light mt-5 min-h-11 w-full">Comparer les forfaits</a>
      <p className="mt-3 text-center text-xs text-sprout/70">Ou commence gratuitement, sans carte.</p>
    </div>
  );
}
