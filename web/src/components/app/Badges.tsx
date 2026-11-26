"use client";

import type { Badge } from "@/lib/api";
import { ICONS, Ico } from "./ui";

const LOOK: Record<string, { icon: string; bg: string; ink: string }> = {
  first: { icon: ICONS.check, bg: "#b6e59e", ink: "#12372a" },
  streak7: { icon: ICONS.flame, bg: "#f2b75a", ink: "#3a2204" },
  streak30: { icon: ICONS.flame, bg: "#e98b6d", ink: "#3a1206" },
  protein: { icon: "M14.5 3.5a5 5 0 0 1 6 6c-1 3.5-5 5-8 4l-4.5 4.5a2 2 0 1 1-2.8-2.8l-.2.2a2 2 0 1 1-2.8-2.8l.2-.2a2 2 0 1 1 2.8-2.8L9.7 5.1c-.6-.9 3.5-2.2 4.8-1.6Z", bg: "#f2b75a", ink: "#3a2204" },
  protein30: { icon: "M14.5 3.5a5 5 0 0 1 6 6c-1 3.5-5 5-8 4l-4.5 4.5a2 2 0 1 1-2.8-2.8l-.2.2a2 2 0 1 1-2.8-2.8l.2-.2a2 2 0 1 1 2.8-2.8L9.7 5.1c-.6-.9 3.5-2.2 4.8-1.6Z", bg: "#12372a", ink: "#f2b75a" },
  habits: { icon: "M9 12l2 2 4-4M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", bg: "#d3a8df", ink: "#2d1a33" },
  water: { icon: ICONS.water, bg: "#a8d3f2", ink: "#0f3a5c" },
  scan: { icon: ICONS.barcode, bg: "#b6e59e", ink: "#12372a" },
  fridge: { icon: ICONS.fridge, bg: "#9fd6c4", ink: "#0d3b2e" },
  chef: { icon: "M6 13.9A4 4 0 0 1 7.5 6a5 5 0 0 1 9 0A4 4 0 0 1 18 13.9V20H6ZM6 17h12", bg: "#f4e8f7", ink: "#5e3f68" },
  weigh: { icon: ICONS.scale, bg: "#e7dcec", ink: "#5e3f68" },
};

/** Round medal: colored when earned; otherwise grey with a ring showing the progress. */
export function BadgeMedal({ b, size = 72 }: { b: Badge; size?: number }) {
  const look = LOOK[b.code] ?? LOOK.first;
  const r = size / 2 - 3, c = 2 * Math.PI * r, pct = b.goal > 0 ? b.progress / b.goal : 0;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }} aria-hidden>
      {b.earned ? (
        <span className="grid h-full w-full place-items-center rounded-full shadow-[inset_0_-6px_0_rgba(0,0,0,.08),0_10px_20px_-12px_rgba(18,55,42,.6)]" style={{ background: look.bg, color: look.ink }}>
          <Ico d={look.icon} size={size * 0.42} />
        </span>
      ) : (
        <>
          <svg width={size} height={size} className="absolute inset-0 -rotate-90">
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e3e9df" className="ring-track" strokeWidth="4" />
            {pct > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#3e8e41" strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} />}
          </svg>
          <span className="grid place-items-center rounded-full bg-spruce/[0.04] text-spruce/35" style={{ width: size - 14, height: size - 14 }}>
            <Ico d={look.icon} size={size * 0.36} />
          </span>
        </>
      )}
    </span>
  );
}

/** What the celebration says when a badge unlocks. */
export const CHEER: Record<string, string> = {
  first: "Ton premier aliment est noté. Le plus dur est fait.",
  streak7: "7 jours de suite au journal. Ça devient une habitude.",
  streak30: "30 jours de suite au journal. Respect total.",
  protein: "5 jours à ta cible de protéines. Tes muscles te disent merci.",
  protein30: "30 jours à ta cible de protéines. Du solide.",
  habits: "3 journées avec toutes tes habitudes cochées. Constance = résultats.",
  water: "7 jours de suite à boire ton eau. Bien hydraté!",
  scan: "Ton premier code-barres scanné. Plus vite que de chercher!",
  fridge: "10 aliments de ton frigo utilisés. Moins de gaspillage, plus d'argent dans tes poches.",
  chef: "Ta première recette est créée. À tes chaudrons!",
  weigh: "4 pesées notées. Ta courbe prend forme.",
};
