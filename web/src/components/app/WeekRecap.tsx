"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type UnitSystem, type WeekRecap } from "@/lib/api";
import { shortDate } from "@/lib/day";
import { Card, ICONS, Ico, fmtWeightDelta, nf0, nf1 } from "./ui";

/** Weekly recap (last 7 days). compact = Today page on Sunday and Monday. */
export function WeekRecapCard({ unit, compact = false }: { unit: UnitSystem; compact?: boolean }) {
  const [r, setR] = useState<WeekRecap | null>(null);
  useEffect(() => { api.weekRecap().then(setR).catch(() => {}); }, []);
  if (!r) return null;
  if (compact && r.daysLogged === 0) return null;

  if (compact) return (
    <Card className="mt-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sprout text-leaf-dark"><Ico d={ICONS.progress} size={20} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-bold">Ton bilan de la semaine</h2>
          <p className="mt-1 text-sm text-spruce/75">{r.daysLogged} jour{r.daysLogged > 1 ? "s" : ""} noté{r.daysLogged > 1 ? "s" : ""} sur 7. {r.tip}</p>
          <Link href="/app/progres#bilan" className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf">Voir le bilan<Ico d={ICONS.chevR} size={16} /></Link>
        </div>
      </div>
    </Card>
  );

  const pct = (a: number | null, b: number | null) => (a !== null && b ? Math.round((a / b) * 100) : null);
  const stats: [string, string, string?][] = [
    ["Jours notés", `${r.daysLogged} / 7`, r.streak > 1 ? `Série de ${r.streak} jours` : undefined],
    ["Calories (moyenne)", r.avgKcal !== null ? `${nf0.format(r.avgKcal)} kcal` : "—", r.targetKcal ? `Cible ${nf0.format(r.targetKcal)} · ${r.daysOnTarget} j. dans la cible` : undefined],
    ["Protéines (moyenne)", r.avgProteinG !== null ? `${nf0.format(r.avgProteinG)} g` : "—", r.targetProteinG ? `Cible ${nf0.format(r.targetProteinG)} g · ${r.daysProteinOk} j. atteinte` : undefined],
    ["Eau (moyenne)", `${nf1.format(r.avgWaterCups)} verres`, `Objectif ${nf0.format(r.waterTargetCups)} · ${pct(r.avgWaterCups, r.waterTargetCups) ?? 0} %`],
    ["Habitudes", `${r.habitsDone} / ${r.habitsPossible}`, undefined],
    ["Poids", r.weightChangeKg !== null ? fmtWeightDelta(r.weightChangeKg, unit) : "—", r.weightChangeKg === null ? "Pèse-toi 2 fois dans la semaine" : undefined],
  ];

  return (
    <Card className="mb-4 scroll-mt-24" as="section">
      <div id="bilan" className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Bilan des 7 derniers jours</h2>
        <span className="text-sm text-spruce/60">{shortDate(r.from)} au {shortDate(r.to)}</span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {stats.map(([l, v, sub]) => (
          <div key={l} className="rounded-2xl bg-spruce/[0.035] p-3">
            <dt className="text-xs text-spruce/60">{l}</dt>
            <dd className="font-display text-xl font-bold tabular-nums">{v}</dd>
            {sub && <dd className="text-xs text-spruce/60">{sub}</dd>}
          </div>
        ))}
      </dl>
      <p className="mt-4 flex gap-2 rounded-2xl bg-sprout-2 p-4 text-sm text-spruce/85"><Ico d={ICONS.check} size={18} className="mt-0.5 shrink-0 text-leaf" />{r.tip}</p>
    </Card>
  );
}
