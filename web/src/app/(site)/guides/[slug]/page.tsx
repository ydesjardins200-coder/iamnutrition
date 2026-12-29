import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Faq } from "@/components/Faq";
import { CONTENT } from "@/components/guides/content";
import { FinalCta } from "@/components/home/HomeClosing";
import { ArrowIcon } from "@/components/home/fx";
import { PageHero } from "@/components/marketing/PageHero";
import { GUIDES, guideBySlug } from "@/lib/guides";
import { SITE } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;
export const generateStaticParams = () => GUIDES.map((g) => ({ slug: g.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = guideBySlug((await params).slug);
  return g ? { title: g.title, description: g.description, alternates: { canonical: `/guides/${g.slug}` } } : {};
}

/** A guide: the answer first, the tables, the questions, then the calculator. Written at build time. */
export default async function GuidePage({ params }: Props) {
  const g = guideBySlug((await params).slug);
  if (!g) notFound();
  const { Body, faq } = CONTENT[g.slug];
  const url = `${SITE.url}/guides/${g.slug}`;
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebPage", "@id": url, url, name: g.title, description: g.description, inLanguage: "fr-CA", isPartOf: { "@id": `${SITE.url}/#site` } },
      { "@type": "FAQPage", "@id": `${url}#questions`, inLanguage: "fr-CA", mainEntity: faq.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) },
    ],
  };
  return (
    <div className="relative">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <PageHero compact kicker="Guide" lines={[...g.lines]} accent={g.accent} lead={g.description} primary={{ href: "/calculateur", label: "Calculer mon chiffre" }} ticks={["Gratuit", "Sans compte", "Deux minutes"]} />
      <div className="mx-auto grid w-full max-w-[1240px] gap-12 px-5 pb-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-16">
      <article className="flex min-w-0 flex-col gap-12">
        <Body />
        <div className="lg:hidden"><CalculatorCard /></div>
        <section aria-labelledby="questions" className="flex flex-col gap-4">
          <h2 id="questions" className="font-display text-[1.7rem] font-bold leading-tight sm:text-[2.1rem]">Questions fréquentes</h2>
          <Faq items={faq} />
        </section>
        <nav aria-label="Autres guides" className="flex flex-col gap-2">
          <h2 className="font-display text-xl font-bold">À lire aussi</h2>
          <ul className="flex flex-col">
            {GUIDES.filter((x) => x.slug !== g.slug).map((x) => (
              <li key={x.slug}><Link href={`/guides/${x.slug}`} className="inline-flex min-h-11 items-center gap-2 font-semibold text-leaf-dark underline-offset-4 hover:underline">{x.title} <ArrowIcon size={14} /></Link></li>
            ))}
          </ul>
        </nav>
        <p className="border-t border-line pt-6 text-[0.85rem] leading-relaxed text-[#44604f]">
          Information générale pour des adultes en santé. Elle ne remplace pas l&apos;avis d&apos;une nutritionniste ou d&apos;un médecin. Voir l&apos;<Link href="/avis-legal" className="underline">avis légal</Link>.
        </p>
      </article>
      <aside aria-label="Calculateur" className="sticky top-28 hidden lg:block"><CalculatorCard /></aside>
      </div>
      <FinalCta title="Ton chiffre, puis ta journée." text="Crée ton compte gratuit : ton journal suit tes calories et tes macros pour toi." />
    </div>
  );
}

/** Under the text on a phone, beside it on a computer. */
function CalculatorCard() {
  return (
      <Link href="/calculateur" className="group flex flex-col gap-2 rounded-[26px] bg-spruce p-6 text-white transition hover:bg-spruce-2 sm:p-7">
        <span className="font-display text-[1.6rem] font-bold leading-tight">Et toi, c&apos;est combien?</span>
        <span className="text-sprout">Âge, taille, poids, activité, objectif : tu repars avec tes calories, tes macros, ton eau et tes fibres.</span>
        <span className="mt-2 inline-flex items-center gap-2 font-semibold">Ouvrir le calculateur <span className="transition-transform duration-300 group-hover:translate-x-1.5"><ArrowIcon size={16} /></span></span>
      </Link>
  );
}
