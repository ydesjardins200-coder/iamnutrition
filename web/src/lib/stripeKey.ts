import { api } from "./api";

let cached: Promise<{ key: string | null; testMode: boolean }> | null = null;

/**
 * The Stripe publishable key (pk_…, public by design), needed to show Stripe's payment page inside our pages.
 * First the one the API holds next to its secret key (Railway, Stripe__PublishableKey: the pair always matches),
 * otherwise the one built into the site (Netlify, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).
 * None: payments fall back to the page hosted by Stripe (a redirect), as before.
 */
export function stripeSetup(): Promise<{ key: string | null; testMode: boolean }> {
  cached ??= api.billingConfig()
    .then((c) => ({ key: c.publishableKey ?? fromSite(c.testMode), testMode: c.testMode }))
    .catch(() => { cached = null; return { key: null, testMode: false }; });
  return cached;
}

/** The site's own key, only if it is of the same kind (test or live) as the API's secret key: a mixed pair cannot pay. */
function fromSite(testMode: boolean): string | null {
  const k = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim();
  return k && k.startsWith(testMode ? "pk_test_" : "pk_live_") ? k : null;
}
