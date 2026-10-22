"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandLogo } from "./BrandLogo";
import { CartButton } from "./shop/CartDrawer";

const NAV = [
  { href: "/fonctionnalites", label: "Fonctionnalités" },
  { href: "/professionnels", label: "Professionnels" },
  { href: "/tarifs", label: "Tarifs" },
];

/**
 * Site header. On the home page it is transparent over the hero photo (white text),
 * then becomes opaque on scroll. Elsewhere: sticky, pale background.
 */
export function SiteHeader() {
  const pathname = usePathname();
  // Transparent header over a full-screen photo hero.
  const overlay = pathname === "/";
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!overlay) return;
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [overlay]);

  const clear = overlay && !scrolled;
  const link = clear ? "text-white/90 hover:text-white" : "text-muted hover:text-spruce";

  return (
    <header
      className={`${overlay ? "fixed inset-x-0" : "sticky"} top-0 z-40 transition-colors duration-300 ${
        clear ? "bg-transparent" : "border-b border-line/70 bg-paper/92 backdrop-blur"
      }`}
    >
      {clear && <div className="pointer-events-none absolute inset-0 -z-10 h-32 bg-[linear-gradient(180deg,rgba(10,30,22,0.55),rgba(10,30,22,0))]" aria-hidden />}
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 px-5 py-3 sm:px-8 lg:px-12">
        <Link href="/" className="flex items-center" aria-label="I AM NUTRITION, accueil">
          <BrandLogo light={clear} height={46} />
        </Link>
        <nav className="hidden items-center gap-8 text-[0.95rem] lg:flex" aria-label="Navigation principale">
          {NAV.map((n) => <Link key={n.href} href={n.href} className={`inline-flex min-h-11 items-center ${link}`}>{n.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-5 lg:flex">
          <CartButton light={clear} />
          <Link href="/connexion" className={`inline-flex min-h-11 items-center text-[0.95rem] ${link}`}>Connexion</Link>
          <Link href="/calculateur" className="btn-primary min-h-11 !py-2 shadow-[0_8px_24px_-8px_rgba(62,142,65,0.7)]">Calculer mes besoins</Link>
        </div>
        <div className="flex items-center gap-2 lg:hidden">
        <CartButton light={clear} />
        <details className="group relative">
          <summary
            className={`flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full ${clear ? "bg-white/15 text-white ring-1 ring-white/40 backdrop-blur" : "border border-line bg-surface"}`}
            aria-label="Menu"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M2 5h14M2 9h14M2 13h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </summary>
          <div className="absolute right-0 top-13 flex w-64 flex-col gap-1 rounded-2xl border border-line bg-surface p-3 text-spruce shadow-xl">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2.5 hover:bg-sprout-2">{n.label}</Link>)}
            <Link href="/connexion" className="rounded-lg px-3 py-2.5 hover:bg-sprout-2">Connexion</Link>
            <Link href="/calculateur" className="btn-primary mt-2">Calculer mes besoins</Link>
          </div>
        </details>
        </div>
      </div>
    </header>
  );
}
