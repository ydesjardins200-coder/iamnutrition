"use client";

import { useState } from "react";
import type { Food, FoodGroup } from "@/lib/api";

/** Group colors = macro colors used everywhere (protein leaf, carbs citrus, fat plum). */
export const GROUP_STYLE: Record<FoodGroup, { bg: string; fg: string; label: string }> = {
  Protein: { bg: "var(--tile-protein, #e3f1dc)", fg: "var(--tile-protein-fg, #2f7232)", label: "Protéines" },
  Carb: { bg: "var(--tile-carb, #fbecd2)", fg: "var(--tile-carb-fg, #9a5f0e)", label: "Glucides" },
  Fat: { bg: "var(--tile-fat, #efe6f1)", fg: "var(--tile-fat-fg, #6a4a73)", label: "Lipides" },
};

const PATHS: Record<FoodGroup, string[]> = {
  // drumstick
  Protein: ["M15.4 15.6a7.9 6 135 1 1 6.2-6.2 4.3 3.4 135 0 0-6.2 6.2", "m8.3 12.7-2.6 2.6a2.5 2.5 0 1 0-1.7 4.7 2.5 2.5 0 1 0 4.7-1.7l2.6-2.6"],
  // wheat
  Carb: ["M2 22 16 8", "M3.5 12.5 5 11l1.5 1.5a3.5 3.5 0 0 1 0 5L5 19l-1.5-1.5a3.5 3.5 0 0 1 0-5Z", "M7.5 8.5 9 7l1.5 1.5a3.5 3.5 0 0 1 0 5L9 15l-1.5-1.5a3.5 3.5 0 0 1 0-5Z",
    "M11.5 4.5 13 3l1.5 1.5a3.5 3.5 0 0 1 0 5L13 11l-1.5-1.5a3.5 3.5 0 0 1 0-5Z", "M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z"],
  // drop
  Fat: ["M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"],
};

export function GroupIcon({ group, size = 20, color }: { group: FoodGroup; size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? GROUP_STYLE[group].fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[group].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/** Small version of a generated food photo ("/aliments/x.webp" → "/aliments/s/x.webp"); other URLs as they are. */
export const thumbOf = (url: string) => (url.startsWith("/aliments/") ? url.replace("/aliments/", "/aliments/s/") : url);

/** Food photo when there is one, else a colored tile with the group icon. Shown before every food. */
export function FoodTile({ group, image, size = 42, className = "" }: { group: FoodGroup; image?: string | null; size?: number; className?: string }) {
  const s = GROUP_STYLE[group];
  const [broken, setBroken] = useState(false);
  if (image && !broken) return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={size > 96 ? image : thumbOf(image)} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setBroken(true)}
      className={`shrink-0 object-cover ${className}`} style={{ width: size, height: size, borderRadius: Math.round(size / 3), background: s.bg }} />
  );
  return (
    <span className={`grid shrink-0 place-items-center ${className}`} title={s.label}
      style={{ width: size, height: size, borderRadius: Math.round(size / 3), background: s.bg }}>
      <GroupIcon group={group} size={Math.round(size * 0.48)} />
    </span>
  );
}

/** Overlapping tiles for a meal preview (max 4, then "+n"). */
export function FoodStack({ foods, size = 30 }: { foods: (Pick<Food, "group"> & { imageUrl?: string | null })[]; size?: number }) {
  const shown = foods.slice(0, 4);
  return (
    <span className="flex items-center" aria-hidden>
      {shown.map((f, i) => (
        <span key={i} className="rounded-[11px] border-2 border-white" style={{ marginLeft: i ? -7 : 0 }}><FoodTile group={f.group} image={f.imageUrl} size={size} /></span>
      ))}
      {foods.length > 4 && <span className="-ml-1.5 grid place-items-center rounded-[11px] border-2 border-white bg-spruce/[0.07] text-xs font-bold text-spruce/70" style={{ width: size + 4, height: size + 4 }}>+{foods.length - 4}</span>}
    </span>
  );
}

/**
 * Database names are "Main, detail, detail" (Canadian Nutrient File style).
 * Main part on the first line, the rest (capitalized) on the second.
 */
export function splitFoodName(name: string): { title: string; detail: string } {
  const i = name.indexOf(",");
  if (i < 0) return { title: name.trim(), detail: "" };
  const rest = name.slice(i + 1).trim();
  return { title: name.slice(0, i).trim(), detail: rest ? rest[0].toLocaleUpperCase("fr-CA") + rest.slice(1) : "" };
}

/** Short meal summary: main names, deduplicated. */
export function mealSummary(foods: Pick<Food, "name">[]) {
  return [...new Set(foods.map((f) => splitFoodName(f.name).title))].join(", ");
}
