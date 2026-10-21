"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError, type Plan } from "./api";

/**
 * Stripe Checkout for a Premium plan. Not logged in → sign-up (then back to /tarifs);
 * subscription already active → Abonnement page; API unavailable → readable message.
 */
export function useCheckout() {
  const router = useRouter();
  const [busy, setBusy] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(plan: Plan) {
    setBusy(plan); setError(null);
    try {
      window.location.href = (await api.checkout(plan)).url;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push(`/inscription?suivant=${encodeURIComponent("/tarifs#forfaits")}`); return; }
      if (err instanceof ApiError && err.status === 409) { router.push("/app/abonnement"); return; }
      setError("Le paiement n'est pas disponible pour le moment. Réessaie dans quelques minutes.");
      setBusy(null);
    }
  }
  return { busy, error, choose };
}
