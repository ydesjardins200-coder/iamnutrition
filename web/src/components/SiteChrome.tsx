import Link from "next/link";
import { SITE } from "@/lib/site";

/** Provisional mark: a "plate" split into the three macro colors. */
export function PlateMark({ size = 28 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/icon.svg" alt="" width={size} height={size} />
  );
}

export function Logo({ className = "", light = false }: { className?: string; light?: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-2.5 ${className}`} aria-label="I AM NUTRITION, accueil">
      <PlateMark />
      <span className={`font-display text-[1.15rem] font-extrabold tracking-tight ${light ? "text-white" : "text-spruce"}`}>
        I AM <span className="font-semibold">nutrition</span>
      </span>
    </Link>
  );
}

const NAV = [
  { href: "/fonctionnalites", label: "Fonctionnalités" },
  { href: "/professionnels", label: "Professionnels" },
  { href: "/tarifs", label: "Tarifs" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/90 backdrop-blur">
      <div className="container-site flex items-center justify-between gap-4 py-3">
        <Logo />
        <nav className="hidden items-center gap-7 text-[0.95rem] md:flex" aria-label="Navigation principale">
          {NAV.map((n) => <Link key={n.href} href={n.href} className="text-muted hover:text-spruce">{n.label}</Link>)}
          <Link href="/connexion" className="text-muted hover:text-spruce">Connexion</Link>
          <Link href="/calculateur" className="btn-primary !py-2">Calculer mes besoins</Link>
        </nav>
        <details className="group relative md:hidden">
          <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-surface" aria-label="Menu">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M2 5h14M2 9h14M2 13h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </summary>
          <div className="absolute right-0 top-12 flex w-64 flex-col gap-1 rounded-2xl border border-line bg-surface p-3 shadow-xl">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 hover:bg-sprout-2">{n.label}</Link>)}
            <Link href="/connexion" className="rounded-lg px-3 py-2 hover:bg-sprout-2">Connexion</Link>
            <Link href="/calculateur" className="btn-primary mt-2">Calculer mes besoins</Link>
          </div>
        </details>
      </div>
    </header>
  );
}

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
          <Logo light />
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
