"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api, ApiError, type Plan } from "@/lib/api";
import { PLANS } from "@/lib/format";

const FEATURES = [
  "Plans de repas premium",
  "Analyses avancées",
  "Recettes exclusives",
  "Coaching personnalisé (IA)",
  "Défis & contenu exclusif",
  "Support prioritaire",
];

function Pricing() {
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(plan: Plan) {
    setBusy(plan); setError(null);
    try {
      const { url } = await api.checkout(plan);
      window.location.href = url;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.push(`/inscription?suivant=${encodeURIComponent("/tarifs")}`);
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        router.push("/app/abonnement");
        return;
      }
      setError(err instanceof Error ? err.message : "Erreur");
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <div className="mb-10 text-center">
        <h1 className="text-3xl font-extrabold">Débloque tout ton potentiel</h1>
        <p className="mt-2 text-muted">Un seul abonnement Premium. Choisis ta durée. Annulable en tout temps.</p>
        {params.get("annule") && <p className="mt-3 text-sm text-muted">Paiement annulé. Tu peux réessayer quand tu veux.</p>}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => (
          <div key={p.id} className={`card relative flex flex-col gap-4 ${p.badge ? "!border-brand ring-2 ring-brand/20" : ""}`}>
            {p.badge && (
              <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-brand px-3 py-1 text-xs font-semibold text-white">{p.badge}</span>
            )}
            <div className="text-sm font-semibold text-muted">{p.label}</div>
            <div className="text-4xl font-extrabold">{p.price}</div>
            <div className="text-sm text-muted">{p.perMonth}, taxes en sus</div>
            <button className={p.badge ? "btn-primary" : "btn-ghost"} disabled={busy !== null} onClick={() => choose(p.id)}>
              {busy === p.id ? "Redirection…" : "Choisir"}
            </button>
          </div>
        ))}
      </div>
      {error && <div className="error mx-auto mt-6 max-w-md text-center">{error}</div>}

      <div className="card mx-auto mt-10 max-w-xl">
        <div className="mb-3 font-semibold">Inclus dans Premium</div>
        <ul className="grid gap-2 text-sm sm:grid-cols-2">
          {FEATURES.map((f) => <li key={f} className="flex gap-2"><span className="text-brand">✓</span>{f}</li>)}
        </ul>
      </div>
    </div>
  );
}

export default function PricingPage() {
  return <Suspense><Pricing /></Suspense>;
}
