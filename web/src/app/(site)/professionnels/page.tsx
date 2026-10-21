import type { Metadata } from "next";
import Link from "next/link";
import { IconCheck } from "@/components/Icons";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = {
  title: "Professionnels",
  description: "Le portail pro pour kinésiologues, entraîneurs et intervenants en nutrition : évaluation, calcul des besoins, plans de repas et suivi des clients.",
};

const WORKFLOW = [
  { title: "Évaluation", text: "Le client remplit l'évaluation en 9 sections et le questionnaire sur ses habitudes alimentaires, sur son téléphone ou avec toi en rencontre." },
  { title: "Calcul", text: "Ses besoins en calories, macros, eau et fibres sont calculés tout de suite, avec la dépense de ses entraînements." },
  { title: "Plan de repas", text: "Tu bâtis son plan de la semaine, ou un plan d'une journée par équivalences. Les totaux se comparent à ses cibles pendant que tu travailles." },
  { title: "Suivi", text: "À chaque révision, le client répond au questionnaire de suivi et tu ajustes son plan à partir de ses résultats." },
];

const INCLUDED = [
  "Un dossier par client",
  "Évaluation complète et questionnaires de suivi",
  "Plan hebdomadaire et plan par équivalences",
  "Liste de plus de 1 100 aliments, triés par groupe",
  "Index glycémique et tableaux d'équivalences",
  "Suppléments recommandés par client",
  "Export PDF du plan, à remettre au client",
  "Accès Premium pour toi",
];

export default function ProsPage() {
  return (
    <>
      <PageHeader
        title="Ta méthode, sans le fichier Excel."
        lead="Le portail pro reprend la démarche utilisée en consultation : de l'évaluation au plan de repas, jusqu'au suivi des révisions. Tes clients voient leur plan dans l'app."
      >
        <div className="flex flex-wrap gap-3">
          <Link href="/contact" className="btn-primary !px-6 !py-3">Demander un accès pro</Link>
          <Link href="/fonctionnalites" className="btn-ghost !px-6 !py-3">Voir l&apos;app client</Link>
        </div>
      </PageHeader>

      <section className="container-site">
        <ol className="grid gap-px overflow-hidden rounded-[28px] bg-line md:grid-cols-4">
          {WORKFLOW.map((w, i) => (
            <li key={w.title} className="flex flex-col gap-3 bg-surface p-7">
              <span className="font-display text-4xl font-extrabold text-leaf">{i + 1}</span>
              <h2 className="text-xl font-bold">{w.title}</h2>
              <p className="text-muted">{w.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="container-site mt-24 grid gap-10 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h2 className="text-4xl font-bold">Ce qui est inclus</h2>
          <p className="mt-4 text-lg text-muted">
            Les calculs sont identiques à ceux de la méthode d&apos;origine : chaque formule a été vérifiée contre le fichier de travail, au centième près.
          </p>
        </div>
        <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {INCLUDED.map((t) => <li key={t} className="flex gap-3"><IconCheck className="mt-1 shrink-0 text-leaf" />{t}</li>)}
        </ul>
      </section>

      <section className="container-site mt-24">
        <div className="flex flex-col items-start gap-6 rounded-[32px] bg-spruce p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-4xl font-bold">Le portail pro ouvre bientôt.</h2>
            <p className="mt-3 max-w-xl text-sprout/85">Écris-nous pour faire partie des premiers professionnels à l&apos;utiliser.</p>
          </div>
          <Link href="/contact" className="btn-light !px-6 !py-3">Demander un accès pro</Link>
        </div>
      </section>
    </>
  );
}
