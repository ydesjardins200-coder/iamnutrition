import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = {
  title: "À propos",
  description: "I AM NUTRITION est né d'une méthode utilisée en consultation, transformée en application pour tout le monde.",
};

const VALUES = [
  { title: "Des chiffres qu'on peut expliquer", text: "Chaque recommandation vient d'une formule reconnue. Tu peux voir d'où vient ton chiffre." },
  { title: "Des aliments d'ici", text: "Les valeurs nutritives viennent de Santé Canada, avec des portions qu'on utilise vraiment dans une cuisine." },
  { title: "Pas de régime miracle", text: "On vise des habitudes qui durent, pas une perte de poids rapide qu'on reprend en trois mois." },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        title="Une méthode de consultation, devenue une app."
        lead="I AM NUTRITION part du travail fait avec des clients en consultation : évaluer, calculer les besoins, bâtir un plan de repas, puis ajuster. On a transformé cette démarche en application pour que tout le monde y ait accès."
      />
      <section className="container-site grid gap-10 md:grid-cols-3">
        {VALUES.map((v) => (
          <div key={v.title} className="border-t-2 border-leaf pt-5">
            <h2 className="text-2xl font-bold">{v.title}</h2>
            <p className="mt-2 text-muted">{v.text}</p>
          </div>
        ))}
      </section>
      <section className="container-site mt-16" aria-labelledby="sources">
        <h2 id="sources" className="text-2xl font-bold">Nos sources</h2>
        <ul className="mt-3 max-w-3xl list-disc space-y-1.5 pl-5 text-muted">
          <li>
            Valeurs nutritives des aliments : <a className="underline" href="https://www.canada.ca/fr/sante-canada/services/aliments-nutrition/saine-alimentation/donnees-nutritionnelles/fichier-canadien-elements-nutritifs.html" target="_blank" rel="noopener noreferrer">Fichier canadien sur les éléments nutritifs</a>,
            Santé Canada. Contient de l&apos;information visée par la <a className="underline" href="https://ouvert.canada.ca/fr/licence-du-gouvernement-ouvert-canada" target="_blank" rel="noopener noreferrer">Licence du gouvernement ouvert – Canada</a>.
          </li>
          <li>Métabolisme de base : équation de Mifflin-St Jeor, avec des facteurs d&apos;activité usuels (estimations).</li>
          <li>Les recommandations de l&apos;application sont générales et ne remplacent pas l&apos;avis d&apos;un professionnel de la santé.</li>
        </ul>
      </section>
      <section className="container-site mt-24">
        <div className="flex flex-col items-start gap-6 rounded-[32px] bg-sprout-2 p-8 sm:p-12 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="max-w-xl text-3xl font-bold">Une question, une idée, un partenariat?</h2>
          <Link href="/contact" className="btn-primary !px-6 !py-3">Nous écrire</Link>
        </div>
      </section>
    </>
  );
}
