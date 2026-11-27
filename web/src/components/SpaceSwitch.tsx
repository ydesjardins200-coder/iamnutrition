"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ICONS, Ico } from "./app/ui";
import { useMe } from "./MeProvider";

type Space = "app" | "pro" | "admin";
const KEY = "iam.space.";

/**
 * Member | Pro | Admin, at the same place in the three areas. Shows only the areas the account can open
 * (nothing for a member with a single one). Each area reopens on the last page seen there, on this device.
 * `tone`: "light" on the member area, "dark" on the pro and admin frames. `compact` (phone header): icons, with
 * the name on the current area only.
 */
export function SpaceSwitch(props: { current: Space; tone: "light" | "dark"; compact?: boolean }) {
  // useSearchParams needs a Suspense boundary at build time.
  return <Suspense fallback={null}><Switch {...props} /></Suspense>;
}

function Switch({ current, tone, compact = false }: { current: Space; tone: "light" | "dark"; compact?: boolean }) {
  const { me } = useMe();
  const path = usePathname();
  const query = useSearchParams().toString();
  const isAdmin = me.roles.includes("admin");
  const spaces: { id: Space; label: string; icon: string; home: string }[] = [
    { id: "app", label: "Membre", icon: ICONS.user, home: "/app" },
    ...(isAdmin || me.roles.includes("pro") ? [{ id: "pro" as const, label: "Pro", icon: ICONS.pro, home: "/pro" }] : []),
    ...(isAdmin || me.roles.includes("content") ? [{ id: "admin" as const, label: "Admin", icon: ICONS.shield, home: isAdmin ? "/admin" : "/admin/plans" }] : []),
  ];
  // Last page seen in each area (read after mount: the server does not know it).
  const [last, setLast] = useState<Partial<Record<Space, string>>>({});
  useEffect(() => {
    try {
      localStorage.setItem(KEY + current, query ? `${path}?${query}` : path);
      setLast({ app: localStorage.getItem(KEY + "app") ?? undefined, pro: localStorage.getItem(KEY + "pro") ?? undefined, admin: localStorage.getItem(KEY + "admin") ?? undefined });
    } catch { /* storage blocked: each area opens on its first page */ }
  }, [current, path, query]);

  if (spaces.length < 2) return null;
  const dark = tone === "dark";
  return (
    <nav aria-label="Changer d'espace" className={`flex gap-0.5 rounded-full p-1 ${dark ? "bg-white/10" : "bg-spruce/[0.07]"} ${compact ? "" : "w-full"}`}>
      {spaces.map((s) => {
        const on = s.id === current;
        // A saved page must belong to the area (never follow a stored value elsewhere).
        const saved = last[s.id];
        const href = on ? s.home : saved && (saved === s.home || saved.startsWith(`/${s.id}/`) || saved.startsWith(`/${s.id}?`)) ? saved : s.home;
        return (
          <Link key={s.id} href={href} aria-current={on ? "page" : undefined} aria-label={compact && !on ? `Espace ${s.label}` : undefined} title={on ? undefined : `Aller à l'espace ${s.label}`}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full text-[13px] font-bold transition-colors ${compact ? (on ? "min-w-9 px-3 max-[380px]:px-0" : "w-9") : "flex-1 px-2"} ${
              on ? (dark ? "bg-white text-spruce" : "bg-white text-spruce shadow-sm") : dark ? "text-white/70 hover:text-white" : "text-spruce/70 hover:text-spruce"}`}>
            <Ico d={s.icon} size={15} />{(!compact || on) && <span className={compact ? "max-[380px]:sr-only" : undefined}>{s.label}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
