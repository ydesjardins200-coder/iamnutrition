"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, can, offered } from "@/lib/api";
import { upgradeHref } from "@/lib/carry";
import { OfflineBar } from "./app/Offline";
import { ICONS, Ico, Sheet } from "./app/ui";
import { SpaceSwitch } from "./SpaceSwitch";
import { BrandLogo } from "./BrandLogo";
import { useMe } from "./MeProvider";
import { ThemeSync } from "./ThemeSync";

/** The nutrition side: journal, plans, recipes, grocery list, my foods, weekly story. */
const NUTRITION = ["/app/journal", "/app/plans", "/app/plans-types", "/app/recettes", "/app/aliments"];
const NAV = [
  { href: "/app", label: "Aujourd'hui", icon: ICONS.today },
  { href: "/app/journal", label: "Nutrition", icon: ICONS.journal, match: NUTRITION },
  { href: "/app/entrainement", label: "Entraînement", icon: ICONS.dumbbell },
  { href: "/app/produits", label: "Produits", icon: ICONS.cart },
  { href: "/app/progres", label: "Progrès", icon: ICONS.progress },
];
// Mobile tab bar: the 3 volets around the central add button.
const TABS = [NAV[0], NAV[1], null, NAV[2], NAV[3]] as const; // Aujourd'hui, Nutrition, +, Entraînement, Produits

const NUTRITION_TABS: [string, string][] = [["/app/journal", "Journal"], ["/app/plans", "Plans"], ["/app/recettes", "Recettes"], ["/app/plans?vue=epicerie", "Épicerie"], ["/app/aliments", "Mes aliments"]];

