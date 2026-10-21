import Link from "next/link";
import { PLANS } from "@/lib/format";

const SECTIONS = [
  { n: 1, title: "Suivi alimentaire", text: "Enregistre facilement tout ce que tu manges, par recherche ou en scannant le code-barres." },
  { n: 2, title: "Plans personnalisés", text: "Des plans de repas adaptés à toi, chaque semaine, avec ta liste d'épicerie." },
  { n: 3, title: "Motivation & habitudes", text: "Développe de bonnes habitudes : eau, pas, protéines, sommeil. Et reste motivé." },
  { n: 4, title: "Progrès & analyses", text: "Visualise ton poids, ta composition et tes calories, et ajuste ton plan." },
  { n: 5, title: "Communauté", text: "Échange, inspire-toi et partage tes réussites." },
  { n: 6, title: "Intégrations", text: "Connecte Garmin, Fitbit, Strava ou Oura. Tes données se synchronisent." },
];

export default function Home() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-14 md:grid-cols-[1.2fr_1fr] md:pt-24">
        <div className="flex flex-col gap-6">
          <span className="w-fit rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong">
            Nutrition · Entraînement · Habitudes
          </span>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Ton plan nutritionnel, <span className="text-brand">100&nbsp;% personnalisé</span>.
          </h1>
          <p className="max-w-xl text-lg text-muted">
            Basé sur la science, pensé pour la vraie vie. Des résultats durables, pas des solutions à court terme.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/calculateur" className="btn-primary">Calculer mes besoins gratuitement</Link>
            <Link href="/tarifs" className="btn-ghost">Voir les forfaits</Link>
          </div>
        </div>
        <div className="card flex flex-col gap-3 self-center">
          <div className="text-sm font-semibold text-muted">Exemple : ta journée</div>
          {[
            ["Calories", "2 109 kcal"],
            ["Protéines", "98 à 147 g"],
            ["Glucides", "237 à 343 g"],
            ["Lipides", "47 à 82 g"],
            ["Eau", "2,7 L"],
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between border-b border-line pb-2 last:border-0">
              <span className="text-muted">{k}</span>
              <span className="font-semibold tabular-nums">{v}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4">
        <h2 className="mb-6 text-2xl font-bold">Une expérience complète et fluide</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SECTIONS.map((s) => (
            <div key={s.n} className="card flex flex-col gap-2">
              <span className="text-xs font-bold text-brand">{s.n}.</span>
              <h3 className="font-semibold">{s.title}</h3>
              <p className="text-sm text-muted">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-4">
        <div className="card flex flex-col items-start gap-4 bg-brand-soft !border-brand/20 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold">Premium à partir de {PLANS[2].perMonth}</h2>
            <p className="text-sm text-muted">Plans de repas, analyses avancées, recettes exclusives et coaching personnalisé.</p>
          </div>
          <Link href="/tarifs" className="btn-primary">Voir les forfaits</Link>
        </div>
      </section>
    </>
  );
}
