import type { Metadata } from "next";
import Link from "next/link";
import { isPlaceholder, SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description: "Joindre l'équipe d'I AM NUTRITION : soutien, accès professionnel, partenariats.",
  alternates: { canonical: "/contact" },
};

const ICONS = {
  help: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01",
  pro: "M8 8a3 3 0 1 0 0-.01M2 20v-2a6 6 0 0 1 12 0v2M16 9a2.5 2.5 0 1 0 0-.01M14 15a5 5 0 0 1 8 4v1",
  hand: "M7 11V6a2 2 0 0 1 4 0v4M11 10V4a2 2 0 0 1 4 0v6M15 10V6a2 2 0 0 1 4 0v8a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3.5L3 14a2 2 0 0 1 3.4-2L7 13",
};

export default function ContactPage() {
  const ready = !isPlaceholder(SITE.email);
  const mail = (subject: string) => `mailto:${SITE.email}?subject=${encodeURIComponent(subject)}`;
  const topics = [
    { icon: ICONS.pro, title: "Accès professionnel", text: "Nutritionniste, kinésiologue, entraîneur ou autre intervenant? Demande ton accès au portail pro.",
      cta: { href: "/professionnels#acces", label: "Remplir le formulaire" } },
    { icon: ICONS.help, title: "Soutien", text: "Une question sur ton compte, ton abonnement ou un calcul? Les réponses aux questions fréquentes sont sur la page Tarifs.",
      cta: ready ? { href: mail("Soutien"), label: "Écrire au soutien" } : { href: "/tarifs#faq", label: "Voir les questions fréquentes" } },
    { icon: ICONS.hand, title: "Partenariats et médias", text: "Gyms, entreprises, entrevues : parlons-en.",
      cta: ready ? { href: mail("Partenariat"), label: "Nous écrire" } : null },
  ];
  return (
    <div className="relative isolate overflow-hidden">
      <div aria-hidden className="features-v2 absolute inset-0 -z-10" />
      <section className="mx-auto max-w-[1240px] px-6 pb-10 pt-12 sm:px-8 lg:pt-20">
        <p className="text-[0.8rem] font-bold uppercase tracking-[0.14em] text-leaf-dark">Contact</p>
        <h1 className="mt-3 font-display text-[2.4rem] font-extrabold leading-[1.05] text-spruce sm:text-5xl lg:text-6xl">Nous joindre</h1>
        <p className="mt-4 max-w-xl text-lg text-spruce/75">
          {ready ? <>Écris-nous à <a href={`mailto:${SITE.email}`} className="font-semibold text-spruce underline">{SITE.email}</a>. On répond en général dans un jour ouvrable.</> : "Choisis le sujet qui te concerne. Notre adresse courriel sera ajoutée ici sous peu."}
        </p>
      </section>
      <section className="mx-auto grid max-w-[1240px] gap-4 px-6 pb-16 sm:px-8 md:grid-cols-3">
        {topics.map((t) => (
          <div key={t.title} className="plan-glass flex flex-col rounded-[26px] p-6">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-sprout-2 text-spruce">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={t.icon} /></svg>
            </span>
            <h2 className="mt-4 font-display text-xl font-bold text-spruce">{t.title}</h2>
            <p className="mt-2 text-spruce/75">{t.text}</p>
            {t.cta
              ? <div className="mt-auto pt-5"><Link href={t.cta.href} className="btn-ghost min-h-11 border-white bg-white/80 !px-5">{t.cta.label}</Link></div>
              : <p className="mt-auto pt-5 text-sm text-spruce/55">Adresse courriel bientôt disponible.</p>}
          </div>
        ))}
      </section>
      <p className="mx-auto max-w-[1240px] px-6 pb-8 text-sm text-spruce/65 sm:px-8">
        Pour une question sur tes renseignements personnels, consulte notre <Link className="underline" href="/confidentialite">politique de confidentialité</Link>.
      </p>
    </div>
  );
}
