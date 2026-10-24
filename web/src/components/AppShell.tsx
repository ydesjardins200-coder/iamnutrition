"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { ICONS, Ico } from "./app/ui";
import { BrandLogo } from "./BrandLogo";
import { useMe } from "./MeProvider";

const NAV = [
  { href: "/app", label: "Aujourd'hui", icon: ICONS.today },
  { href: "/app/journal", label: "Journal", icon: ICONS.journal },
  { href: "/app/plans", label: "Plans", icon: ICONS.planMeal },
  { href: "/app/progres", label: "Progrès", icon: ICONS.progress },
  { href: "/app/profil", label: "Profil", icon: ICONS.profile },
  { href: "/app/abonnement", label: "Abonnement", icon: ICONS.plan },
  { href: "/app/compte", label: "Compte", icon: ICONS.account },
];
// Mobile tab bar: 2 + central add button + 2.
const TABS = [NAV[0], NAV[1], null, NAV[2], NAV[3]] as const; // Aujourd'hui, Journal, +, Plans, Progrès

/** Member area frame: sidebar on desktop, bottom tab bar with a central "+" on mobile. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me } = useMe();
  const isPro = me.roles.includes("pro") || me.roles.includes("admin");
  const active = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

  async function logout() {
    await api.logout().catch(() => {});
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="app-bg min-h-dvh text-spruce lg:grid lg:grid-cols-[256px_1fr]">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Aller au contenu</a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-spruce/[0.07] bg-white/60 px-4 py-6 backdrop-blur lg:flex">
        <Link href="/app" aria-label="I AM NUTRITION, mon espace" className="px-3"><BrandLogo height={40} /></Link>
        <nav aria-label="Mon espace" className="mt-8 flex flex-col gap-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition ${active(n.href) ? "bg-spruce text-white shadow-[0_10px_24px_-14px_rgba(18,55,42,.9)]" : "text-spruce/70 hover:bg-spruce/[0.05] hover:text-spruce"}`}>
              <Ico d={n.icon} />{n.label}
            </Link>
          ))}
          {isPro && (
            <Link href="/pro" className="mt-2 flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-spruce/70 hover:bg-spruce/[0.05] hover:text-spruce">
              <Ico d={ICONS.pro} />Portail pro
            </Link>
          )}
        </nav>
        <Link href="/app/journal?ajouter=1" className="btn-primary mt-6 min-h-12 justify-center"><Ico d={ICONS.plus} />Ajouter un aliment</Link>
        <div className="mt-auto flex flex-col gap-2 border-t border-spruce/[0.07] pt-4">
          <div className="flex items-center justify-between gap-2 px-3 text-sm">
            <span className="truncate text-spruce/60" title={me.email}>{me.email}</span>
            {me.premium && <span className="shrink-0 rounded-full bg-[#fcefd6] px-2 py-0.5 text-xs font-semibold text-[#7a4c0c]">Premium</span>}
          </div>
          <button type="button" onClick={logout} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-spruce/70 hover:bg-spruce/[0.05] hover:text-spruce">
            <Ico d={ICONS.logout} />Déconnexion
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Mobile / tablet top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-spruce/[0.06] bg-paper/85 px-4 py-2.5 backdrop-blur lg:hidden">
          <Link href="/app" aria-label="I AM NUTRITION, mon espace"><BrandLogo height={32} /></Link>
          <div className="flex items-center gap-1">
            {me.premium && <span className="rounded-full bg-[#fcefd6] px-2 py-0.5 text-xs font-semibold text-[#7a4c0c]">Premium</span>}
            <Link href="/app/profil" aria-label="Profil" className="grid h-11 w-11 place-items-center rounded-full text-spruce/70 hover:bg-spruce/5"><Ico d={ICONS.profile} /></Link>
            <Link href="/app/abonnement" aria-label="Abonnement" className="grid h-11 w-11 place-items-center rounded-full text-spruce/70 hover:bg-spruce/5"><Ico d={ICONS.plan} /></Link>
            <Link href="/app/compte" aria-label="Compte" className="grid h-11 w-11 place-items-center rounded-full text-spruce/70 hover:bg-spruce/5"><Ico d={ICONS.account} /></Link>
          </div>
        </header>

        <main id="contenu" className="mx-auto w-full max-w-[1100px] px-4 pb-32 pt-6 sm:px-6 lg:px-10 lg:pb-14 lg:pt-10">{children}</main>
      </div>

      {/* Mobile / tablet tab bar */}
      <nav aria-label="Mon espace" className="fixed inset-x-0 bottom-0 z-30 border-t border-spruce/[0.07] bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div className="mx-auto grid max-w-lg grid-cols-5 items-end">
          {TABS.map((n, i) => n ? (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active(n.href) ? "text-leaf" : "text-spruce/55"}`}>
              <Ico d={n.icon} size={22} />{n.label}
            </Link>
          ) : (
            <Link key={i} href="/app/journal?ajouter=1" aria-label="Ajouter un aliment"
              className="mx-auto mb-2 grid h-14 w-14 -translate-y-3 place-items-center rounded-full bg-leaf text-white shadow-[0_12px_24px_-8px_rgba(62,142,65,.8)] ring-4 ring-white">
              <Ico d={ICONS.plus} size={26} />
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
