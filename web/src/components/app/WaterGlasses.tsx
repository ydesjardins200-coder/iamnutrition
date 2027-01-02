"use client";

import { Check, Droplet, Minus, Plus } from "lucide-react";
import { useId } from "react";
import "./water.css";

export function WaterGlasses({ cups, target, saving, change }: {
  cups: number; target: number; saving: boolean; change: (value: number) => void;
}) {
  const id = useId();
  const goal = target > 0 && cups >= target;
  return (
    <div className="iam-water" role="group" aria-label="Eau" aria-busy={saving}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold"><Droplet size={19} fill="currentColor" />Eau</span>
        <span className="text-sm tabular-nums" aria-live="polite" aria-atomic="true"><b className="text-lg">{cups}</b> / {target} verres</span>
      </div>
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <defs>
          <linearGradient id={id+"glass"}>
            <stop stopColor="#bdeaff" stopOpacity=".55" /><stop offset=".2" stopColor="#fff" stopOpacity=".28" />
            <stop offset=".55" stopColor="#71bee8" stopOpacity=".08" /><stop offset=".9" stopColor="#87bcdc" stopOpacity=".35" />
            <stop offset="1" stopColor="#fff" stopOpacity=".7" />
          </linearGradient>
          <linearGradient id={id+"blue"} x2="0" y2="1">
            <stop stopColor="#44dcff" /><stop offset=".58" stopColor="#169bf4" /><stop offset="1" stopColor="#1463ce" />
          </linearGradient>
        </defs>
      </svg>
      <div className="iam-cups">
        {Array.from({ length: Math.max(cups, target) }, (_, i) => {
          const n = i + 1;
          const value = n === cups ? cups - 1 : n;
          return <button type="button" key={n} disabled={value > 40}
            aria-label={`Passer à ${value} verre${value > 1 ? "s" : ""}`}
            data-full={n <= cups} onClick={() => change(value)}>
            <svg viewBox="0 0 44 52" aria-hidden="true">
              <ellipse cx="22" cy="47" rx="14" ry="3" fill="#004f93" opacity=".14" />
              <path d="M5 7L9 43C10 49 34 49 35 43L39 7Z" fill={`url(#${id}glass)`} stroke="currentColor" strokeWidth="1.4" />
              <g className="iam-liquid">
                <path d="M7.6 16Q22 12 36.4 16L33.5 42C32.5 46 11.5 46 10.5 42Z" fill={`url(#${id}blue)`} />
                <ellipse cx="22" cy="16" rx="14.4" ry="3.2" fill="#8bebff" stroke="#dcfaff" strokeWidth=".8" />
                <path d="M9 16Q16 13 23 16T35 16Q22 21 9 16" fill="#38bbfa" />
                <g fill="#fff" opacity=".74"><circle cx="27" cy="26" r="1.6" /><circle cx="23" cy="32" r="1" /><circle cx="29" cy="22" r=".8" /></g>
              </g>
              <ellipse cx="22" cy="7" rx="17" ry="4" stroke="currentColor" strokeWidth="1.5" fill={`url(#${id}glass)`} />
              <path d="M10 13L12.6 37M34 13L33 22M14 43Q22 46 30 43" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" opacity=".7" />
            </svg>
          </button>;
        })}
      </div>
      <div className="flex items-center justify-between gap-1">
        <button className="iam-step" type="button" aria-label="Retirer un verre" disabled={cups <= 0} onClick={() => change(cups - 1)}><Minus /></button>
        <span className="text-center text-sm font-semibold" role="status">
          {goal ? <span className="iam-cheer"><Check size={16} aria-hidden />Objectif atteint !</span> :
            target - cups === 1 ? "Encore un verre" : `Encore ${target - cups} verres`}
        </span>
        <button className="iam-step" type="button" aria-label="Ajouter un verre" disabled={cups >= 40} onClick={() => change(cups + 1)}><Plus /></button>
      </div>
    </div>
  );
}
