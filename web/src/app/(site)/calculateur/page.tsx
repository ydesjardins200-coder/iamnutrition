import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import alpin from "@/assets/calculateur/alpin.jpg";
import { CalculatorExperience } from "@/components/calculator/CalculatorExperience";
import { PageHero } from "@/components/marketing/PageHero";
import { GUIDES } from "@/lib/guides";

export const metadata: Metadata = {
  title: "Calculateur de besoins nutritionnels",
  description: "Calcule gratuitement tes besoins en calories, protéines, glucides, lipides et eau selon ton activité et ton objectif.",
  alternates: { canonical: "/calculateur" },
};

/** /calculateur: short intro in the manner of the site (the tool appears quickly), 3 steps, summary. */
export default function CalculatorPage() {
  return (
    <div className="relative">
      <PageHero compact kicker="Calculateur gratuit" lines={["Ton équilibre"]} accent="commence ici."
        lead="Nutrition, activité physique et objectif : trois étapes, et tu repars avec tes besoins de la journée."
        ticks={["Gratuit et rapide", "Adapté à ton profil", "Données de Santé Canada"]}
        visual={
          <div className="relative mx-auto hidden h-[300px] w-full overflow-hidden rounded-[28px] lg:block">
            <div className="hero-breathe absolute inset-0"><Image src={alpin} alt="Un homme court en montagne, devant un lac" fill priority sizes="590px" className="object-cover object-[70%_30%]" /></div>
          </div>
        } />
      <div className="relative mx-auto max-w-[1360px] px-4 pb-10 sm:px-8 xl:px-12">
        <CalculatorExperience />
        <nav aria-label="Guides" className="mt-14 border-t border-line pt-8">
          <h2 className="font-display text-xl font-bold">Pour comprendre tes chiffres</h2>
          <ul className="mt-2 flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-8">
            {GUIDES.map((g) => <li key={g.slug}><Link href={`/guides/${g.slug}`} className="inline-flex min-h-11 items-center font-semibold text-leaf-dark underline-offset-4 hover:underline">{g.title}</Link></li>)}
          </ul>
        </nav>
      </div>
    </div>
  );
}
