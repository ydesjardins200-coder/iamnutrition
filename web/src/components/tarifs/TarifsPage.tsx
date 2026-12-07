"use client";

import Image from "next/image";
import Link from "next/link";
import { useId, useState } from "react";
import bowl from "@/assets/heroes/tarifs-bol.jpg";
import { FREE_FEATURES } from "@/lib/content";
import { PLANS } from "@/lib/format";
import { useCheckout } from "@/lib/useCheckout";
import { usePrefersReducedMotion } from "../hero/shared";
import { Arrow, Reveal, StatusChip, type Status } from "../marketing/Blocks";
import { StickyCta } from "../marketing/PhotoHero";
import { LogScreen } from "../phone/PocketScreens";
import { motion } from "motion/react";

/*
 * /tarifs V2: choose a plan quickly and with confidence.
 * Real data: PLANS (lib/format.ts) + Stripe checkout (useCheckout). 4 offers only.
 * Premium benefits listed ONCE (not repeated on every card), with their real status.
 */

const TAGLINE: Record<string, string> = { monthly: "Flexibilité maximale", six_months: "Pour bâtir l'habitude", yearly: "Le plus avantageux" };
const BILLING: Record<string, string> = { monthly: "Facturé 9,99 $ chaque mois", six_months: "Facturé 49,99 $ tous les 6 mois", yearly: "Facturé 79,99 $ tous les 12 mois" };

