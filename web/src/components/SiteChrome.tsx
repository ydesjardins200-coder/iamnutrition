import Image from "next/image";
import Link from "next/link";
import footerDesktop from "@/assets/home/footer-desktop.webp";
import footerMobile from "@/assets/home/footer-mobile.jpg";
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
  { title: "Professionnels", links: [["/professionnels", "Portail pro"], ["/professionnels#acces", "Demander un accès"]] },
  { title: "Entreprise", links: [["/a-propos", "À propos"], ["/contact", "Contact"]] },
  { title: "Légal", links: [["/confidentialite", "Confidentialité"], ["/conditions", "Conditions d'utilisation"], ["/avis-legal", "Avis légal"]] },
];

/** "Evergreen Signature" footer: mountains and lake at sunset, fading into spruce green. */
export function SiteFooter() {
  return (
    <footer className="relative isolate mt-28 overflow-hidden bg-[#0a2a1e] text-white">
      {/* Background without text (lazy loaded) + legibility overlay */}
      <div aria-hidden className="absolute inset-0 -z-10">
        <Image src={footerDesktop} alt="" fill sizes="100vw" quality={80} className="hidden object-cover object-top md:block" />
        <Image src={footerMobile} alt="" fill sizes="100vw" quality={78} className="object-cover object-top md:hidden" />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(10,42,30,0)_0%,rgba(10,42,30,.2)_22%,rgba(10,42,30,.82)_44%,#0a2a1e_62%)] md:bg-[linear-gradient(180deg,rgba(10,42,30,0)_0%,rgba(10,42,30,.25)_28%,rgba(10,42,30,.85)_52%,#0a2a1e_72%)]" />
      </div>

      <div className="mx-auto w-full max-w-[1280px] px-6 pt-52 sm:px-8 md:pt-56 lg:px-12">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)] lg:gap-16">
          <div className="flex flex-col gap-5">
            <Logo light height={64} className="self-start" />
            <div className="max-w-sm">
              <p className="font-display text-xl font-semibold text-white">Nutrition, entraînement et habitudes.</p>
              <p className="mt-2 text-base text-sprout/85">Conçu au Québec, avec les valeurs nutritives de Santé Canada.</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-4">
            {FOOTER.map((col) => (
              <nav key={col.title} aria-label={col.title} className="flex flex-col">
                <h2 className="text-sm font-bold uppercase tracking-[0.12em] text-[#9fdc76]">{col.title}</h2>
                <ul className="mt-3 flex flex-col">
                  {col.links.map(([href, label]) => (
                    <li key={label}>
                      <Link href={href} className="inline-flex min-h-11 items-center rounded text-[0.98rem] text-sprout transition-colors hover:text-white hover:underline hover:decoration-[#9fdc76] hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9fdc76]">
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/15 py-7 text-sm text-sprout/80 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-x-8">
          <span className="text-white/90">© {new Date().getFullYear()} {SITE.name}</span>
          <span className="max-w-xl">Les recommandations de l&apos;application ne remplacent pas l&apos;avis d&apos;un professionnel de la santé.</span>
          <span className="inline-flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 120 120" aria-hidden><path d="M101 13C52 18 18 43 20 77c1 21 24 33 43 24 28-13 38-54 38-88Z" fill="#A5DC88" /><path d="M17 107C36 72 59 51 89 31" stroke="#12372A" strokeWidth="9" fill="none" strokeLinecap="round" /></svg>
            Conçu au Québec
          </span>
        </div>
      </div>
    </footer>
  );
}
