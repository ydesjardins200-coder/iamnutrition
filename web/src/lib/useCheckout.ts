"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError, type Plan } from "./api";
import { track } from "./measure";
import { stripeSetup } from "./stripeKey";

/**
 * Payment for a Premium plan. With a publishable key: our own payment page in the app (/app/abonnement/paiement).
 * Without: Stripe's hosted page (a redirect). Not logged in → sign-up, which keeps the plan and leads to its payment;
 * subscription already active → Abonnement page; API unavailable → readable message.
 */
export function useCheckout() {
  const router = useRouter();
  const [busy, setBusy] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(plan: Plan) {
    setBusy(plan); setError(null);
    track("select_plan", { forfait: plan });
    try {
      if ((await stripeSetup()).key) {
        // Who is asking first, so a visitor goes to sign-up and a subscriber to their subscription, as with the hosted page.
        const status = await api.billingStatus();
        if (status.premium || status.needsPayment) { router.push("/app/abonnement"); return; }
        router.push(`/app/abonnement/paiement?forfait=${plan}`);
        return;
      }
      const { url } = await api.checkout(plan);
      if (!url) throw new Error("no url");
      window.location.href = url;
    } catch (err) {
      // A visitor: the account first, the chosen plan kept, then straight to its payment page.
      if (err instanceof ApiError && err.status === 401) { router.push(`/inscription?suivant=${encodeURIComponent(`/app/abonnement/paiement?forfait=${plan}`)}`); return; }
      if (err instanceof ApiError && err.status === 409) { router.push("/app/abonnement"); return; }
      setError("Le paiement n'est pas disponible pour le moment. Réessaie dans quelques minutes.");
      setBusy(null);
    }
  }
  return { busy, error, choose };
}
