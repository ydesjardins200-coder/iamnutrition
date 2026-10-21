import Link from "next/link";
import { SITE } from "@/lib/site";
import { BrandLogo } from "./BrandLogo";

export function Logo({ className = "", light = false, height = 40 }: { className?: string; light?: boolean; height?: number }) {
  return (
    <Link href="/" className={`flex items-center ${className}`} aria-label="I AM NUTRITION, accueil">
      <BrandLogo light={light} height={height} />
    </Link>
  );
}

export { SiteHeader } from "./SiteHeader";

const FOOTER = [
  { title: "Produit", links: [["/fonctionnalites", "Fonctionnalités"], ["/calculateur", "Calculateur"], ["/tarifs", "Tarifs"]] },
  { title: "Professionnels", links: [["/professionnels", "Portail pro"], ["/contact", "Demander un accès"]] },
  { title: "Entreprise", links: [["/a-propos", "À propos"], ["/contact", "Contact"]] },
  { title: "Légal", links: [["/confidentialite", "Confidentialité"], ["/conditions", "Conditions d'utilisation"]] },
];

export function SiteFooter() {
  return (
    <footer className="mt-28 bg-spruce text-sprout">
      <div className="container-site grid grid-cols-2 gap-x-6 gap-y-10 py-14 md:grid-cols-[1.3fr_repeat(4,1fr)]">
        <div className="col-span-2 flex flex-col gap-4 md:col-span-1">
          <Logo light height={52} />
          <p className="max-w-xs text-sm text-sprout/75">
            Nutrition, entraînement et habitudes. Conçu au Québec, avec les valeurs nutritives de Santé Canada.
          </p>
        </div>
        {FOOTER.map((col) => (
          <div key={col.title} className="flex flex-col gap-2.5 text-sm">
            <div className="font-semibold text-white">{col.title}</div>
            {col.links.map(([href, label]) => <Link key={label} href={href} className="text-sprout/75 hover:text-white">{label}</Link>)}
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-site flex flex-col gap-2 py-6 text-xs text-sprout/60 sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} {SITE.name}</span>
          <span>Les recommandations de l&apos;application ne remplacent pas l&apos;avis d&apos;un professionnel de la santé.</span>
        </div>
      </div>
    </footer>
  );
}
