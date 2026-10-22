import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "À propos",
  description: "I AM NUTRITION est né d'une méthode utilisée en consultation, transformée en application pour tout le monde.",
  alternates: { canonical: "/a-propos" },
};

const VALUES = [
  { title: "Des chiffres qu'on peut expliquer", text: "Chaque recommandation vient d'une formule reconnue. Tu peux voir d'où vient ton chiffre.", icon: "M4 3h16v18H4zM8 8h8M8 12h2M14 12h2M8 16h2M14 16h2" },
  { title: "Des aliments d'ici", text: "Les valeurs nutritives viennent de Santé Canada, avec des portions qu'on utilise vraiment dans une cuisine.", icon: "M5 19c0-8 5.5-13 14-14-.5 8.5-5.5 13.5-14 14ZM5 19c3-4 6-7 10-9" },
  { title: "Pas de régime miracle", text: "On vise des habitudes qui durent, pas une perte de poids rapide qu'on reprend en trois mois.", icon: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" },
];

export default function AboutPage() {
  return (
    <div className="relative isolate overflow-hidden">
      <div aria-hidden className="features-v2 absolute inset-0 -z-10" />
      <section className="mx-auto max-w-[1240px] px-6 pb-12 pt-12 sm:px-8 lg:pt-20">
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-leaf">À propos</p>
        <h1 className="mt-3 max-w-3xl font-display text-[2.3rem] font-extrabold leading-[1.06] text-spruce sm:text-5xl lg:text-6xl">Une méthode de consultation, devenue une app.</h1>
        <p className="mt-5 max-w-2xl text-lg text-spruce/75">I AM NUTRITION part du travail fait avec des clients en consultation : évaluer, calculer les besoins, bâtir un plan de repas, puis ajuster. On a transformé cette démarche en application pour que tout le monde y ait accès.</p>
      </section>

      <section className="mx-auto grid max-w-[1240px] gap-4 px-6 sm:px-8 md:grid-cols-3">
        {VALUES.map((v) => (
          <div key={v.title} className="plan-glass rounded-[26px] p-6">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sprout/70 text-spruce">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={v.icon} /></svg>
            </span>
            <h2 className="mt-4 font-display text-xl font-bold text-spruce">{v.title}</h2>
            <p className="mt-2 text-spruce/75">{v.text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto mt-14 max-w-[1240px] px-6 sm:px-8" aria-labelledby="sources">
        <div className="rounded-[26px] bg-white/70 p-6 ring-1 ring-white sm:p-8">
          <h2 id="sources" className="font-display text-2xl font-bold text-spruce">Nos sources</h2>
          <ul className="mt-4 max-w-3xl space-y-3 text-spruce/80">
            <li>
              Valeurs nutritives des aliments : <a className="underline" href="https://www.canada.ca/fr/sante-canada/services/aliments-nutrition/saine-alimentation/donnees-nutritionnelles/fichier-canadien-elements-nutritifs.html" target="_blank" rel="noopener noreferrer">Fichier canadien sur les éléments nutritifs</a>,
              Santé Canada. Contient de l&apos;information visée par la <a className="underline" href="https://ouvert.canada.ca/fr/licence-du-gouvernement-ouvert-canada" target="_blank" rel="noopener noreferrer">Licence du gouvernement ouvert – Canada</a>.
            </li>
            <li>Métabolisme de base : équation de Mifflin-St Jeor, avec des facteurs d&apos;activité usuels (estimations).</li>
            <li>Les recommandations de l&apos;application sont générales et ne remplacent pas l&apos;avis d&apos;un professionnel de la santé.</li>
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-[1240px] px-6 pb-8 pt-14 sm:px-8">
        <div className="flex flex-col items-start gap-6 rounded-[32px] bg-[radial-gradient(circle_at_85%_15%,#2f6e48,#12372a_55%,#0b2419)] p-8 text-white shadow-[0_40px_80px_-40px_rgba(6,24,17,.8)] sm:p-12 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="max-w-xl font-display text-3xl font-bold">Commence par connaître tes besoins.</h2>
            <p className="mt-2 text-sprout/85">Deux minutes, gratuit, sans compte. Une question? <Link href="/contact" className="underline">Écris-nous</Link>.</p>
          </div>
          <Link href="/calculateur" className="btn-light min-h-12 shrink-0 !px-7">Calculer mes besoins</Link>
        </div>
      </section>
    </div>
  );
}
