"use client";

import { useEffect, useState } from "react";
import { BadgeMedal } from "@/components/app/Badges";
import { ErrorNote, PageHead, Skeleton } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { api, type Badge } from "@/lib/api";

/** All badges: earned first, then the closest to being earned. */
export default function BadgesPage() {
  const { me } = useMe();
  const [list, setList] = useState<Badge[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => { if (me.hasProfile) api.badges().then(setList).catch(() => setError(true)); }, [me.hasProfile]);
  if (!me.hasProfile) return <Welcome />;
  const earned = list?.filter((b) => b.earned).length ?? 0;
  const sorted = list ? [...list].sort((a, b) => Number(b.earned) - Number(a.earned) || b.progress / b.goal - a.progress / a.goal) : [];
  return (
    <>
      <PageHead title="Mes badges" sub={list ? `${earned} sur ${list.length} débloqués. Chaque petite habitude compte.` : undefined} />
      {error && <ErrorNote>Impossible de charger tes badges.</ErrorNote>}
      {!list ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-[190px] !rounded-[28px]" />)}</div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {sorted.map((b, i) => (
            <li key={b.code} className={`app-rise flex flex-col items-center rounded-[28px] border p-4 text-center ${b.earned ? "border-spruce/[0.05] bg-white shadow-[0_24px_48px_-32px_rgba(18,55,42,.32)]" : "border-dashed border-spruce/15 bg-white/50"}`} style={{ animationDelay: `${i * 0.03}s` }}>
              <BadgeMedal b={b} />
              <p className={`mt-3 font-display text-[1.05rem] font-bold leading-tight ${b.earned ? "" : "text-spruce/70"}`}>{b.name}</p>
              <p className="mt-1 text-[13px] leading-snug text-spruce/60">{b.description}</p>
              <p className={`mt-2 text-[12px] font-bold ${b.earned ? "text-leaf-dark" : "tabular-nums text-spruce/55"}`}>{b.earned ? "Débloqué" : `${b.progress} / ${b.goal}`}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
