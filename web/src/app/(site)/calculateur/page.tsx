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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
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
          <input className="input" type="number" min={14} max={100} value={age} onChange={(e) => setAge(Number(e.target.value))} />
        </label>
        <BodyForm value={body} onChange={setBody} />
        {error && <div className="error">{error}</div>}
        <button className="btn-primary" disabled={busy}>{busy ? "Calcul…" : "Calculer"}</button>
      </form>
      <div className="flex flex-col gap-4">
        {result ? (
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
