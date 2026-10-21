import Image from "next/image";
import Link from "next/link";
import landscape from "@/assets/home/hero_paysage.jpg";
import proPhoto from "@/assets/home/photo_professionnel.jpg";
import { Faq } from "@/components/Faq";
import { HeroCarousel } from "@/components/hero/HeroCarousel";
import { PocketFeaturesSection } from "@/components/PocketFeaturesSection";
import {
  IconArrow, IconBell, IconCheck, IconDatabase, IconDrop, IconOffline, IconRecipe, IconRefresh, IconScan, IconShield, IconTarget,
} from "@/components/Icons";
import { PlanCards } from "@/components/PlanCards";
import { SUPPLEMENT_PRODUCTS } from "@/lib/supplements";

const STEPS = [
  { title: "Parle-nous de toi", text: "Quelques questions sur ton mode de vie." },
  { title: "Reçois tes cibles", text: "Tes besoins en calories et en macronutriments." },
  { title: "Suis ton plan", text: "Des outils simples pour passer à l'action." },
];

const FEATURES = [
  { Icon: IconScan, title: "Scan des aliments", text: "Ajoute tes aliments en un instant." },
  { Icon: IconDatabase, title: "Aliments d'ici", text: "Plus de 1 100 aliments de Santé Canada." },
  { Icon: IconRecipe, title: "Recettes", text: "Des idées simples et savoureuses." },
  { Icon: IconDrop, title: "Eau et sommeil", text: "Suis tes habitudes quotidiennes." },
  { Icon: IconBell, title: "Rappels", text: "Ne rate plus tes objectifs." },
  { Icon: IconTarget, title: "Objectifs", text: "Perdre, maintenir ou prendre de la masse." },
  { Icon: IconOffline, title: "Mode hors ligne", text: "Ton plan, même sans réseau." },
  { Icon: IconShield, title: "Données protégées", text: "Chiffrées et jamais vendues." },
  { Icon: IconRefresh, title: "Mises à jour", text: "De nouvelles fonctions régulièrement." },
];

const PRO_POINTS = ["Dossier complet par client", "Évaluation en 9 sections", "Plan de repas hebdomadaire", "Suppléments recommandés", "Export PDF"];

export default function Home() {
  return (
    <>
      <HeroCarousel />

      <PocketFeaturesSection />

      {/* 3 steps, horizontal */}
      <section className="container-site pb-20" aria-labelledby="etapes">
        <h2 id="etapes" className="text-3xl font-bold sm:text-4xl">Trois étapes pour des résultats concrets</h2>
        <ol className="mt-8 grid gap-6 md:grid-cols-[1fr_auto_1fr_auto_1fr] md:items-center">
          {STEPS.map((s, i) => (
            <li key={s.title} className="contents">
              <div className="flex items-center gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-citrus font-display text-xl font-extrabold text-white">{i + 1}</span>
                <div>
                  <h3 className="text-lg font-bold">{s.title}</h3>
                  <p className="text-sm text-muted">{s.text}</p>
                </div>
              </div>
              {i < STEPS.length - 1 && <IconArrow className="hidden text-citrus md:block" />}
            </li>
          ))}
        </ol>
      </section>

      {/* Features + professionals */}
      <section className="container-site grid gap-5 lg:grid-cols-[1.65fr_1fr]">
        <div className="rounded-[28px] bg-sprout-2 p-6 sm:p-8" aria-labelledby="fonctions">
          <h2 id="fonctions" className="text-2xl font-bold sm:text-3xl">9 fonctionnalités qui font la différence</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {FEATURES.map(({ Icon, title, text }) => (
              <div key={title} className="flex flex-col items-center gap-1.5 rounded-2xl bg-surface p-4 text-center">
                <span className="text-leaf"><Icon /></span>
                <h3 className="text-sm font-bold">{title}</h3>
                <p className="text-xs text-muted">{text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col overflow-hidden rounded-[28px] bg-surface ring-1 ring-line" aria-labelledby="pros">
          <div className="relative h-56 shrink-0">
            <Image src={proPhoto} alt="Professionnel qui prépare un plan de repas à l'ordinateur" fill sizes="(min-width:1024px) 20vw, 50vw" className="object-cover object-[50%_25%]" />
          </div>
          <div className="flex flex-1 flex-col gap-4 p-6">
            <h2 id="pros" className="text-2xl font-bold">Conçu aussi pour les professionnels</h2>
            <p className="text-sm text-muted">Un portail complet pour les kinésiologues, entraîneurs et intervenants en nutrition.</p>
            <ul className="flex flex-col gap-1.5 text-sm">
              {PRO_POINTS.map((t) => <li key={t} className="flex gap-2"><IconCheck className="mt-0.5 shrink-0 text-leaf" />{t}</li>)}
            </ul>
            <Link href="/professionnels" className="btn-primary mt-auto self-start whitespace-nowrap">Découvrir le portail pro</Link>
          </div>
        </div>
      </section>

      {/* Supplements */}
      <section className="container-site py-20" aria-labelledby="supplements">
        <h2 id="supplements" className="text-3xl font-bold sm:text-4xl">Nos suppléments</h2>
        <p className="mt-2 text-muted">Des produits de qualité pour t&apos;accompagner dans ton parcours.</p>
        <ul className="-mx-5 mt-8 flex gap-4 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-9 lg:overflow-visible lg:px-0">
          {SUPPLEMENT_PRODUCTS.map((p) => (
            <li key={p.name} className="flex w-24 shrink-0 flex-col items-center gap-2 text-center lg:w-auto">
              <div className="grid h-28 w-full place-items-center">
                <Image src={p.image} alt={`${p.name}, ${p.brand}`} className="max-h-28 w-auto object-contain mix-blend-multiply" sizes="96px" />
              </div>
              <div>
                <div className="text-sm font-bold">{p.name}</div>
                <div className="text-[11px] text-muted">{p.brand}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Pricing */}
      <section className="container-site" aria-labelledby="forfaits">
        <h2 id="forfaits" className="text-3xl font-bold sm:text-4xl">Des forfaits qui s&apos;adaptent à tes objectifs</h2>
        <div className="mt-8"><PlanCards withFree /></div>
      </section>

      {/* FAQ + closing photo */}
      <section className="container-site mt-16 grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="rounded-[28px] bg-spruce p-6 text-white sm:p-8" aria-labelledby="faq">
          <h2 id="faq" className="mb-3 text-2xl font-bold">Questions fréquentes</h2>
          <Faq dark />
        </div>
        <div className="relative min-h-80 overflow-hidden rounded-[28px]">
          <Image src={landscape} alt="Randonneuse qui contemple les montagnes" fill sizes="(min-width:1024px) 50vw, 100vw" className="scale-110 object-cover blur-[2px]" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,55,42,0.05)_0%,rgba(18,55,42,0.85)_100%)]" />
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-4 p-6 text-white sm:p-8">
            <h2 className="text-3xl font-bold">Tes besoins en deux minutes. Gratuitement.</h2>
            <Link href="/calculateur" className="btn-light !px-6 !py-3">Calculer mes besoins</Link>
          </div>
        </div>
      </section>
    </>
  );
}