/** Premium benefits (same list as lib/content PREMIUM_FEATURES) with real availability. */
const PREMIUM: { label: string; status: Status; icon: string }[] = [
  { label: "Plan de repas hebdomadaire et liste d'épicerie", status: "dispo", icon: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" },
  { label: "Plans types préparés par I AM NUTRITION, ajustés à tes cibles", status: "dispo", icon: "M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM8 12h3M8 16h6" },
  { label: "Programmes d'entraînement de l'équipe", status: "dispo", icon: "M6 7v10M18 7v10M3 10v4M21 10v4M6 12h12" },
  { label: "Vitamines et minéraux dans ton bilan de la semaine", status: "dispo", icon: "M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7ZM7 10l7 7" },
  { label: "Analyses avancées de tes progrès", status: "dev", icon: "M4 20V10M10 20V4M16 20v-7M22 20H2" },
  { label: "Recettes exclusives", status: "dev", icon: "M5 11h14a7 7 0 0 1-14 0ZM9 7c0-1.5 1-2 1-3M13 7c0-1.5 1-2 1-3" },
  { label: "Coaching personnalisé par IA", status: "venir", icon: "M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5Z" },
  { label: "Défis et contenu exclusif", status: "venir", icon: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0ZM17 6h3v2a3 3 0 0 1-3 3M7 6H4v2a3 3 0 0 0 3 3" },
  { label: "Support prioritaire", status: "venir", icon: "M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.9-1L3 20l1.1-4.6A8.4 8.4 0 1 1 21 11.5Z" },
];

/** Gratuit vs Premium comparison (real status). */
const COMPARE: { label: string; free: boolean; status: Status }[] = [
  { label: "Calcul de tes calories, protéines, glucides, lipides, eau et fibres", free: true, status: "dispo" },
  { label: "Recherche parmi plus de 1 100 aliments de Santé Canada", free: true, status: "dispo" },
  { label: "Dépense selon ton activité", free: true, status: "dispo" },
  { label: "Journal alimentaire, copie d'un repas en un geste", free: true, status: "dispo" },
  { label: "Scan du code-barres des produits emballés", free: true, status: "dispo" },
  { label: "Tes propres aliments et recettes, valeurs calculées par portion", free: true, status: "dispo" },
  { label: "Suivi du poids, de l'eau et des habitudes", free: true, status: "dispo" },
  { label: "Bilan de la semaine", free: true, status: "dispo" },
  { label: "Rappels sur ton téléphone (app installable)", free: true, status: "dispo" },
  ...PREMIUM.filter((p) => p.label !== "Support prioritaire").map((p) => ({ label: p.label, free: false, status: p.status })),
  { label: "Support prioritaire", free: false, status: "venir" },
];

const FAQ = [
  { q: "Est-ce que je peux annuler mon abonnement?", a: "Oui, en tout temps, à partir de la page Abonnement de ton compte. Ton accès Premium reste actif jusqu'à la fin de la période déjà payée." },
  { q: "Que se passe-t-il à la fin de ma période?", a: "L'abonnement se renouvelle automatiquement pour la même durée, au prix alors en vigueur. Nous t'avisons de tout changement de prix à l'avance. Si tu as annulé, ton compte revient au forfait Gratuit." },
  { q: "Les taxes sont-elles incluses?", a: "Non. Les prix sont en dollars canadiens, taxes en sus (TPS et TVQ au Québec). Le total avec taxes s'affiche avant de payer." },
  { q: "Quelles méthodes de paiement sont acceptées?", a: "Les cartes de crédit, sur la page de paiement sécurisée de Stripe. Nous ne conservons pas tes numéros de carte." },
  { q: "Puis-je changer de forfait plus tard?", a: "Tu gères ton abonnement à partir de la page Abonnement, qui ouvre le portail sécurisé de Stripe. Tu peux aussi annuler, puis choisir un autre forfait à la fin de ta période." },
  { q: "Quelles fonctionnalités sont disponibles maintenant?", a: "Le calcul de tes besoins, le journal alimentaire avec le scan du code-barres, tes aliments et recettes, le suivi du poids, de l'eau et des habitudes, le bilan de la semaine et les rappels sont disponibles. Avec Premium : le plan de repas et les plans types préparés par I AM NUTRITION. Les analyses avancées, les recettes exclusives et le coaching sont en développement : leur statut est indiqué sur cette page." },
];

export function TarifsPage({ notice }: { notice?: React.ReactNode }) {
  const reduced = usePrefersReducedMotion();
  const item = (i: number) => ({
    initial: reduced ? false : { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, delay: 0.1 + i * 0.08, ease: [0.2, 0.8, 0.2, 1] as const },
  });

  return (
    <div className="tarifs-v2 relative isolate overflow-hidden">
      <StickyCta text="Gratuit pour commencer." primary={{ href: "/inscription", label: "Commencer gratuitement" }} secondary={{ href: "#forfaits", label: "Voir les forfaits" }} />

      {/* ---------- Hero (light, food photo secondary) ---------- */}
      <section className="relative">
        <motion.div aria-hidden initial={reduced ? false : { opacity: 0, x: 40, scale: 1.04 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ duration: 1, ease: [0.2, 0.8, 0.2, 1] }}
          className="absolute inset-y-0 right-0 hidden w-[48%] lg:block">
          <Image src={bowl} alt="" fill priority placeholder="blur" sizes="48vw" className="object-cover object-[50%_45%]" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#f4f7f1_0%,rgba(244,247,241,.75)_16%,rgba(244,247,241,0)_42%),linear-gradient(0deg,#f4f7f1_0%,rgba(244,247,241,0)_30%),linear-gradient(180deg,#f4f7f1_0%,rgba(244,247,241,0)_18%)]" />
        </motion.div>
        <div className="relative mx-auto max-w-[1240px] px-6 pb-12 pt-12 sm:px-8 lg:min-h-[520px] lg:pb-16 lg:pt-20">
          <motion.p {...item(0)} className="text-sm font-semibold text-leaf">Tarifs</motion.p>
          <motion.h1 {...item(1)} className="mt-3 max-w-[16ch] font-display text-[2.6rem] font-extrabold leading-[1.02] text-spruce sm:text-6xl xl:text-[4.2rem]">Une meilleure version de toi, à ton rythme.</motion.h1>
          <motion.p {...item(2)} className="mt-5 max-w-lg text-lg text-spruce/80">Commence gratuitement et passe à Premium quand tu veux. Un seul Premium, trois durées : seule la durée change.</motion.p>
          <motion.div {...item(3)} className="mt-8 flex flex-wrap gap-3">
            <a href="#forfaits" className="btn-primary min-h-12 !px-6 text-base shadow-[0_14px_30px_-12px_rgba(62,142,65,.8)]">Voir les forfaits <Arrow /></a>
            <Link href="/calculateur" className="btn-ghost min-h-12 border-white bg-white/80 !px-6">Calculer mes besoins</Link>
          </motion.div>
          <motion.ul {...item(4)} className="mt-10 grid max-w-xl grid-cols-2 gap-4 sm:grid-cols-4">
            {[["Gratuit pour commencer", "M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14ZM5 19c3-4 6-7 10-9"], ["Annulable en tout temps", "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"], ["Paiement sécurisé par Stripe", "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4"], ["Sur téléphone et ordinateur", "M7 2.5h10v19H7zM11 18.5h2"]].map(([t, d]) => (
              <li key={t} className="flex flex-col items-start gap-2 text-sm text-spruce">
                <span className="grid h-11 w-11 place-items-center rounded-2xl border border-white bg-white/80 text-leaf shadow-[0_8px_16px_-12px_rgba(18,55,42,.6)]">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
                </span>{t}
              </li>
            ))}
          </motion.ul>
          {notice && <div className="mt-6 max-w-lg">{notice}</div>}
        </div>
      </section>

      {/* ---------- 4 plans ---------- */}
      <section id="forfaits" aria-labelledby="forfaits-titre" className="mx-auto max-w-[1240px] scroll-mt-24 px-6 pt-8 sm:px-8">
        <h2 id="forfaits-titre" className="sr-only">Forfaits</h2>
        <PlanGrid />
      </section>

      {/* ---------- Premium includes (once) ---------- */}
      <section aria-labelledby="inclus" className="mx-auto max-w-[1240px] px-6 pt-8 sm:px-8">
        <Reveal>
          <div className="plan-glass rounded-[26px] p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="inclus" className="font-display text-2xl font-bold text-spruce sm:text-3xl">Tous les forfaits Premium incluent</h2>
              <p className="text-sm text-spruce/65">En plus de tout ce qui est gratuit.</p>
            </div>
            <ul className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              {PREMIUM.map((p) => (
                <li key={p.label} className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sprout/70 text-spruce">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={p.icon} /></svg>
                  </span>
                  <span><span className="block font-semibold text-spruce">{p.label}</span><span className="mt-1 block"><StatusChip s={p.status} /></span></span>
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </section>

      {/* ---------- Comparison table ---------- */}
      <section aria-labelledby="comparer" className="mx-auto max-w-[1000px] px-4 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <h2 id="comparer" className="text-center font-display text-3xl font-bold text-spruce sm:text-[2.6rem]">Gratuit ou Premium?</h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-lg text-spruce/75">Ce que chaque formule comprend, et où en est chaque fonction.</p>
          <div className="plan-glass mt-10 overflow-hidden rounded-[26px]">
            <table className="w-full text-left">
              <caption className="sr-only">Comparaison des fonctions Gratuit et Premium</caption>
              <thead>
                <tr className="border-b border-spruce/10 font-display text-sm sm:text-lg">
                  <th scope="col" className="px-4 py-3.5 font-bold text-spruce sm:p-4 sm:px-6">Fonction</th>
                  <th scope="col" className="w-[4.25rem] px-1 py-3.5 text-center font-bold text-spruce sm:w-28 sm:p-4">Gratuit</th>
                  <th scope="col" className="w-[4.75rem] bg-spruce px-1 py-3.5 text-center font-bold text-white sm:w-28 sm:p-4">Premium</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((r) => (
                  <tr key={r.label} className="border-b border-spruce/[0.07] last:border-0">
                    <th scope="row" className="px-4 py-3.5 font-normal text-spruce sm:p-4 sm:px-6">
                      <span className="block text-[0.95rem]">{r.label}</span>
                      {r.status !== "dispo" && <span className="mt-1 block"><StatusChip s={r.status} /></span>}
                    </th>
                    <td className="px-1 py-3.5 text-center sm:p-4">{r.free ? <Check /> : <span className="text-spruce/35" aria-label="Non inclus">—</span>}</td>
                    <td className="bg-spruce/[0.04] px-1 py-3.5 text-center sm:p-4"><Check /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Reveal>
      </section>

      {/* ---------- Contextual CTA (phone) ---------- */}
      <section className="mx-auto max-w-[1240px] px-6 sm:px-8">
        <Reveal>
          <div className="plan-glass grid items-center gap-8 overflow-hidden rounded-[30px] p-6 sm:grid-cols-[auto_1fr] sm:p-10 lg:gap-14">
            <div className="mx-auto hidden rotate-[-4deg] drop-shadow-[0_30px_40px_rgba(18,55,42,.22)] sm:block sm:[zoom:0.6] lg:-mb-24 lg:[zoom:0.72]"><LogScreen /></div>
            <div>
              <p className="text-sm font-semibold text-leaf">Prêt à commencer?</p>
              <h2 className="mt-2 font-display text-3xl font-bold leading-tight text-spruce sm:text-[2.4rem]">Calcule tes besoins et découvre I AM NUTRITION.</h2>
              <p className="mt-3 max-w-lg text-lg text-spruce/75">Deux minutes, gratuit, sans compte. Tu passeras à Premium quand tu seras prêt.</p>
              <Link href="/calculateur" className="btn-primary mt-7 min-h-12 !px-6 text-base">Calculer mes besoins gratuitement <Arrow /></Link>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ---------- FAQ ---------- */}
      <section id="faq" className="mx-auto max-w-[1240px] scroll-mt-24 px-6 pb-8 pt-20 sm:px-8 lg:pt-28" aria-labelledby="faq-tarifs">
        <Reveal>
          <p className="text-sm font-semibold text-leaf">Questions fréquentes</p>
          <h2 id="faq-tarifs" className="mt-2 font-display text-3xl font-bold text-spruce sm:text-[2.6rem]">Tout ce que tu dois savoir.</h2>
          <FaqGrid />
          <p className="mt-5 text-sm text-spruce/65">
            Les détails sont dans nos <Link href="/conditions" className="underline">conditions d&apos;utilisation</Link> et notre{" "}
            <Link href="/confidentialite" className="underline">politique de confidentialité</Link>. Tu veux en savoir plus sur l&apos;app?{" "}
            <Link href="/fonctionnalites" className="underline">Voir les fonctionnalités</Link>.
          </p>
        </Reveal>
      </section>
    </div>
  );
}

/** 4 cards: price, monthly equivalent, billing period; free card lists its features; paid cards point to the shared list. */
function PlanGrid() {
  const { busy, error, choose } = useCheckout();
  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <li className="plan-glass plan-lift flex flex-col rounded-[26px] p-6">
          <h3 className="font-display text-xl font-bold text-spruce">Gratuit</h3>
          <p className="mt-3 font-display text-[2.6rem] font-extrabold leading-none tracking-tight text-spruce">0 $</p>
          <p className="mt-2 text-sm text-spruce/70">Pour commencer, sans carte</p>
          <ul className="mt-6 space-y-2.5 text-sm text-spruce">
            {FREE_FEATURES.map((f) => <li key={f} className="flex gap-2"><Check small />{f}</li>)}
          </ul>
          <div className="mt-auto pt-6"><Link href="/inscription" className="btn-ghost min-h-12 w-full border-leaf/40 bg-white/85 text-spruce">Commencer gratuitement</Link><p className="mt-3 min-h-[2.6em] text-center text-xs text-spruce/60">Aucune carte requise</p></div>
        </li>
        {PLANS.map((p) => {
          const best = Boolean(p.badge);
          return (
            <li key={p.id} className={`relative flex flex-col rounded-[26px] p-6 ${best ? "plan-best plan-lift text-white" : "plan-glass plan-lift"}`}>
              {best && <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#9fdc76] px-3.5 py-1 text-xs font-bold text-spruce shadow">{p.badge}</span>}
              <h3 className={`font-display text-xl font-bold ${best ? "text-sprout" : "text-spruce"}`}>{p.label}</h3>
              <p className={`mt-3 font-display text-[2.6rem] font-extrabold leading-none tracking-tight ${best ? "" : "text-spruce"}`}>{p.price}</p>
              <p className={`mt-2 text-sm font-semibold ${best ? "text-[#9fdc76]" : "text-leaf"}`}>{p.id === "monthly" ? "par mois" : `soit ${p.perMonth}`}</p>
              <p className={`mt-1 text-sm ${best ? "text-sprout/80" : "text-spruce/70"}`}>{TAGLINE[p.id]}</p>
              <ul className={`mt-6 space-y-2.5 text-sm ${best ? "text-white/90" : "text-spruce"}`}>
                <li className="flex gap-2"><Check small light={best} />Tout le forfait Gratuit</li>
                <li className="flex gap-2"><Check small light={best} />Toutes les fonctions Premium</li>
              </ul>
              <div className="mt-auto pt-6">
                <button type="button" onClick={() => choose(p.id)} disabled={busy !== null}
                  className={`${best ? "btn-light" : "btn-primary"} min-h-12 w-full`}>
                  {busy === p.id ? "Ouverture du paiement…" : `Choisir ${p.label}`}
                </button>
                <p className={`mt-3 min-h-[2.6em] text-center text-xs ${best ? "text-sprout/75" : "text-spruce/60"}`}>{BILLING[p.id]}, taxes en sus</p>
              </div>
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="error mx-auto mt-5 max-w-lg text-center">{error}</p>}
      <p className="mt-5 text-center text-sm text-spruce/65">Prix en dollars canadiens, taxes en sus. Renouvellement automatique, annulable en tout temps.</p>
    </>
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

const Check = ({ small = false, light = false }: { small?: boolean; light?: boolean }) => (
  <svg width={small ? 16 : 20} height={small ? 16 : 20} viewBox="0 0 24 24" fill="none" stroke={light ? "#9fdc76" : "#3e8e41"} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
    className={`${small ? "mt-0.5 shrink-0" : "inline"}`} aria-label={small ? undefined : "Inclus"} aria-hidden={small ? true : undefined} role={small ? undefined : "img"}><path d="m5 12 5 5L20 7" /></svg>
);
