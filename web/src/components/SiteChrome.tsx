import Link from "next/link";
import { GUIDES } from "@/lib/guides";
import { SITE } from "@/lib/site";
import { BrandLogo } from "./BrandLogo";
import { ConsentLink } from "./Measure";

export function Logo({ className = "", light = false, height = 40 }: { className?: string; light?: boolean; height?: number }) {
  return (
    <Link href="/" className={`flex items-center ${className}`} aria-label="I AM NUTRITION, accueil">
      <BrandLogo light={light} height={height} />
    </Link>
  );
}

export { SiteHeader } from "./SiteHeader";

const FOOTER = [
  { title: "L'app", links: [["/nutrition", "Nutrition"], ["/exercice", "Exercice"], ["/objectifs", "Objectifs et résultats"], ["/boutique", "Boutique"], ["/calculateur", "Calculateur"], ["/tarifs", "Tarifs"]] },
  { title: "Guides", links: GUIDES.map((g) => [`/guides/${g.slug}`, g.short]) },
  { title: "L'équipe", links: [["/a-propos", "À propos"], ["/professionnels", "Pour les pros"], ["/professionnels#acces", "Demander un accès pro"], ["/contact", "Contact"]] },
  { title: "Légal", links: [["/conditions", "Conditions d'utilisation"], ["/confidentialite", "Confidentialité"], ["/avis-legal", "Avis légal"]] },
];

/** Site footer: plain and light, the way the rest of the site breathes. */
export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface pb-10 pt-14">
      <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-10 px-5 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1fr] lg:gap-8">
          <div className="flex flex-col gap-4">
            <Logo height={50} className="self-start" />
            <p className="max-w-[26em] text-[0.95rem] leading-relaxed text-[#44604f]">Mange. Bouge. Complète. Un seul plan, pensé au Québec avec les valeurs nutritives de Santé Canada.</p>
          </div>
          {FOOTER.map((col) => (
            <nav key={col.title} aria-label={col.title} className="flex flex-col">
              <h2 className="text-[0.8rem] font-bold uppercase tracking-[0.1em] text-[#44604f]">{col.title}</h2>
              <ul className="mt-2 flex flex-col">
                {col.links.map(([href, label]) => (
                  <li key={label}>
                    <Link href={href} className="group inline-flex min-h-11 items-center text-[0.95rem] text-spruce transition-colors hover:text-leaf-dark">
                      <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1.5px] bg-[position:0_100%] bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_1.5px]">{label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="flex flex-col gap-2.5 border-t border-line pt-6 text-[0.85rem] leading-relaxed text-[#44604f]">
          <p className="max-w-[70em]">I AM NUTRITION donne de l&apos;information générale sur l&apos;alimentation et l&apos;activité physique. Les recommandations de l&apos;application ne remplacent pas l&apos;avis d&apos;un professionnel de la santé.</p>
          <p>© {new Date().getFullYear()} {SITE.name}. Tous droits réservés. <ConsentLink className="ml-2 min-h-11 underline hover:text-spruce" /></p>
        </div>
      </div>
    </footer>
  );
}
