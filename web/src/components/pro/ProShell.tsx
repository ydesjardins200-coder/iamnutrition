"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Card, ICONS, Ico } from "../app/ui";
import { BrandLogo } from "../BrandLogo";
import { useMe } from "../MeProvider";

/** Pro portal frame. Only for the "pro" or "admin" role; hidden when printing. */
export function ProShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me } = useMe();
  const isAdmin = me.roles.includes("admin");
  const allowed = isAdmin || me.roles.includes("pro");
  const nav = [
    { href: "/pro", label: "Clients", icon: ICONS.pro, active: path === "/pro" || path.startsWith("/pro/clients") },
    { href: "/pro/references", label: "Références", icon: ICONS.form, active: path.startsWith("/pro/references") },
    ...(isAdmin ? [{ href: "/pro/modeles", label: "Plans types", icon: ICONS.planMeal, active: path.startsWith("/pro/modeles") }] : []),
    ...(isAdmin ? [{ href: "/pro/demandes", label: "Demandes d'accès", icon: ICONS.note, active: path.startsWith("/pro/demandes") }] : []),
  ];
  async function logout() { await api.logout().catch(() => {}); router.replace("/"); router.refresh(); }

  if (!allowed) return (
    <div className="app-bg grid min-h-dvh place-items-center p-4">
      <Card className="max-w-md text-center">
        <h1 className="font-display text-2xl font-bold">Accès réservé aux professionnels</h1>
        <p className="mt-2 text-spruce/70">Ton compte n&apos;a pas encore l&apos;accès pro. Fais une demande : on t&apos;écrit dès qu&apos;elle est acceptée.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/professionnels#acces" className="btn-primary min-h-11 !px-5">Demander un accès</Link>
          <Link href="/app" className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5">Mon espace</Link>
        </div>
      </Card>
    </div>
  );

  return (
    <div className="app-bg min-h-dvh text-spruce lg:grid lg:grid-cols-[248px_1fr] print:block print:bg-white">
      <aside className="sticky top-0 hidden h-dvh flex-col bg-spruce px-4 py-6 text-white lg:flex print:hidden">
        <Link href="/pro" className="px-3" aria-label="Portail pro, accueil"><BrandLogo height={38} light /></Link>
        <p className="mt-2 px-3 text-xs font-semibold uppercase tracking-[0.14em] text-sprout/70">Portail pro</p>
        <nav aria-label="Portail pro" className="mt-8 flex flex-col gap-1">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold ${n.active ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white"}`}>
              <Ico d={n.icon} />{n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-white/10 pt-4">
          <Link href="/app" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-white/70 hover:bg-white/[0.06] hover:text-white"><Ico d={ICONS.back} />Mon espace</Link>
          <button type="button" onClick={logout} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-white/70 hover:bg-white/[0.06] hover:text-white"><Ico d={ICONS.logout} />Déconnexion</button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-spruce px-4 py-2.5 text-white lg:hidden print:hidden">
          <Link href="/pro" aria-label="Portail pro, accueil" className="flex items-center gap-2"><BrandLogo height={30} light /><span className="text-xs font-semibold uppercase tracking-[0.12em] text-sprout/80">Pro</span></Link>
          <nav aria-label="Portail pro" className="flex items-center gap-1">
            {nav.map((n) => <Link key={n.href} href={n.href} aria-label={n.label} className={`grid h-11 w-11 place-items-center rounded-full ${n.active ? "bg-white/15" : "text-white/75"}`}><Ico d={n.icon} /></Link>)}
            <Link href="/app" aria-label="Mon espace" className="grid h-11 w-11 place-items-center rounded-full text-white/75"><Ico d={ICONS.back} /></Link>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10 print:max-w-none print:p-0">{children}</main>
      </div>
    </div>
  );
}
