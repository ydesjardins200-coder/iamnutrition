import Link from "next/link";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`flex items-center gap-2 font-extrabold tracking-tight text-ink ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" width={28} height={28} />
      <span>I AM <span className="text-brand">NUTRITION</span></span>
    </Link>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Logo />
        <nav className="flex items-center gap-1 text-sm sm:gap-4">
          <Link href="/calculateur" className="hidden px-2 py-1 text-muted hover:text-ink sm:inline">Calculateur</Link>
          <Link href="/tarifs" className="px-2 py-1 text-muted hover:text-ink">Tarifs</Link>
          <Link href="/connexion" className="px-2 py-1 text-muted hover:text-ink">Connexion</Link>
          <Link href="/inscription" className="btn-primary !px-4 !py-2">Commencer</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:justify-between">
        <span>© {new Date().getFullYear()} I AM NUTRITION</span>
        <span>Les recommandations ne remplacent pas un avis médical.</span>
      </div>
    </footer>
  );
}
