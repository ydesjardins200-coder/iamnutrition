import type { Metadata } from "next";
import Image from "next/image";
import alpin from "@/assets/calculateur/alpin.jpg";
import bgMobile from "@/assets/calculateur/fond-sauge-mobile.webp";
import bg from "@/assets/calculateur/fond-sauge.webp";
import { CalculatorExperience } from "@/components/calculator/CalculatorExperience";

export const metadata: Metadata = {
  title: "Calculateur de besoins nutritionnels",
  description: "Calcule gratuitement tes besoins en calories, protéines, glucides, lipides et eau selon ton activité et ton objectif.",
  alternates: { canonical: "/calculateur" },
};

/** /calculateur: compact intro (the tool appears quickly), 3 steps, summary. */
export default function CalculatorPage() {
  return (
    <div className="relative isolate overflow-hidden">
      {/* Sage background + organic waves (decorative, no text) */}
      <div aria-hidden className="absolute inset-0 -z-20">
        <Image src={bg} alt="" fill sizes="100vw" className="hidden object-cover md:block" />
        <Image src={bgMobile} alt="" fill sizes="100vw" className="object-cover md:hidden" />
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[420px] -z-10 h-[600px] bg-[url('/backgrounds/vagues.svg')] bg-[length:100%_100%] opacity-80" />

      {/* Compact intro */}
      <section className="relative">
        <div aria-hidden className="absolute inset-y-0 right-0 hidden w-[62%] lg:block">
          <Image src={alpin} alt="" fill priority sizes="62vw" className="object-cover object-[70%_30%]" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,#eef4ea_0%,rgba(238,244,234,.85)_18%,rgba(238,244,234,0)_48%),linear-gradient(0deg,#eef4ea_0%,rgba(238,244,234,0)_35%)]" />
        </div>
        <div className="relative mx-auto max-w-[1360px] px-5 pb-10 pt-10 sm:px-8 lg:min-h-[400px] lg:pb-16 lg:pt-16 xl:px-12">
          <h1 className="max-w-xl font-display text-[2.6rem] font-extrabold leading-[1.02] text-spruce sm:text-6xl">Ton équilibre commence ici.</h1>
          <p className="mt-4 max-w-md text-lg text-spruce/80 sm:text-xl">Nutrition, activité physique et objectifs : découvre ton plan personnalisé.</p>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-spruce">
            {[["Gratuit et rapide", "M13 2 4 14h7l-1 8 9-12h-7Z"], ["Adapté à ton profil", "M4 6h10M4 12h16M4 18h7M17 4v4M20 10v4M14 16v4"], ["Données de Santé Canada", "M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14ZM5 19c3-4 6-7 10-9"]].map(([t, d]) => (
              <li key={t} className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white/80 text-leaf shadow-sm ring-1 ring-spruce/10">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <div className="relative mx-auto max-w-[1360px] px-4 pb-6 sm:px-8 xl:px-12">
        <CalculatorExperience />
      </div>
    </div>
  );
}
