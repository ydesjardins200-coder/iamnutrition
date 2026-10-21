"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError, type Plan } from "@/lib/api";
import { PLANS } from "@/lib/format";

/** The 3 Premium plans. "Choisir" opens Stripe Checkout (or sign-up if not logged in). */
export function PlanCards() {
  const router = useRouter();
  const [busy, setBusy] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(plan: Plan) {
    setBusy(plan); setError(null);
    try {
      window.location.href = (await api.checkout(plan)).url;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push(`/inscription?suivant=${encodeURIComponent("/tarifs")}`); return; }
      if (err instanceof ApiError && err.status === 409) { router.push("/app/abonnement"); return; }
      setError(err instanceof ApiError && err.status >= 500
        ? "Le paiement n'est pas disponible pour le moment. Réessaie dans quelques minutes."
        : err instanceof Error ? err.message : "Le paiement n'est pas disponible pour le moment.");
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-3">
        {PLANS.map((p) => {
          const best = Boolean(p.badge);
          return (
            <div key={p.id} className={`relative flex flex-col gap-5 rounded-3xl p-6 ${best ? "bg-spruce text-white" : "border border-line bg-surface"}`}>
              <div className="flex items-center justify-between">
                <span className={`font-display text-lg font-bold ${best ? "text-sprout" : ""}`}>{p.label}</span>
                {best && <span className="rounded-full bg-citrus px-2.5 py-0.5 text-xs font-bold text-spruce">{p.badge}</span>}
              </div>
              <div>
                <div className="font-display text-5xl font-extrabold tracking-tight">{p.price}</div>
                <div className={`mt-1 text-sm ${best ? "text-sprout/80" : "text-muted"}`}>soit {p.perMonth}, taxes en sus</div>
              </div>
              <button className={best ? "btn-light mt-auto" : "btn-ghost mt-auto"} disabled={busy !== null} onClick={() => choose(p.id)}>
                {busy === p.id ? "Ouverture du paiement…" : `Choisir ${p.label}`}
              </button>
            </div>
          );
        })}
      </div>
      {error && <div className="error mx-auto mt-5 max-w-lg text-center" role="alert">{error}</div>}
    </div>
  );
}
