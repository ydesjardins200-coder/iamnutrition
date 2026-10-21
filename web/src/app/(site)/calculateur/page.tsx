"use client";

import Link from "next/link";
import { useState } from "react";
import { BodyForm, emptyBody, type BodyValues } from "@/components/BodyForm";
import { TargetsView } from "@/components/TargetsView";
import type { NutritionTargets } from "@/lib/api";
import { calcWithFallback } from "@/lib/calc";

export default function CalculatorPage() {
  const [age, setAge] = useState(30);
  const [body, setBody] = useState<BodyValues>(emptyBody);
  const [result, setResult] = useState<NutritionTargets | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [special, setSpecial] = useState(false);
  const minor = age < 18;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (minor || special) { setResult(null); return; }
    setBusy(true); setError(null);
    try {
      setResult(await calcWithFallback({ age, ...body }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-[420px_1fr]">
      <form onSubmit={submit} className="card flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-bold">Parle-nous de toi</h1>
          <p className="text-sm text-muted">Calcule tes besoins en calories, protéines, glucides, lipides et eau.</p>
        </div>
        <label className="field"><span>Âge</span>
          <input className="input" type="number" min={18} max={100} value={age} onChange={(e) => setAge(Number(e.target.value))} />
        </label>
        <BodyForm value={body} onChange={setBody} pace />
        <label className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]" checked={special} onChange={(e) => setSpecial(e.target.checked)} />
          <span>Je suis enceinte ou j&apos;allaite, ou j&apos;ai une condition médicale qui touche mon alimentation.</span>
        </label>
        {error && <div className="error">{error}</div>}
        <button className="btn-primary" disabled={busy}>{busy ? "Calcul…" : "Calculer"}</button>
      </form>
      <div className="flex flex-col gap-4">
        {minor || special ? (
          <div className="card flex flex-col gap-3" role="status">
            <h2 className="font-display text-2xl font-bold">Parlons-en avec un professionnel</h2>
            <p className="text-muted">
              {minor
                ? "Le calcul est offert à partir de 18 ans. Avant cet âge, les besoins changent avec la croissance : un professionnel de la santé pourra t'accompagner."
                : "Pendant une grossesse, l'allaitement ou avec une condition médicale, les besoins sont différents. Une nutritionniste ou ton médecin pourra établir des cibles adaptées à ta situation."}
            </p>
            <p className="text-sm text-muted">Tu peux quand même explorer l&apos;application : le journal alimentaire et le suivi de tes habitudes restent disponibles.</p>
          </div>
        ) : result ? (
          <>
            <TargetsView t={result} />
            <div className="card flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted">Crée ton compte pour sauvegarder ton profil et obtenir ton plan de repas.</p>
              <Link href="/inscription" className="btn-primary">Créer mon compte</Link>
            </div>
          </>
        ) : (
          <div className="card grid min-h-64 place-items-center text-center text-muted">
            Remplis le formulaire pour voir tes besoins quotidiens.
          </div>
        )}
      </div>
    </div>
  );
}
