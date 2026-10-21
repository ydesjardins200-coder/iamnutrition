"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useMe } from "./MeProvider";
import { Logo } from "./SiteChrome";

const NAV = [
  { href: "/app", label: "Accueil", icon: "⌂" },
  { href: "/app/aliments", label: "Nutrition", icon: "◍" },
  { href: "/app/profil", label: "Profil", icon: "◎" },
  { href: "/app/abonnement", label: "Abonnement", icon: "★" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me } = useMe();
  const isPro = me.roles.includes("pro") || me.roles.includes("admin");

  async function logout() {
    await api.logout().catch(() => {});
    router.replace("/");
    router.refresh();
  }

  const active = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

  return (
    <div className="min-h-dvh pb-20 md:pb-0">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Logo />
          <nav className="hidden items-center gap-1 text-sm md:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href}
                className={`rounded-lg px-3 py-1.5 ${active(n.href) ? "bg-brand-soft font-semibold text-brand-strong" : "text-muted hover:text-ink"}`}>
                {n.label}
              </Link>
            ))}
            {isPro && <Link href="/pro" className="rounded-lg px-3 py-1.5 text-muted hover:text-ink">Portail pro</Link>}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            {me.premium && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-[#7a6114]">Premium</span>}
            <button onClick={logout} className="text-muted hover:text-ink">Déconnexion</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">{children}</main>

      {/* Mobile navigation (bottom bar, like the mockup) */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-line bg-surface md:hidden">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] ${active(n.href) ? "text-brand" : "text-muted"}`}>
            <span className="text-lg leading-none">{n.icon}</span>{n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
