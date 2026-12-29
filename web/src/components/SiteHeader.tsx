"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { looksLikeMember } from "@/lib/carry";
import { BrandLogo } from "./BrandLogo";
import { CartButton } from "./shop/CartDrawer";

const NAV = [
  { href: "/nutrition", label: "Nutrition" },
  { href: "/exercice", label: "Exercice" },
  { href: "/objectifs", label: "Objectifs" },
  { href: "/boutique", label: "Produits" },
  { href: "/professionnels", label: "Pour les pros" },
  { href: "/tarifs", label: "Tarifs" },
];
/** These pages open on a full-width visual: the menu floats over it. Elsewhere it keeps its own line at the top. */
const OVER_PHOTO = ["/", "/fonctionnalites", "/nutrition", "/exercice", "/objectifs"];

/**
 * Site menu: a rounded bar that floats at the top of every page. It drops in on arrival, then tightens and
 * gains a deeper shadow once the page is scrolled. Under 1024 px the links fold behind a round button.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const overlay = OVER_PHOTO.includes(pathname);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => { setOpen(false); }, [pathname]);
  // A member logged in on this browser (a hint kept at login): their space, not "Se connecter" nor the sign-up.
  const [member, setMember] = useState(false);
  useEffect(() => { setMember(looksLikeMember()); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const link = "group relative inline-flex min-h-11 items-center text-[0.94rem] font-medium text-spruce transition-colors hover:text-leaf-dark";
  const underline = "absolute inset-x-0 bottom-2 h-0.5 origin-left scale-x-0 rounded-full bg-leaf transition-transform duration-300 ease-out group-hover:scale-x-100";

  return (
    <header className={`${overlay ? "fixed inset-x-0" : "sticky"} pointer-events-none top-0 z-40 px-3 pt-3 sm:px-6 lg:pt-4`}>
      <div className={`nav-drop pointer-events-auto relative mx-auto flex items-center gap-3 rounded-full border border-line py-2 pl-5 pr-2 backdrop-blur-xl transition-[max-width,box-shadow,background-color] duration-500 ease-out lg:gap-3 xl:gap-5 lg:py-2.5 lg:pl-7 lg:pr-3 ${
        scrolled ? "max-w-[1130px] bg-white/95 shadow-[0_18px_40px_-20px_rgba(18,55,42,.55)]" : "max-w-[1180px] bg-white/85 shadow-[0_10px_30px_-18px_rgba(18,55,42,.4)]"
      }`}>
        <Link href="/" className="flex items-center" aria-label="I AM NUTRITION, accueil">
          <BrandLogo height={38} />
        </Link>
        <nav className="hidden items-center gap-3 lg:flex xl:gap-5" aria-label="Navigation principale">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={link} aria-current={pathname === n.href ? "page" : undefined}>
              {n.label}<span aria-hidden className={`${underline} ${pathname === n.href ? "scale-x-100" : ""}`} />
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:gap-2.5">
          {member
            ? <Link href="/app" className={`${link} px-2 max-[359px]:hidden lg:hidden`}>Mon espace</Link>
            : <Link href="/connexion" className={`${link} px-2 max-[359px]:hidden lg:px-1 xl:px-3`}>Se connecter</Link>}
          <CartButton />
          <Link href={member ? "/app" : "/inscription"} className="home-sheen hidden min-h-12 items-center rounded-full bg-leaf-dark px-6 text-[0.94rem] font-semibold text-white transition-colors hover:bg-spruce lg:inline-flex">
            {member ? "Mon espace" : <><span className="xl:hidden">Commencer</span><span className="hidden xl:inline">Commencer gratuitement</span></>}
          </Link>
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="menu-site" aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            className="grid h-11 w-11 place-items-center rounded-full bg-spruce text-white lg:hidden">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path className="origin-center transition-transform duration-300" style={{ transform: open ? "rotate(45deg) translateY(4px)" : "none" }} d="M4 8h16" />
              <path className="origin-center transition-transform duration-300" style={{ transform: open ? "rotate(-45deg) translateY(-4px)" : "none" }} d="M4 16h16" />
            </svg>
          </button>
        </div>

        <AnimatePresence>
          {open && (
            <motion.div id="menu-site" initial={{ opacity: 0, y: -10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
              className="absolute inset-x-0 top-[calc(100%+10px)] flex origin-top flex-col gap-1 rounded-[26px] border border-line bg-surface p-3 text-spruce shadow-[0_24px_50px_-24px_rgba(18,55,42,.6)] lg:hidden">
              {(member ? NAV : [...NAV, { href: "/connexion", label: "Se connecter" }]).map((n, i) => (
                <motion.div key={n.href} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: 0.04 * i }}>
                  <Link href={n.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center rounded-2xl px-4 text-base font-medium hover:bg-sprout-2">{n.label}</Link>
                </motion.div>
              ))}
              <Link href={member ? "/app" : "/inscription"} onClick={() => setOpen(false)} className="mt-2 inline-flex min-h-[52px] items-center justify-center rounded-full bg-leaf-dark text-base font-semibold text-white">{member ? "Ouvrir mon espace" : "Commencer gratuitement"}</Link>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
}
