"use client";

import { AnimatePresence, motion, useInView, useScroll, useTransform } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import ctaPhoto from "@/assets/home/accueil-appel.webp";
import methodPhoto from "@/assets/home/accueil-methode.webp";
import { FAQ, FREE_FEATURES, PREMIUM_LIST } from "@/lib/content";
import { PLANS } from "@/lib/format";
import { Faq } from "../Faq";
import { usePrefersReducedMotion } from "../hero/shared";
import { ArrowIcon, CheckIcon, DrawnCheck, EASE, Heading, Rise } from "./fx";

/* ---------- La méthode ---------- */

const METHOD = [
  "Calories, macros, eau et fibres calculés pour toi",
  "Valeurs du Fichier canadien sur les éléments nutritifs",
  "Le même moteur que le portail des professionnels",
];

/** The method: the photo is unveiled from the left while it settles, the three points tick themselves. */
export function MethodSection() {
  const list = useRef<HTMLUListElement>(null);
  const seen = useInView(list, { once: true, amount: 0.6 });
  const frame = useRef<HTMLDivElement>(null);
  const shown = useInView(frame, { once: true, amount: 0.35 });
  return (
    <section aria-labelledby="methode-titre" className="bg-sprout-2 py-20 lg:py-24">
      <div className="mx-auto grid w-full max-w-[1240px] items-center gap-10 px-5 sm:px-8 lg:grid-cols-2 lg:gap-16">
        {/* The frame itself is observed (a fully clipped element never counts as "on screen"). */}
        <div ref={frame} className="relative h-[300px] sm:h-[400px] lg:h-[480px]">
          <motion.div className="absolute inset-0 overflow-hidden rounded-[26px]" initial={{ clipPath: "inset(0 100% 0 0 round 26px)" }}
            animate={{ clipPath: shown ? "inset(0 0% 0 0 round 26px)" : "inset(0 100% 0 0 round 26px)" }} transition={{ duration: 1.1, ease: EASE }}>
            <motion.div className="absolute inset-0" initial={{ scale: 1.18 }} animate={{ scale: shown ? 1 : 1.18 }} transition={{ duration: 1.6, ease: EASE }}>
              <Image src={methodPhoto} alt="Des mains portionnent un bol de poulet, de grains et de légumes posé sur une balance de cuisine"
                fill sizes="(min-width: 1024px) 590px, 94vw" quality={80} className="object-cover object-[70%_50%]" />
            </motion.div>
          </motion.div>
        </div>
        <div className="flex flex-col gap-6">
          <Heading id="methode-titre" kicker="La méthode" title="La méthode I AM NUTRITION, dans ta poche."
            lead="Pas une moyenne tirée d'un tableau : I AM NUTRITION calcule tes besoins à partir de ton profil, de ton activité et de ton objectif, puis les suit avec toi jour après jour." />
          <ul ref={list} className="flex flex-col gap-3 text-base">
            {METHOD.map((m, i) => (
              <motion.li key={m} className="flex items-start gap-3" initial={{ opacity: 0, x: -16 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, amount: 0.6 }}
                transition={{ duration: 0.6, delay: 0.15 + i * 0.12, ease: EASE }}>
                <span className="mt-0.5 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-leaf-dark text-white"><DrawnCheck on={seen} size={13} stroke={3.4} delay={0.4 + i * 0.14} /></span>
                {m}
              </motion.li>
            ))}
          </ul>
          <Rise i={2}>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <Link href="/a-propos" className="inline-flex min-h-12 items-center rounded-full bg-spruce px-6 text-[0.95rem] font-semibold text-white transition hover:bg-spruce-2">Découvrir I AM NUTRITION</Link>
              <Link href="/professionnels" className="group inline-flex min-h-11 items-center gap-2 text-[0.95rem] font-semibold text-spruce hover:text-leaf-dark">
                Tu es un pro? Vois le portail <span className="transition-transform duration-300 group-hover:translate-x-1.5"><ArrowIcon size={16} /></span>
              </Link>
            </div>
          </Rise>
        </div>
      </div>
    </section>
  );
}

/* ---------- Tarifs ---------- */

const BILLED: Record<string, string> = { monthly: "chaque mois", six_months: "tous les 6 mois", yearly: "tous les 12 mois" };
const PRO = ["Dossiers clients et questionnaires", "Calcul des besoins, même moteur que l'app", "Plans de repas et export PDF", "Suivi du journal, avec consentement", "Suppléments recommandés par client"];

