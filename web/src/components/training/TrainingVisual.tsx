"use client";

import Image from "next/image";
import { useState } from "react";
import type { ExerciseInfo, ProgramCard } from "@/lib/training";

// IDs vary between databases. Filenames are stable even if the seed order changes.
const photos = new Map<string, number>([
  ["Squat au poids du corps", 0],
  ["Squat gobelet", 1],
  ["Fentes avant", 2],
  ["Fentes arrière", 3],
  ["Presse à cuisses", 4],
  ["Extension des jambes", 5],
  ["Soulevé de terre roumain", 6],
  ["Soulevé de terre", 7],
  ["Montée sur les orteils (mollets)", 8],
  ["Pont fessier", 9],
  ["Hip thrust à la barre", 10],
  ["Pompes", 11],
  ["Pompes sur les genoux", 12],
  ["Développé couché à la barre", 13],
  ["Développé couché aux haltères", 14],
  ["Tractions", 15],
  ["Rowing à un bras", 16],
  ["Tirage vertical à la poulie", 17],
  ["Rowing assis à la poulie", 18],
  ["Rowing à l'élastique", 19],
  ["Développé militaire aux haltères", 20],
  ["Élévations latérales", 21],
  ["Flexion des biceps", 22],
  ["Extension des triceps", 23],
  ["Dips sur banc", 24],
  ["Planche", 25],
  ["Planche latérale", 26],
  ["Redressements assis", 27],
  ["Dead bug", 28],
  ["Grimpeur", 29],
  ["Burpees", 30],
  ["Sauts avec écart", 31],
  ["Balancé de kettlebell", 32],
  ["Marche (5 km/h)", 33],
  ["Jogging modéré", 34],
  ["Course (10-12 km/h)", 35],
  ["Vélo modéré", 36],
  ["Vélo intense", 36], // move-37 shows a cyclist on a road without a helmet
  ["Elliptique", 38],
  ["Rameur", 39],
  ["Corde à sauter", 40],
  ["Natation", 41],
  ["Randonnée", 42],
  ["Ski de fond", 43],
  ["Étirements", 44],
  ["Yoga", 45],
  ["Pilates", 46],
]);

function cover(name: string, goal?: ProgramCard["goal"]) {
  const key = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/velo|cyclisme|bicyclette/.test(key)) return 3;
  if (/course|\b[0-9]+\s?km|jogging/.test(key)) return 2;
  if (/yoga|pilates|mobilite|etirements/.test(key)) return 4;
  if (/force|barre|gym/.test(key)) return 1;
  if (/muscle|halteres|haut du corps/.test(key)) return 5;
  if (/maison|depart|debutant/.test(key)) return 0;
  if (goal) return { Strength: 1, Muscle: 5, Cardio: 2, Mobility: 4, Start: 0, WeightLoss: 0 }[goal];
  // Nothing says what it is: a picture that suits any plan, never a bike or a run it may not have.
  return [0, 5][Array.from(key).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 0) % 2];
}

function Photo({ url, local, position = "center" }: { url?: string | null; local: string; position?: string }) {
  const [failed, setFailed] = useState("");
  const src = url?.trim();
  const custom = src && src !== failed && /^(https?:\/\/|\/(?!\/))/i.test(src) ? src : null;
  return <Image alt="" fill unoptimized src={custom ?? local} referrerPolicy="no-referrer"
    onError={() => { if (custom) setFailed(custom); }} className="object-cover" style={{ objectPosition: custom ? "center" : position }} />;
}

/** The site's own picture of an exercise, found by its name. Null: only a picture of its category. */
export const sitePhoto = (name: string) => { const id = photos.get(name.trim()); return id === undefined ? null : `/training/move-${id}.webp`; };

export function Movement({ exercise, size = "small" }: { exercise: Pick<ExerciseInfo, "name" | "kind" | "imageUrl">; size?: "small" | "card" | "detail" }) {
  const fallback = exercise.kind === "Mobility" ? 4 : exercise.kind === "Cardio" ? 2 : 5;
  const local = sitePhoto(exercise.name) ?? `/training/plan-${fallback}.webp`;
  const shape = size === "detail" ? "mx-auto mb-4 aspect-square w-full max-w-[340px] rounded-3xl"
    : size === "card" ? "aspect-square w-full" : "size-12 shrink-0 rounded-2xl";
  return <span className={`relative block overflow-hidden bg-spruce ${shape}`}><Photo url={exercise.imageUrl} local={local} /></span>;
}

export function PlanCover({ plan, inset = false }: {
  plan: { name: string; imageUrl?: string | null; goal?: ProgramCard["goal"] }; inset?: boolean;
}) {
  const index = cover(plan.name, plan.goal);
  return <span aria-hidden className={`relative mb-4 block shrink-0 overflow-hidden bg-spruce ${inset ? "-mx-5 -mt-5 aspect-[2/1] rounded-t-[24px]" : "h-48 rounded-3xl"}`}>
    <Photo url={plan.imageUrl} local={`/training/plan-${index}.webp`} position="50% 23%" />
    <span className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
    <span className="absolute bottom-4 left-5 flex -skew-x-12 gap-1">{[1,2,3].map(i => <span key={i} className="h-4 w-1.5 rounded-sm bg-[#d2fc8f]" />)}</span>
  </span>;
}
