"use client";

import { useEffect, useRef, useState } from "react";
import { ErrorNote, Spinner } from "@/components/app/ui";

/**
 * Stripe's payment page, shown inside our own page (Checkout "embedded page"): the member never leaves the app.
 * The card fields live in a frame served by Stripe: the card never touches our pages nor our servers.
 * getSecret asks our API for a new Checkout session and returns its client secret.
 */
export function EmbeddedCheckout({ publishableKey, getSecret, onError }: { publishableKey: string; getSecret: () => Promise<string>; onError?: (e: unknown) => string | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [message, setMessage] = useState<string | null>(null);
  // Kept in refs: a new function on each render must not start a second payment page.
  const secret = useRef(getSecret); secret.current = getSecret;
  const explain = useRef(onError); explain.current = onError;

  useEffect(() => {
    let off = false;
    let page: { destroy(): void } | null = null;
    (async () => {
      try {
        // Stripe.js is only ever loaded here, from js.stripe.com (never bundled), and only when a payment starts.
        const { loadStripe } = await import("@stripe/stripe-js/pure");
        const stripe = await loadStripe(publishableKey);
        if (!stripe) throw new Error("Stripe.js");
        const created = await stripe.createEmbeddedCheckoutPage({ fetchClientSecret: () => secret.current() });
        if (off || !box.current) { created.destroy(); return; }
        page = created;
        created.mount(box.current);
        setState("ready");
      } catch (e) {
        if (off) return;
        setMessage(explain.current?.(e) ?? "Le paiement ne s'affiche pas pour le moment. Vérifie ta connexion et réessaie.");
        setState("error");
      }
    })();
    return () => { off = true; page?.destroy(); };
  }, [publishableKey]);

  return (
    <div>
      {state === "loading" && <div className="py-10"><Spinner /><p className="mt-3 text-center text-sm text-spruce/65">Ouverture du paiement sécurisé…</p></div>}
      {state === "error" && <ErrorNote>{message}</ErrorNote>}
      {/* Stripe draws its page here. White behind it: Stripe's page has its own light colours. */}
      <div ref={box} data-testid="paiement-stripe" className={state === "ready" ? "overflow-hidden rounded-[24px] bg-white p-2 shadow-[0_1px_2px_rgba(18,55,42,.06),0_8px_24px_-16px_rgba(18,55,42,.28)] sm:p-4" : ""} />
    </div>
  );
}