/** Three plans. The Premium card has a slow moving halo and its price flips when the period changes. */
export function HomePricing() {
  const [period, setPeriod] = useState(PLANS[0].id);
  const plan = PLANS.find((p) => p.id === period) ?? PLANS[0];
  const [amount, unit] = plan.perMonth.split("/");
  const premium = ["Tout le forfait gratuit", ...PREMIUM_LIST.filter((p) => !p.soon).map((p) => p.label)];
  return (
    <section id="tarifs" aria-labelledby="tarifs-titre" className="scroll-mt-24 pb-10 pt-20 lg:pt-28">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-12 px-5 sm:px-8">
        <Heading id="tarifs-titre" center kicker="Tarifs" title="Commence gratuitement. Passe à Premium quand tu veux." lead="Le forfait gratuit n'a pas de limite de temps." />
        <div className="grid items-stretch gap-6 lg:grid-cols-3">
          <Rise i={0} className="h-full">
            <article className="plan-lift flex h-full flex-col gap-1.5 rounded-[26px] border border-line bg-surface p-7 sm:p-8">
              <h3 className="font-display text-xl font-bold">Gratuit</h3>
              <p className="min-h-11 text-[0.92rem] leading-snug text-[#44604f]">Tout ce qu&apos;il faut pour partir du bon pied.</p>
              <p className="mt-3 font-display text-[2.75rem] font-bold leading-none">0 $</p>
              <p className="text-sm text-[#44604f]">Sans carte de crédit</p>
              <Link href="/inscription" className="home-sheen my-5 inline-flex min-h-[50px] items-center justify-center rounded-full bg-leaf-dark text-[0.97rem] font-semibold text-white transition hover:bg-spruce">Créer mon compte</Link>
              <ul className="flex flex-col gap-3 text-[0.95rem]">{FREE_FEATURES.map((f) => <li key={f} className="flex gap-2.5"><CheckIcon />{f}</li>)}</ul>
            </article>
          </Rise>

          <Rise i={1} className="h-full">
            <article className="home-aura plan-lift relative flex h-full flex-col gap-1.5 rounded-[26px] bg-spruce p-7 text-white sm:p-8">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-xl font-bold">Premium</h3>
                <span className="rounded-full bg-sprout px-2.5 py-0.5 text-xs font-bold text-spruce">Le plan complet</span>
              </div>
              <p className="min-h-11 text-[0.92rem] leading-snug text-sprout">Ta semaine planifiée, l&apos;épicerie faite et les programmes de l&apos;équipe.</p>
              <div className="mt-3 flex h-11 items-end gap-2 overflow-hidden">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.p key={plan.id} className="font-display text-[2.75rem] font-bold leading-none tabular-nums" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}
                    transition={{ duration: 0.45, ease: EASE }}>
                    {amount}
                  </motion.p>
                </AnimatePresence>
                <span className="pb-1 text-base font-medium text-sprout">par {unit}</span>
              </div>
              <p className="text-sm text-sprout">Facturé {plan.price} {BILLED[plan.id]}</p>
              <div className="mt-3 grid grid-cols-3 rounded-full bg-white/10 p-1" role="group" aria-label="Durée de l'abonnement">
                {PLANS.map((p) => (
                  <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}
                    className={`relative min-h-11 rounded-full text-[0.9rem] font-semibold transition-colors ${period === p.id ? "text-spruce" : "text-white"}`}>
                    {period === p.id && <motion.span layoutId="plan-pill" className="absolute inset-0 rounded-full bg-sprout" transition={{ type: "spring", stiffness: 340, damping: 30 }} />}
                    <span className="relative">{p.label}</span>
                  </button>
                ))}
              </div>
              <Link href="/tarifs" className="my-5 inline-flex min-h-[50px] items-center justify-center rounded-full bg-sprout text-[0.97rem] font-bold text-spruce transition hover:bg-white">Voir Premium en détail</Link>
              <ul className="flex flex-col gap-3 text-[0.95rem]">{premium.map((f) => <li key={f} className="flex gap-2.5"><CheckIcon className="text-sprout" />{f}</li>)}</ul>
            </article>
          </Rise>

          <Rise i={2} className="h-full">
            <article className="plan-lift flex h-full flex-col gap-1.5 rounded-[26px] border border-line bg-surface p-7 sm:p-8">
              <h3 className="font-display text-xl font-bold">Professionnels</h3>
              <p className="min-h-11 text-[0.92rem] leading-snug text-[#44604f]">Nutritionnistes, naturopathes, entraîneurs : le portail pour suivre tes clients.</p>
              <p className="mt-3 font-display text-[2.2rem] font-bold leading-none sm:text-[2.75rem]">Sur demande</p>
              <p className="text-sm text-[#44604f]">Accès vérifié par l&apos;équipe</p>
              <Link href="/professionnels#acces" className="my-5 inline-flex min-h-[50px] items-center justify-center rounded-full border border-spruce bg-surface text-[0.97rem] font-semibold text-spruce transition hover:bg-spruce hover:text-white">Demander un accès pro</Link>
              <ul className="flex flex-col gap-3 text-[0.95rem]">{PRO.map((f) => <li key={f} className="flex gap-2.5"><CheckIcon />{f}</li>)}</ul>
            </article>
          </Rise>
        </div>
        <p className="-mt-5 text-center text-sm text-[#44604f]">Prix en dollars canadiens, taxes en sus. Annulable en tout temps.</p>
      </div>
    </section>
  );
}

