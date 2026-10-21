"use client";

import { useEffect, useState } from "react";
import { nf0, useDrawn, useTween } from "./shared";

const SEGMENTS = [
  { key: "protein", light: "#6fc06f", dark: "#2f7232" },
  { key: "carb", light: "#f6c25e", dark: "#d98a1f" },
  { key: "fat", light: "#a881b3", dark: "#5f3f6a" },
] as const;

/**
 * Macro ring with relief simulated in SVG (gradients + shadows), no 3D.
 * Segments drawn one after the other on each display of the slide, values animated on every change.
 */
export function MacroOrbit({ kcal, proteinG, carbG, fatG, size = 220, caption = "calories par jour" }:
  { kcal: number; proteinG: number; carbG: number; fatG: number; size?: number; caption?: string }) {
  const drawn = useDrawn();
  // Progressive segment reveal (one after the other) on each display; then the tweens take over.
  const [intro, setIntro] = useState(false);
  useEffect(() => {
    if (!drawn) { setIntro(true); return; }
    const t = setTimeout(() => setIntro(false), 1400);
    return () => clearTimeout(t);
  }, [drawn]);

  const p = useTween(proteinG * 4), c = useTween(carbG * 4), f = useTween(fatG * 9);
  const total = p + c + f || 1;
  const shown = useTween(drawn ? kcal : 0, 900);
  const stroke = size * 0.15;
  const r = (size - stroke) / 2 - 6;
  const circ = 2 * Math.PI * r;
  const gap = 5;
  let offset = 0;
  const id = `orbit-${size}`;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="overflow-visible">
        <defs>
          {SEGMENTS.map((s) => (
            <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={s.light} />
              <stop offset="1" stopColor={s.dark} />
            </linearGradient>
          ))}
          <filter id={`${id}-shadow`} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy={size * 0.03} stdDeviation={size * 0.035} floodColor="#12372a" floodOpacity="0.28" />
          </filter>
          <radialGradient id={`${id}-center`} cx="0.45" cy="0.4" r="0.7">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#eef4ea" />
          </radialGradient>
        </defs>
        {/* Track */}
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#12372a" strokeOpacity="0.07" strokeWidth={stroke} />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`} filter={`url(#${id}-shadow)`}>
          {[p, c, f].map((k, i) => {
            const len = Math.max(0, (k / total) * circ - gap);
            const el = (
              <circle key={SEGMENTS[i].key} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`url(#${id}-${SEGMENTS[i].key})`}
                strokeWidth={stroke} strokeDasharray={`${drawn ? len : 0} ${circ}`} strokeDashoffset={-offset}
                style={{ transition: intro ? `stroke-dasharray 650ms cubic-bezier(.2,.8,.2,1) ${i * 180}ms` : "none" }} />
            );
            offset += (k / total) * circ;
            return el;
          })}
          {/* Top highlight: relief effect */}
          <circle cx={size / 2} cy={size / 2} r={r + stroke * 0.28} fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth={stroke * 0.12} />
        </g>
        <circle cx={size / 2} cy={size / 2} r={r - stroke / 2 - 4} fill={`url(#${id}-center)`} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display font-extrabold tabular-nums leading-none" style={{ fontSize: size * 0.17 }}>{nf0.format(shown)}</span>
        <span className="mt-1 max-w-[60%] text-xs leading-tight text-spruce/70">{caption}</span>
      </div>
    </div>
  );
}
