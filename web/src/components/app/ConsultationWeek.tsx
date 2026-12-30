"use client";

import Link from "next/link";
import { useState } from "react";
import { useMe } from "@/components/MeProvider";
import { api } from "@/lib/api";
import { shortDate } from "@/lib/day";
import { trainingApi } from "@/lib/training";
import { upgradeHref } from "@/lib/carry";

type Summary = { from: string; to: string; food: number; active: number; minutes: number };

export function ConsultationWeek() {
  const { me } = useMe();
  const [result, setResult] = useState<Summary | "loading" | "error" | null>(null);
  const open = !!result && typeof result === "object";

  async function show() {
    setResult("loading");
    try {
      const week = await api.weekRecap();
      const end = Date.parse(week.to);
      const dates = Array.from({ length: 7 }, (_, i) => new Date(end - i * 86400000).toISOString().slice(0, 10));
      if (week.from !== dates[6]) throw new Error("period");
      const days = await Promise.all(dates.map(date => trainingApi.day(date)));
      const active = days.filter(day => day.entries.length > 0);
      setResult({ from: week.from, to: week.to, food: week.daysLogged, active: active.length,
        minutes: active.reduce((sum, day) => sum + day.minutes, 0) });
    } catch {
      setResult("error");
    }
  }

  if (!me?.hasProfile) return null;
  return (
    <section aria-label="Préparer ma consultation" className="my-5 rounded-3xl bg-spruce p-5 text-white">
      <h2 className="font-display text-xl font-bold">Mes repas et mes entraînements</h2>
      <p className="mt-1 text-sm text-white/85">Montre ton bilan à ton pro en consultation. Ce qu&apos;il voit à distance se règle dans Compte.</p>
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <button type="button" className="min-h-11 rounded-full bg-[#a6dc8c] px-4 font-bold text-spruce" aria-expanded={open}
          disabled={result === "loading"} onClick={() => open ? setResult(null) : show()}>
          {result === "loading" ? "Chargement…" : open ? "Masquer le bilan" : "Voir mes 7 derniers jours"}
        </button>
        <Link className="font-semibold underline" href="/app/entrainement">Noter une séance</Link>
      </div>
      {result === "error" && <p role="alert" className="mt-3">Bilan incomplet. Réessaie dans un instant.</p>}
      {open && <div className="mt-4 border-t border-white/25 pt-4" aria-live="polite">
        <p className="text-sm">Du {shortDate(result.from)} au {shortDate(result.to)}</p>
        <p className="my-2 font-semibold">Jours avec repas notés · {result.food}/7</p>
        <p className="font-semibold">Jours avec exercices notés · {result.active}/7 ({result.minutes} min)</p>
        <p className="mt-2 text-sm text-white/85">Seules les entrées enregistrées sont comptées.</p>
        {me.premium ? <Link className="mt-3 inline-block underline" href="/app/entrainement">Ouvrir mes entraînements</Link> :
          <div className="mt-4 rounded-2xl bg-white/10 p-4">
            <p>Avec Premium, suis ta séance avec une minuterie de repos et consulte les vitamines et minéraux de ton bilan.</p>
            <Link className="mt-3 inline-block font-bold text-[#d6ebc4] underline" href={upgradeHref("seance", "/app/entrainement")}>Découvrir Premium</Link>
          </div>}
      </div>}
    </section>
  );
}
