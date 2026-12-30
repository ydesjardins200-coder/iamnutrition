"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { Card, ICONS, Ico } from "../app/ui";
import { BrandLogo } from "../BrandLogo";
import { useMe } from "../MeProvider";
import { SpaceSwitch } from "../SpaceSwitch";

const DASH = "M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z";
const BELL = "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0";
const LOG = "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01";
const ALERT = "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z";
const QUOTE = "M21 12a8 8 0 0 1-8 8H4l2-3.2A8 8 0 1 1 21 12ZM9 10h7M9 14h4";
const BOX = "M21 8 12 3 3 8v8l9 5 9-5ZM3 8l9 5 9-5M12 13v8";

/**
 * Administration frame. Admin: everything. Content editor ("content"): plan types only.
 * The data comes from the API (Railway); each screen is checked again on the server.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me } = useMe();
  const isAdmin = me.roles.includes("admin");
  const allowed = isAdmin || me.roles.includes("content");
  const nav = [
    ...(isAdmin ? [{ href: "/admin", label: "Tableau de bord", icon: DASH, active: path === "/admin" }] : []),
    { href: "/admin/studio", label: "Studio créateurs", icon: ICONS.sparkle, active: path === "/admin/studio" },
    { href: "/admin/plans", label: "Plans types", icon: ICONS.planMeal, active: path.startsWith("/admin/plans") },
    { href: "/admin/recettes", label: "Recettes", icon: ICONS.journal, active: path.startsWith("/admin/recettes") },
    { href: "/admin/entrainement", label: "Entraînement", icon: ICONS.dumbbell, active: path.startsWith("/admin/entrainement") },
    { href: "/admin/publicites", label: "Publicités", icon: ICONS.sparkle, active: path.startsWith("/admin/publicites") },
    { href: "/admin/aliments", label: "Aliments", icon: ICONS.book, active: path.startsWith("/admin/aliments") },
    { href: "/admin/coach", label: "Conseils du coach", icon: ICONS.bulb, active: path.startsWith("/admin/coach") },
    { href: "/admin/temoignages", label: "Témoignages", icon: QUOTE, active: path.startsWith("/admin/temoignages") },
    ...(isAdmin ? [
      { href: "/admin/membres", label: "Membres", icon: ICONS.user, active: path.startsWith("/admin/membres") },
      { href: "/admin/notifications", label: "Notifications", icon: BELL, active: path.startsWith("/admin/notifications") },
      { href: "/admin/boutique", label: "Boutique", icon: ICONS.cart, active: path.startsWith("/admin/boutique") },
      { href: "/admin/commandes", label: "Commandes", icon: BOX, active: path.startsWith("/admin/commandes") },
      { href: "/admin/forfaits", label: "Forfaits", icon: ICONS.plan, active: path.startsWith("/admin/forfaits") },
      { href: "/admin/ristournes", label: "Ristournes", icon: ICONS.pro, active: path.startsWith("/admin/ristournes") },
      { href: "/admin/equipe", label: "Équipe et accès", icon: ICONS.shield, active: path.startsWith("/admin/equipe") },
      { href: "/admin/demandes", label: "Demandes pro", icon: ICONS.note, active: path.startsWith("/admin/demandes") },
      { href: "/admin/journal", label: "Journal des actions", icon: LOG, active: path.startsWith("/admin/journal") },
      { href: "/admin/erreurs", label: "Erreurs", icon: ALERT, active: path.startsWith("/admin/erreurs") },
    ] : []),
  ];
  async function logout() { await api.logout().catch(() => {}); router.replace("/"); router.refresh(); }

  if (!allowed) return (
    <div className="app-bg grid min-h-dvh place-items-center p-4">
      <Card className="max-w-md text-center">
        <h1 className="font-display text-2xl font-bold">Accès réservé</h1>
        <p className="mt-2 text-spruce/70">Cette section est réservée à l&apos;équipe I AM NUTRITION.</p>
        <Link href="/app" className="btn-primary mt-5 min-h-11 !px-5">Mon espace</Link>
      </Card>
    </div>
  );

  return (
    <div className="app-bg min-h-dvh text-spruce lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col bg-[#0f2a20] px-4 py-6 text-white lg:flex">
        <Link href={isAdmin ? "/admin" : "/admin/plans"} className="px-3" aria-label="Administration, accueil"><BrandLogo height={38} light /></Link>
        <p className="mt-2 px-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#f2b75a]">Administration</p>
        <div className="mt-5"><SpaceSwitch current="admin" tone="dark" /></div>
        <nav aria-label="Administration" className="mt-6 flex flex-col gap-1 overflow-y-auto">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold ${n.active ? "bg-white/12 text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white"}`}>
              <Ico d={n.icon} />{n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1 border-t border-white/10 pt-4">
          <p className="truncate px-3 pb-2 text-[12px] text-white/50">{me.email} · {isAdmin ? "Admin" : "Contenu"}</p>
          <button type="button" onClick={logout} className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-white/70 hover:bg-white/[0.06] hover:text-white"><Ico d={ICONS.logout} />Déconnexion</button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 bg-[#0f2a20] text-white lg:hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-2.5">
            <Link href={isAdmin ? "/admin" : "/admin/plans"} aria-label="Administration, accueil" className="flex items-center gap-2"><BrandLogo height={28} light /></Link>
            <SpaceSwitch current="admin" tone="dark" compact />
          </div>
          <nav aria-label="Administration" className="flex gap-1 overflow-x-auto px-3 pb-2.5 [scrollbar-width:none]">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} aria-current={n.active ? "page" : undefined}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ${n.active ? "bg-white/15 text-white" : "text-white/70"}`}><Ico d={n.icon} size={15} />{n.label}</Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-[1180px] px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10">{children}</main>
      </div>
    </div>
  );
}
