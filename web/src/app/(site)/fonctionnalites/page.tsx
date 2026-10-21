import type { Metadata } from "next";
import Link from "next/link";
import { MacroLegend, MacroPlate } from "@/components/MacroPlate";
import { PageHeader } from "@/components/PageHeader";
import { CommunityScreen, HabitsScreen, IntegrationsScreen, LogScreen, PlanScreen, ProgressScreen } from "@/components/PhoneScreens";

export const metadata: Metadata = {
  title: "Fonctionnalités",
  description: "Calcul des besoins, journal alimentaire, plans de repas, habitudes, progrès, communauté et intégrations.",
};

const BLOCKS = [
  {
    Screen: LogScreen, title: "Note ce que tu manges, sans compter à la main",
    points: ["Recherche sans accents : « boeuf hache » trouve « Bœuf haché »", "Portions en grammes, millilitres ou unités", "Totaux par repas et pour la journée", "Code-barres pour les produits emballés"],
  },
  {
    Screen: PlanScreen, title: "Un plan de repas pour toute la semaine",
    points: ["Chaque repas respecte tes cibles de protéines, glucides et lipides", "Remplace un aliment par un équivalent en un geste", "Liste d'épicerie générée à partir de ton plan", "Inclus avec Premium"],
  },
  {
    Screen: HabitsScreen, title: "Des habitudes qui tiennent",
    points: ["Eau, pas, protéines, sommeil, légumes", "Ta série de jours réussis", "Rappels au moment qui te convient"],
  },
  {
    Screen: ProgressScreen, title: "Tes progrès, semaine après semaine",
    points: ["Poids, tour de taille et pourcentage de gras", "Calories consommées par rapport à ta cible", "Ton plan s'ajuste quand ton poids change"],
  },
  {
    Screen: CommunityScreen, title: "Une communauté qui motive",
    points: ["Partage tes repas et tes réussites", "Défis de groupe de 7 à 30 jours", "Tu choisis ce qui est public"],
  },
  {
    Screen: IntegrationsScreen, title: "Ton activité, synchronisée",
    points: ["Garmin, Fitbit, Strava et Oura (prévu)", "Tes entraînements ajoutent leurs calories à ta journée", "Apple Santé n'est pas disponible dans une application web"],
  },
];

export default function FeaturesPage() {
  return (
    <>
      <PageHeader
        title="Tout part de tes besoins."
        lead="Ton métabolisme de base, ton niveau d'activité et tes exercices donnent ta cible de calories. Le reste de l'app s'organise autour de ce chiffre."
      />

      <section className="container-site">
        <div className="grid items-center gap-10 rounded-[32px] bg-spruce p-8 text-white sm:p-12 lg:grid-cols-[auto_1fr]">
          <MacroPlate proteinG={122} carbG={290} fatG={64} size={210} stroke={24} className="mx-auto text-white">
            <span className="font-display text-4xl font-extrabold">2 109</span>
            <span className="text-xs text-sprout/80">calories par jour</span>
          </MacroPlate>
          <div className="flex flex-col gap-5">
            <h2 className="text-3xl font-bold">Comment on calcule</h2>
            <ol className="flex flex-col gap-3 text-sprout/90">
              <li><strong className="text-white">Métabolisme de base</strong> : l&apos;équation de Mifflin-St Jeor, à partir de ton âge, ton sexe, ton poids et ta taille.</li>
              <li><strong className="text-white">Activité</strong> : multiplié par un facteur de 1,2 (sédentaire) à 1,725 (très actif).</li>
              <li><strong className="text-white">Exercices</strong> : la dépense de chaque séance ajoutée selon sa durée et son intensité.</li>
              <li><strong className="text-white">Macros</strong> : protéines de 1,2 à 1,8 g par kg, lipides de 20 à 35 % et glucides de 45 à 65 % des calories.</li>
            </ol>
            <MacroLegend proteinG={122} carbG={290} fatG={64} light />
            <p className="text-xs text-sprout/70">Exemple : homme de 35 ans, 180 lb, 5 pi 10 po, sédentaire.</p>
          </div>
        </div>
      </section>

      <section className="container-site mt-24 flex flex-col gap-24">
        {BLOCKS.map(({ Screen, title, points }, i) => (
          <div key={title} className={`grid items-center gap-10 lg:grid-cols-2 ${i % 2 ? "lg:[&>*:first-child]:order-2" : ""}`}>
            <div className="flex justify-center"><Screen /></div>
            <div>
              <h2 className="text-3xl font-bold sm:text-4xl">{title}</h2>
              <ul className="mt-6 flex flex-col gap-3">
                {points.map((p) => <li key={p} className="border-l-2 border-sprout pl-4 text-muted">{p}</li>)}
              </ul>
            </div>
          </div>
        ))}
      </section>

      <section className="container-site mt-24 flex flex-col items-start gap-5">
        <h2 className="text-4xl font-bold">Essaie le calculateur.</h2>
        <Link href="/calculateur" className="btn-primary !px-6 !py-3">Calculer mes besoins</Link>
      </section>
    </>
  );
}
