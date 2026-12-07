/**
 * Audience measurement (Google Tag Manager), off by default and opt-in (Quebec Law 25):
 * - nothing loads unless NEXT_PUBLIC_GTM_ID is set at build AND the visitor has accepted in the banner;
 * - never in the member's app, the pro portal nor the admin, where health data lives: only the public site and the
 *   pages of a purchase (plans, payment, shop). See <Measure /> for the guard;
 * - the events below carry what was bought and for how much, never who (no email, no name, no health answer).
 */
export const GTM_ID = (process.env.NEXT_PUBLIC_GTM_ID ?? "").trim();
export const MEASURE_ON = /^GTM-[A-Z0-9]+$/.test(GTM_ID);

export interface Consent { analytics: boolean; ads: boolean; at: string }
const KEY = "iam_temoins_v1";

export function readConsent(): Consent | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Consent> | null;
    return c && typeof c.analytics === "boolean" && typeof c.ads === "boolean" ? { analytics: c.analytics, ads: c.ads, at: String(c.at ?? "") } : null;
  } catch { return null; }
}

export function saveConsent(analytics: boolean, ads: boolean) {
  try { localStorage.setItem(KEY, JSON.stringify({ analytics, ads, at: new Date().toISOString() } satisfies Consent)); } catch { /* no storage: asked again next time */ }
  window.dispatchEvent(new Event("iam-temoins"));
}

/** Opens the banner again (the "Témoins" link of the footer), to change a choice already made. */
export const openConsent = () => window.dispatchEvent(new Event("iam-temoins-ouvrir"));

/** The parts of the member's area that are about buying, not about health: the plans, the payment, the shop. */
const BUYING = ["/app/abonnement", "/app/produits"];
/** Where measurement may run: the public site and the pages of a purchase. Everywhere else in the app, the pro portal and the admin: never. */
export function measured(path: string): boolean {
  if (!/^\/(app|pro|admin)(\/|$)/.test(path)) return true;
  return BUYING.some((p) => path === p || path.startsWith(p + "/"));
}

type Layer = Record<string, unknown>[];
const win = () => window as unknown as { dataLayer?: Layer; __iamGtm?: boolean };
/** True once Tag Manager was loaded in this page (so: configured, accepted, and on a measured page). */
export const measuring = () => typeof window !== "undefined" && win().__iamGtm === true;

/** Loads Tag Manager, with Google's consent mode set from the visitor's choice. Called by <Measure /> only. */
export function startMeasuring(c: Consent) {
  const w = win();
  if (w.__iamGtm || !MEASURE_ON) return;
  w.__iamGtm = true;
  const layer = (w.dataLayer ??= []);
  // gtag() pushes its own arguments object: consent mode reads that exact shape (Google's documented snippet).
  // eslint-disable-next-line prefer-rest-params
  const gtag = function () { layer.push(arguments as unknown as Record<string, unknown>); } as (...args: unknown[]) => void;
  const on = (v: boolean) => (v ? "granted" : "denied");
  gtag("consent", "default", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
  gtag("consent", "update", { analytics_storage: on(c.analytics), ad_storage: on(c.ads), ad_user_data: on(c.ads), ad_personalization: on(c.ads) });
  layer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(GTM_ID)}`;
  document.head.appendChild(s);
}

/** One event of the journey (sign_up, begin_checkout, purchase…). Does nothing unless Tag Manager is running here. */
export function track(event: string, params: Record<string, unknown> = {}) {
  if (!measuring()) return;
  const layer = (win().dataLayer ??= []);
  if ("ecommerce" in params) layer.push({ ecommerce: null }); // GA4: clear the previous purchase data first
  layer.push({ event, ...params });
}

export interface MeasuredItem { item_id: string; item_name: string; price: number; quantity: number }
const dollars = (cents: number) => Math.round(cents) / 100;
export const item = (id: string, name: string, cents: number, quantity = 1): MeasuredItem => ({ item_id: id, item_name: name, price: dollars(cents), quantity });

/** begin_checkout, in GA4's shape. */
export function trackCheckout(totalCents: number, items: MeasuredItem[]) {
  track("begin_checkout", { ecommerce: { currency: "CAD", value: dollars(totalCents), items } });
}

/** purchase, in GA4's shape, once per transaction in this browser tab (a reload of the thank-you page counts nothing). */
export function trackPurchase(id: string, totalCents: number, items: MeasuredItem[], extra: { taxCents?: number; shippingCents?: number } = {}) {
  if (!measuring()) return;
  const key = `iam_achat_${id}`;
  try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* counted anyway */ }
  track("purchase", { ecommerce: { transaction_id: id, currency: "CAD", value: dollars(totalCents), tax: dollars(extra.taxCents ?? 0), shipping: dollars(extra.shippingCents ?? 0), items } });
}
