import Link from "next/link";
import { Faq } from "@/components/Faq";
import { HeroCalculator } from "@/components/HeroCalculator";
import { IconCheck, IconDatabase, IconDrop, IconBell, IconOffline, IconRecipe, IconRefresh, IconScan, IconShield, IconTarget } from "@/components/Icons";
import { CommunityScreen, HabitsScreen, IntegrationsScreen, LogScreen, PlanScreen, ProgressScreen } from "@/components/PhoneScreens";
import { PlanCards } from "@/components/PlanCards";
import { FREE_FEATURES, SUPPLEMENTS } from "@/lib/content";

const SCREENS = [
  { Screen: LogScreen, title: "Suivi alimentaire", text: "Note ce que tu manges en quelques secondes : recherche ou code-barres." },
  { Screen: PlanScreen, title: "Plans de repas", text: "Un plan pour la semaine, ajusté à tes besoins, avec ta liste d'épicerie." },
  { Screen: HabitsScreen, title: "Habitudes", text: "Eau, pas, protéines, sommeil : coche tes habitudes et garde ta série." },
  { Screen: ProgressScreen, title: "Progrès", text: "Ton poids et ta composition dans le temps, pour ajuster ton plan." },
  { Screen: CommunityScreen, title: "Communauté", text: "Partage tes repas, suis tes amis et embarque dans des défis." },
  { Screen: IntegrationsScreen, title: "Intégrations", text: "Garmin, Fitbit, Strava et Oura : ton activité entre toute seule." },
];

const FEATURES = [
  { Icon: IconScan, title: "Scan des aliments", text: "Le code-barres remplit l'aliment pour toi." },
  { Icon: IconDatabase, title: "Aliments d'ici", text: "Plus de 1 100 aliments avec les valeurs de Santé Canada." },
  { Icon: IconRecipe, title: "Recettes", text: "Des recettes simples qui respectent tes macros." },
  { Icon: IconDrop, title: "Eau et sommeil", text: "Ta cible d'eau selon ton poids, tes heures de sommeil." },
  { Icon: IconBell, title: "Rappels", text: "Un rappel au bon moment pour boire, manger ou te peser." },
  { Icon: IconTarget, title: "Objectifs", text: "Perdre, maintenir ou prendre de la masse : ton plan suit." },
  { Icon: IconOffline, title: "Hors ligne", text: "Ton plan reste accessible même sans réseau." },
  { Icon: IconShield, title: "Données protégées", text: "Chiffrées, jamais vendues, supprimables en tout temps." },
  { Icon: IconRefresh, title: "Mises à jour", text: "De nouvelles recettes et fonctions régulièrement." },
];

const STEPS = [
  { title: "Parle-nous de toi", text: "Âge, poids, taille, activité et objectif. Deux minutes, pas plus." },
  { title: "Reçois tes cibles", text: "Calories, protéines, glucides, lipides, eau et fibres, calculés pour toi." },
  { title: "Suis ton plan", text: "Note tes repas, coche tes habitudes et regarde tes progrès semaine après semaine." },
];