/** Sub-navigation of the Nutrition volet, on top of each of its pages. */
function NutritionTabs({ path }: { path: string }) {
  const on = (href: string) => {
    const base = href.split("?")[0];
    if (href.includes("vue=epicerie")) return false;
    return base === "/app/plans" ? path.startsWith("/app/plans") : path.startsWith(base);
  };
  return (
    <nav aria-label="Volet nutrition" className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
      {NUTRITION_TABS.map(([href, label]) => (
        <Link key={href} href={href} aria-current={on(href) ? "page" : undefined}
          className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold transition-colors ${on(href) ? "bg-leaf-dark text-white" : "bg-white text-spruce ring-1 ring-spruce/10 hover:ring-leaf/40"}`}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Payment pages: their own bare frame (components/checkout), so nothing around them leads away from paying. */
const BARE = ["/app/abonnement/paiement", "/app/produits/caisse"];

/** Member area frame: sidebar on desktop, bottom tab bar with a central "+" on mobile. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me } = useMe();
  const [quick, setQuick] = useState(false);
  useEffect(() => setQuick(false), [path]);
  const active = (href: string) => {
    if (href === "/app") return path === "/app";
    const n = NAV.find((x) => x.href === href);
    return (n?.match ?? [href]).some((m) => path.startsWith(m));
  };
  const inNutrition = me.hasProfile && NUTRITION.some((m) => path.startsWith(m));

  async function logout() {
    await api.logout().catch(() => {});
    router.replace("/");
    router.refresh();
  }

  if (BARE.includes(path)) return <><ThemeSync />{children}</>;

  return (
    <div className="app-bg min-h-dvh text-spruce lg:grid lg:grid-cols-[256px_1fr]">
      <ThemeSync />
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Aller au contenu</a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-spruce/[0.07] bg-white/60 px-4 py-6 backdrop-blur lg:flex">
        <Link href="/app" aria-label="I AM NUTRITION, mon espace" className="px-3"><BrandLogo height={40} /></Link>
        <div className="mt-5 empty:hidden"><SpaceSwitch current="app" tone="light" /></div>
        <nav aria-label="Mon espace" className="mt-6 flex flex-col gap-1">
          {NAV.slice(0, 5).map((n) => (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 text-[15px] font-semibold transition-colors ${active(n.href) ? "bg-sprout-2 text-spruce [&_svg]:text-leaf-dark" : "text-spruce/70 hover:bg-spruce/[0.05] hover:text-spruce"}`}>
              <Ico d={n.icon} />{n.label}
            </Link>
          ))}
        </nav>
        <Link href="/app/journal?ajouter=1" className="btn-primary mt-6 min-h-12 justify-center"><Ico d={ICONS.plus} />Ajouter un aliment</Link>
        <div className="mt-auto">
          <UserMenu me={me} onLogout={logout} placement="up" />
        </div>
      </aside>

      <div className="min-w-0">
        {/* Mobile / tablet top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-spruce/[0.06] bg-paper/85 px-4 py-2.5 backdrop-blur lg:hidden">
          <Link href="/app" aria-label="I AM NUTRITION, mon espace"><BrandLogo height={32} /></Link>
          <div className="flex items-center gap-2">
            <SpaceSwitch current="app" tone="light" compact />
            <UserMenu me={me} onLogout={logout} placement="down" compact />
          </div>
        </header>

        {/* Soft mint band behind every page title (Today has its own, by time of day). A background, not a layer:
            no stacking context here, so full-screen pages (the story) can cover the header and the tab bar. */}
        <main id="contenu" className={`mx-auto w-full max-w-[1100px] px-4 pb-32 pt-6 sm:px-6 lg:px-10 lg:pb-14 lg:pt-10 ${path !== "/app" ? "bg-[linear-gradient(180deg,#e2efdb_0px,rgb(237_244_233/.7)_150px,transparent_340px)] bg-no-repeat" : ""}`}>
          <OfflineBar />
          {inNutrition && <NutritionTabs path={path} />}
          {children}
        </main>
      </div>

      {/* Mobile / tablet tab bar: a floating pill */}
      {/* Hidden during the first profile: nothing to navigate to yet. */}
      <nav aria-label="Mon espace" className={`fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-30 lg:hidden ${me.hasProfile ? "" : "hidden"}`}>
        <div className="mx-auto grid h-[66px] max-w-md grid-cols-5 items-center rounded-full bg-spruce/95 px-1.5 shadow-[0_20px_40px_-18px_rgba(18,55,42,.85)] ring-1 ring-white/10 backdrop-blur">
          {TABS.map((n, i) => n ? (
            <Link key={n.href} href={n.href} aria-current={active(n.href) ? "page" : undefined}
              className={`app-press mx-auto flex h-[54px] w-full max-w-[72px] flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-semibold transition-colors ${active(n.href) ? "bg-white/[0.12] text-white" : "text-[#a9bdb2] hover:text-white"}`}>
              <Ico d={n.icon} size={21} />{n.label}
            </Link>
          ) : (
            <button key={i} type="button" onClick={() => setQuick(true)} aria-label={`Ajouter : aliment, scan, ${offered(me, "meal-photo") ? "photo, " : ""}${offered(me, "label") ? "étiquette, " : ""}exercice, pesée`} aria-haspopup="dialog"
              className="app-press flex flex-col items-center gap-0.5 text-[10.5px] font-semibold text-[#b6e59e]">
              <span className={`-mt-7 grid h-[54px] w-[54px] place-items-center rounded-full bg-[#b6e59e] text-spruce shadow-[0_10px_22px_-8px_rgba(18,55,42,.7)] ring-[5px] ring-spruce transition-transform duration-300 ${quick ? "rotate-45" : ""}`}>
                <Ico d={ICONS.plus} size={26} />
              </span>
              Ajouter
            </button>
          ))}
        </div>
      </nav>

      <Sheet open={quick} onClose={() => setQuick(false)} title="Ajouter">
        <QuickAdd photo={can(me, "meal-photo")} sentence={can(me, "sentence")} onPick={() => setQuick(false)}
          hide={{ photo: !offered(me, "meal-photo"), label: !offered(me, "label"), sentence: !offered(me, "sentence") }} />
      </Sheet>
    </div>
  );
}

