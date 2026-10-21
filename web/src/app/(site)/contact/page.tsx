import type { Metadata } from "next";
import Link from "next/link";
import { Fill } from "@/components/LegalNotice";
import { PageHeader } from "@/components/PageHeader";
import { isPlaceholder, SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Écris à l'équipe d'I AM NUTRITION : soutien, accès professionnel, partenariats.",
};

const TOPICS = [
  { title: "Soutien", text: "Un problème avec ton compte ou ton abonnement?", subject: "Soutien" },
  { title: "Accès professionnel", text: "Kinésiologue, entraîneur ou intervenant en nutrition? Remplis le formulaire sur la page Professionnels.", subject: "Accès professionnel" },
  { title: "Partenariats et médias", text: "Gyms, entreprises, entrevues.", subject: "Partenariat" },
];

export default function ContactPage() {
  const ready = !isPlaceholder(SITE.email);
  return (
    <>
      <PageHeader title="Nous joindre" lead={<>Écris-nous à <strong><Fill v={SITE.email} /></strong>. On répond en général dans un jour ouvrable.</>} />
      <section className="container-site grid gap-4 md:grid-cols-3">
        {TOPICS.map((t) => (
          <div key={t.title} className="flex flex-col gap-3 rounded-3xl border border-line bg-surface p-6">
            <h2 className="text-xl font-bold">{t.title}</h2>
            <p className="text-muted">{t.text}</p>
            {ready
              ? <a className="btn-ghost mt-auto w-fit" href={`mailto:${SITE.email}?subject=${encodeURIComponent(t.subject)}`}>Écrire un courriel</a>
              : <span className="mt-auto text-sm text-muted">Courriel à venir</span>}
          </div>
        ))}
      </section>
      <p className="container-site mt-10 text-sm text-muted">
        Pour une question sur tes renseignements personnels, consulte notre <Link className="underline" href="/confidentialite">politique de confidentialité</Link>.
      </p>
    </>
  );
}
