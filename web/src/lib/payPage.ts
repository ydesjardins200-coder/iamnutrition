"use client";

import type { Appearance, Stripe, StripeCheckoutElementsSdk, StripeCheckoutLoadActionsSuccess, StripeCheckoutSession } from "@stripe/stripe-js";
import { useEffect, useRef, useState } from "react";

/**
 * Our own payment pages (Premium, the shop's checkout): the page, the summary and the Pay button are ours;
 * Stripe draws the card fields, the wallet buttons and the delivery address inside frames it serves (Elements,
 * on a Checkout Session in "elements" mode). The card never touches our pages nor our servers, and the amounts
 * shown always come from Stripe's session.
 */
export type PayActions = StripeCheckoutLoadActionsSuccess;
export type PaySession = StripeCheckoutSession;
export interface PayPage {
  state: "loading" | "ready" | "error";
  /** Readable reason when state is "error". */
  message: string | null;
  checkout: StripeCheckoutElementsSdk | null;
  actions: PayActions | null;
  session: PaySession | null;
}

const LOADING: PayPage = { state: "loading", message: null, checkout: null, actions: null, session: null };
const DOWN = "Le paiement ne s'affiche pas pour le moment. Vérifie ta connexion et réessaie.";

const loaded = new Map<string, Promise<Stripe | null>>();
/** Stripe.js is only ever loaded here, from js.stripe.com (never bundled), and only when a payment page opens. */
function stripeFor(key: string): Promise<Stripe | null> {
  let s = loaded.get(key);
  if (!s) {
    s = import("@stripe/stripe-js/pure").then(({ loadStripe }) => loadStripe(key, { locale: "fr-CA" }));
    s.catch(() => loaded.delete(key));
    loaded.set(key, s);
  }
  return s;
}

/** Stripe's fields in our colours, light or dark like the page around them (read from the page's own variables). */
function appearance(): Appearance {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const dark = root.dataset.theme === "dark";
  const ink = v("--spruce", "#12372a");
  const action = v("--leaf-dark", "#2f7232");
  const edge = dark ? v("--line", "#24332a") : "#b9c7b3";
  return {
    theme: dark ? "night" : "stripe",
    variables: {
      colorPrimary: action,
      colorBackground: v("--surface", "#ffffff"),
      colorText: ink,
      colorTextSecondary: dark ? v("--muted", "#9cb0a3") : "#44604f",
      colorTextPlaceholder: dark ? "#7f9487" : "#6b8274",
      colorDanger: v("--danger", "#b3261e"),
      // System fonts: nothing is fetched from a third party to draw the fields.
      fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
      fontSizeBase: "16px",
      borderRadius: "14px",
    },
    rules: {
      ".Input": { border: `1px solid ${edge}`, boxShadow: "none", padding: "15px 16px" },
      ".Input:focus": { borderColor: action, boxShadow: "0 0 0 3px rgba(62,142,65,.28)" },
      ".Label": { color: ink, fontSize: "14px", fontWeight: "600", marginBottom: "6px" },
      ".Tab": { border: `1px solid ${edge}`, boxShadow: "none" },
      ".Tab--selected": { borderColor: action, boxShadow: "0 0 0 1px " + action },
      ".Block": { border: `1px solid ${edge}`, boxShadow: "none" },
    },
  };
}

/**
 * Opens a payment on Stripe for the page. sessionKey names what is being paid (a plan, a cart): when it changes,
 * a new session replaces the old one. getSecret asks our API for the session and returns its client secret.
 * explain turns an error of our API into a sentence (null: the general message).
 */
export function usePayPage(publishableKey: string | null, sessionKey: string | null, getSecret: () => Promise<string>, explain?: (e: unknown) => string | null): PayPage {
  const [page, setPage] = useState<PayPage>(LOADING);
  // Kept in refs: a new function on each render must not open a second session.
  const secret = useRef(getSecret); secret.current = getSecret;
  const why = useRef(explain); why.current = explain;

  useEffect(() => {
    if (!publishableKey || !sessionKey) return;
    let off = false;
    setPage(LOADING);
    (async () => {
      try {
        const stripe = await stripeFor(publishableKey);
        if (!stripe) throw new Error("Stripe.js");
        // Our API first: its refusals (already subscribed, prices changed) are ours to explain.
        const clientSecret = await secret.current();
        if (off) return;
        const checkout = stripe.initCheckoutElementsSdk({ clientSecret, adaptivePricing: { allowed: false }, elementsOptions: { appearance: appearance() } });
        checkout.on("change", (session) => { if (!off) setPage((p) => (p.state === "ready" ? { ...p, session } : p)); });
        const result = await checkout.loadActions();
        if (off) return;
        if (result.type === "error") throw new Error(result.error.message);
        setPage({ state: "ready", message: null, checkout, actions: result.actions, session: result.actions.getSession() });
      } catch (e) {
        if (!off) setPage({ ...LOADING, state: "error", message: why.current?.(e) ?? DOWN });
      }
    })();
    return () => { off = true; };
  }, [publishableKey, sessionKey]);

  return page;
}

/** An amount of the session in cents (CAD: the smallest unit is the cent). */
export const cents = (a: { minorUnitsAmount: number } | null | undefined) => a?.minorUnitsAmount ?? 0;