/**
 * The "+" menu: everything you can add, one tap away (food first, the most frequent).
 * hide: features switched off on the server. They are left out, not locked: a lock leads to paying for them.
 */
function QuickAdd({ photo, sentence, onPick, hide }: { photo: boolean; sentence: boolean; onPick: () => void; hide: { photo: boolean; label: boolean; sentence: boolean } }) {
  const all: { href: string; label: string; sub: string; icon: string; tint: string; lock?: boolean; off?: boolean }[] = [
    { href: "/app/journal?ajouter=1", label: "Aliment", sub: "Chercher et ajouter", icon: ICONS.search, tint: "from-[#eaf4e1] to-[#f7fbf3] text-leaf-dark" },
    { href: "/app/journal?ajouter=1&mode=scan", label: "Scanner", sub: "Code-barres", icon: ICONS.barcode, tint: "from-[#fdf1dc] to-[#fffaf1] text-[#8a5410]" },
    { href: photo ? "/app/journal?ajouter=1&mode=photo" : upgradeHref("photo", "/app/journal?ajouter=1&mode=photo"), label: "Photo du repas", sub: "L'IA reconnaît ton assiette", icon: ICONS.camera, tint: "from-[#f1e6f4] to-[#fbf7fc] text-[#6d4a77]", lock: !photo, off: hide.photo },
    { href: photo ? "/app/journal?ajouter=1&mode=etiquette" : upgradeHref("etiquette", "/app/journal?ajouter=1&mode=etiquette"), label: "Étiquette", sub: "Photo de la valeur nutritive", icon: ICONS.form, tint: "from-[#fdf1dc] to-[#fffaf1] text-[#8a5410]", lock: !photo, off: hide.label },
    { href: "/app/entrainement?ajouter=1", label: "Exercice", sub: "Noter ton entraînement", icon: ICONS.dumbbell, tint: "from-[#e3f0fa] to-[#f5f9fd] text-[#1d4f7a]" },
    { href: "/app/progres?pesee=1", label: "Pesée", sub: "Ton poids du jour", icon: ICONS.scale, tint: "from-[#e3f0fa] to-[#f5f9fd] text-[#1d4f7a]" },
    { href: "/app/recettes", label: "Recettes", sub: "Nos recettes et les tiennes", icon: ICONS.book, tint: "from-[#fbe7e1] to-[#fef7f4] text-[#8a3a26]" },
  ];
  const items = all.filter((x) => !x.off);
  return (
    <ul className="grid grid-cols-2 gap-3 pb-2">
      {!hide.sentence && <li className="app-rise col-span-2">
        <Link href={sentence ? "/app/journal?ajouter=1&mode=phrase" : upgradeHref("phrase", "/app/journal?ajouter=1&mode=phrase")} onClick={onPick}
          className="app-press relative flex items-center gap-4 overflow-hidden rounded-[24px] bg-[linear-gradient(120deg,#123a2c,#1f5a47_65%,#2f7a4f)] p-4 text-white shadow-[0_18px_36px_-24px_rgba(18,55,42,.9)]">
          <span aria-hidden className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-[#a6dc8c]/25 blur-2xl" />
          <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white text-spruce"><Ico d={ICONS.mic} size={26} /></span>
          <span className="relative min-w-0 flex-1">
            <span className="block font-display text-[1.15rem] font-bold leading-tight">Dis-le en une phrase</span>
            <span className="block text-[13px] text-white/70">Parle ou écris, on trouve tes aliments.</span>
          </span>
          {sentence ? <Ico d={ICONS.sparkle} size={20} className="relative shrink-0 text-[#a6dc8c]" /> : <span className="relative shrink-0 rounded-full bg-citrus px-2 py-0.5 text-[10.5px] font-bold text-[#3a2204]">Premium</span>}
        </Link>
      </li>}
      {items.map((x, i) => (
        <li key={x.label} className="app-rise" style={{ animationDelay: `${(i + 1) * 0.035}s` }}>
          <Link href={x.href} onClick={onPick}
            className={`app-press relative flex min-h-[124px] flex-col justify-between rounded-[24px] bg-gradient-to-br p-4 ring-1 ring-spruce/[0.05] ${x.tint}`}>
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/80 shadow-[0_6px_14px_-10px_rgba(18,55,42,.5)]"><Ico d={x.icon} size={22} /></span>
            <span>
              <span className="block font-display text-[1.05rem] font-bold leading-tight text-spruce">{x.label}</span>
              <span className="block text-[12.5px] text-spruce/60">{x.sub}</span>
            </span>
            {x.lock && <span className="absolute right-3 top-3 rounded-full bg-citrus px-2 py-0.5 text-[10.5px] font-bold text-[#3a2204]">Premium</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Avatar (first-name initial, Premium crown) opening the account menu. */
function UserMenu({ me, onLogout, placement, compact = false }: {
  me: ReturnType<typeof useMe>["me"]; onLogout: () => void; placement: "up" | "down"; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", click); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
  }, [open]);
  const name = me.firstName || me.email.split("@")[0];
  const initial = (me.firstName || me.email).trim().charAt(0).toLocaleUpperCase("fr-CA");
  const avatar = (
    <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-spruce font-display text-[17px] font-bold text-white">
      {initial}
      {me.premium && (
        <span className="absolute -bottom-0.5 -right-0.5 grid h-4 w-4 place-items-center rounded-full border-2 border-paper bg-citrus" aria-hidden>
          <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#12372a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="m2 7 5 5 5-8 5 8 5-5-2 12H4z" /></svg>
        </span>
      )}
    </span>
  );
  const items: [string, string, string][] = [
    ["/app/profil", "Profil", ICONS.profile], ["/app/progres", "Progrès", ICONS.progress], ["/app/sante", "Mon bilan de santé", ICONS.shield], ["/app/badges", "Mes badges", ICONS.flame], ["/app/aliments", "Mes aliments et favoris", ICONS.book],
    ["/app/abonnement", me.premium ? "Abonnement Premium" : "Passer à Premium", ICONS.plan], ["/app/compte", "Compte", ICONS.account],
  ];
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label={compact ? `Mon compte (${name})` : undefined}
        className={compact ? "app-press grid h-11 w-11 place-items-center rounded-full" : "app-press flex w-full items-center gap-2.5 rounded-2xl border border-spruce/[0.08] bg-white p-2.5 text-left hover:border-spruce/15"}>
        {avatar}
        {!compact && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-bold">{name}</span>
              <span className={`block text-[13px] font-semibold ${me.premium ? "text-[#8a5410]" : "text-spruce/55"}`}>{me.premium ? "Premium" : "Gratuit"}</span>
            </span>
            <Ico d="m8 10 4-4 4 4M16 14l-4 4-4-4" size={16} className="text-spruce/50" />
          </>
        )}
      </button>
      {open && (
        <div role="menu" className={`sheet-fade absolute z-40 w-64 overflow-hidden rounded-2xl border border-spruce/10 bg-white p-1.5 shadow-[0_24px_48px_-20px_rgba(18,55,42,.45)] ${placement === "up" ? "bottom-full left-0 mb-2" : "right-0 top-full mt-2"}`}>
          <div className="truncate px-3 pb-2 pt-1.5 text-xs text-spruce/55" title={me.email}>{me.email}</div>
          {items.map(([href, label, icon]) => (
            <Link key={href} href={href} role="menuitem" className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold text-spruce hover:bg-sprout-2">
              <Ico d={icon} size={18} className="text-spruce/60" />{label}
            </Link>
          ))}
          <div className="my-1 border-t border-spruce/[0.07]" />
          <button type="button" role="menuitem" onClick={onLogout} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-semibold text-spruce hover:bg-sprout-2">
            <Ico d={ICONS.logout} size={18} className="text-spruce/60" />Déconnexion
          </button>
        </div>
      )}
    </div>
  );
}