export default function Home() {
  return (
    <>
      {/* Hero: the calculator, live */}
      <section className="relative overflow-hidden bg-spruce text-white">
        <div className="container-site grid items-center gap-12 pb-20 pt-14 lg:grid-cols-[1fr_minmax(0,520px)] lg:pb-24 lg:pt-20">
          <div className="flex flex-col gap-7">
            <h1 className="text-[2.6rem] font-extrabold sm:text-6xl">Mange selon tes besoins, pas selon une diète.</h1>
            <p className="max-w-[46ch] text-lg text-sprout/85">
              Ton âge, ton poids, ta taille et ton activité donnent tes calories et tes macros. I AM NUTRITION s&apos;en sert pour bâtir ton plan de repas, avec des aliments d&apos;ici.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/inscription" className="btn-light !px-6 !py-3">Créer mon compte gratuit</Link>
              <Link href="/tarifs" className="btn !px-6 !py-3 text-sprout ring-1 ring-white/25 hover:bg-white/10">Voir les forfaits</Link>
            </div>
            <ul className="flex flex-col gap-2 text-sm text-sprout/80 sm:flex-row sm:flex-wrap sm:gap-x-6">
              {["Gratuit pour commencer", "Aucune app à installer", "Conçu au Québec"].map((t) => (
                <li key={t} className="flex items-center gap-2 whitespace-nowrap"><IconCheck className="text-sprout" />{t}</li>
              ))}
            </ul>
          </div>
          <HeroCalculator />
        </div>
      </section>

      {/* The 6 sections from the mockup, as phone screens */}
      <section className="py-24" aria-labelledby="experience">
        <div className="container-site">
          <div className="max-w-2xl">
            <h2 id="experience" className="text-4xl font-bold sm:text-5xl">Tout ce qu&apos;il faut, dans ta poche.</h2>
            <p className="mt-4 text-lg text-muted">Nutrition, habitudes, progrès et motivation au même endroit. Sur ton téléphone ou ton ordinateur.</p>
          </div>
        </div>
        <div className="mt-12 overflow-x-auto pb-6 [scrollbar-width:thin]">
          <div className="container-site flex w-max gap-8">
            {SCREENS.map(({ Screen, title, text }) => (
              <figure key={title} className="flex w-[230px] flex-col gap-4">
                <Screen />
                <figcaption>
                  <div className="font-display text-lg font-bold">{title}</div>
                  <p className="text-sm text-muted">{text}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* How it works: a real sequence */}
      <section className="bg-sprout-2 py-24" aria-labelledby="etapes">
        <div className="container-site grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <h2 id="etapes" className="text-4xl font-bold sm:text-5xl">Trois étapes, et tu sais quoi manger.</h2>
          <ol className="flex flex-col gap-8">
            {STEPS.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[3.5rem_1fr] gap-4">
                <span className="font-display text-5xl font-extrabold leading-none text-leaf">{i + 1}</span>
                <div>
                  <h3 className="text-xl font-bold">{s.title}</h3>
                  <p className="mt-1 text-muted">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Key features */}
      <section className="py-24" aria-labelledby="fonctions">
        <div className="container-site">
          <h2 id="fonctions" className="max-w-xl text-4xl font-bold sm:text-5xl">Les détails qui font la différence.</h2>
          <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ Icon, title, text }) => (
              <div key={title} className="flex gap-4">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-sprout text-spruce"><Icon /></span>
                <div>
                  <h3 className="text-lg font-bold">{title}</h3>
                  <p className="text-muted">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Professionals */}
      <section className="container-site" aria-labelledby="pros">
        <div className="grid gap-10 overflow-hidden rounded-[32px] bg-spruce p-8 text-white sm:p-12 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <h2 id="pros" className="text-4xl font-bold">Tu accompagnes des clients?</h2>
            <p className="text-lg text-sprout/85">
              Le portail pro reprend la méthode utilisée en consultation : évaluation complète, calcul des besoins, plan de repas par équivalences et suivi des révisions.
            </p>
            <Link href="/professionnels" className="btn-light w-fit">Découvrir le portail pro</Link>
          </div>
          <ul className="flex flex-col gap-3 self-center text-sprout">
            {["Dossier pour chaque client", "Évaluation en 9 sections et questionnaires", "Plan de repas hebdomadaire ou par équivalences", "Suppléments recommandés", "Export PDF à remettre au client"].map((t) => (
              <li key={t} className="flex items-center gap-3 border-b border-white/10 pb-3"><IconCheck className="text-citrus" />{t}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Supplements (names only, no claims) */}
      <section className="py-24" aria-labelledby="supplements">
        <div className="container-site grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-center">
          <div>
            <h2 id="supplements" className="text-4xl font-bold">Les suppléments I AM NUTRITION et XPN.</h2>
            <p className="mt-4 text-lg text-muted">Selon ton profil et ton objectif, l&apos;app te suggère les produits pertinents et le bon moment pour les prendre. La boutique arrive bientôt.</p>
          </div>
          <ul className="flex flex-wrap gap-2.5">
            {SUPPLEMENTS.map((s) => (
              <li key={s} className="rounded-full border border-line bg-surface px-4 py-2 font-display font-semibold">{s}</li>
            ))}
          </ul>
        </div>
      </section>

      {/* Pricing */}
      <section className="bg-sprout-2 py-24" aria-labelledby="prix">
        <div className="container-site">
          <div className="grid gap-8 lg:grid-cols-[1fr_1fr] lg:items-end">
            <div>
              <h2 id="prix" className="text-4xl font-bold sm:text-5xl">Commence gratuitement.</h2>
              <p className="mt-4 text-lg text-muted">Passe à Premium quand tu veux ton plan de repas, les recettes et le coaching.</p>
            </div>
            <ul className="grid gap-2 text-sm sm:grid-cols-2">
              {FREE_FEATURES.map((f) => <li key={f} className="flex gap-2"><IconCheck className="mt-0.5 shrink-0 text-leaf" />{f}</li>)}
            </ul>
          </div>
          <div className="mt-12"><PlanCards /></div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-24" aria-labelledby="faq">
        <div className="container-site grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <h2 id="faq" className="text-4xl font-bold">Questions fréquentes</h2>
          <Faq />
        </div>
      </section>

      {/* Final CTA */}
      <section className="container-site">
        <div className="flex flex-col items-start gap-6 rounded-[32px] bg-leaf p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="max-w-xl text-4xl font-bold">Tes besoins en deux minutes. Gratuitement.</h2>
          <Link href="/calculateur" className="btn bg-white !px-6 !py-3 text-spruce hover:bg-sprout">Calculer mes besoins</Link>
        </div>
      </section>
    </>
  );
}