/* ---------- Questions ---------- */

const HOME_FAQ = ["Est-ce que c'est gratuit?", "Sur quoi reposent les calculs?", "Dois-je installer une application?", "Puis-je annuler mon abonnement?", "Est-ce que ça remplace un professionnel de la santé?"];

export function HomeFaq() {
  const items = HOME_FAQ.map((q) => FAQ.find((f) => f.q === q)).filter((f): f is { q: string; a: string } => !!f);
  return (
    <section aria-labelledby="faq-titre" className="pb-20 pt-12 lg:pb-28 lg:pt-16">
      <div className="mx-auto grid w-full max-w-[1240px] items-start gap-8 px-5 sm:px-8 lg:grid-cols-[380px_1fr] lg:gap-16">
        <div className="flex flex-col gap-3">
          <Rise><h2 id="faq-titre" className="font-display text-[2rem] font-bold leading-[1.08] sm:text-[2.5rem]">Questions fréquentes</h2></Rise>
          <Rise i={1}><p className="text-[#33503f]">Autre chose? <Link href="/contact" className="font-semibold text-leaf-dark underline underline-offset-4">Écris-nous</Link>.</p></Rise>
        </div>
        <Rise i={1} className="home-faq"><Faq items={items} /></Rise>
      </div>
    </section>
  );
}

/* ---------- Dernier appel ---------- */

/** Last call: the forest photo drifts slower than the page, the button keeps a soft pulse. */
export function FinalCta({ title = "Ton mieux-être, au complet.", text = "Ton plan est prêt en deux minutes. Gratuit, sans carte de crédit.", cta = { href: "/inscription", label: "Créer mon plan gratuit" }, secondary }: {
  title?: string; text?: string; cta?: { href: string; label: string }; secondary?: { href: string; label: string };
}) {
  const root = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({ target: root, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], reduced ? ["0%", "0%"] : ["-8%", "8%"]);
  return (
    <div className="mx-auto mb-20 w-full max-w-[1240px] px-5 sm:px-8 lg:mb-24">
      <Rise y={36}>
        <div ref={root} className="relative isolate flex flex-col items-start gap-3.5 overflow-hidden rounded-[32px] bg-spruce px-7 py-16 text-white sm:px-12 lg:px-16 lg:py-[5.5rem]">
          <motion.div aria-hidden className="absolute inset-x-0 -inset-y-[12%] -z-10" style={{ y }}>
            <Image src={ctaPhoto} alt="" fill sizes="(min-width: 1280px) 1180px, 94vw" quality={78} className="object-cover object-[36%_62%] sm:object-[50%_62%]" />
          </motion.div>
          <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(18,55,42,.92)_0%,rgba(18,55,42,.78)_55%,rgba(18,55,42,.35)_100%)] sm:bg-[linear-gradient(90deg,rgba(18,55,42,.9)_0%,rgba(18,55,42,.72)_45%,rgba(18,55,42,0)_80%)]" />
          <h2 className="max-w-[16ch] font-display text-[2.2rem] font-bold leading-[1.08] sm:text-5xl lg:text-[3.25rem]">{title}</h2>
          <p className="max-w-md text-lg leading-relaxed text-sprout-2">{text}</p>
          <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link href={cta.href} className="home-pulse group inline-flex min-h-[54px] items-center gap-2.5 rounded-full bg-sprout px-8 text-base font-bold text-spruce transition hover:bg-white">
              {cta.label}
              <span className="transition-transform duration-300 group-hover:translate-x-1"><ArrowIcon /></span>
            </Link>
            {secondary && <Link href={secondary.href} className="inline-flex min-h-11 items-center font-semibold text-white underline-offset-4 hover:underline">{secondary.label}</Link>}
          </div>
        </div>
      </Rise>
    </div>
  );
}
