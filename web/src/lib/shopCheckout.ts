import { api, type ShopItem } from "./api";
import { stripeSetup } from "./stripeKey";

const KEY = "iam_caisse_v1";
export interface PendingCheckout { items: ShopItem[]; from?: "app" }

/**
 * Starts the payment of a shop order. With a publishable key: our own checkout page, with Stripe's payment page
 * inside it (the cart lines wait in sessionStorage for that page: ids, quantities and prices, nothing personal).
 * Without: the page hosted by Stripe. Returns the address to go to.
 */
export async function shopCheckoutUrl(items: ShopItem[], from?: "app"): Promise<string> {
  if ((await stripeSetup()).key) {
    try {
      sessionStorage.setItem(KEY, JSON.stringify({ items, from } satisfies PendingCheckout));
      return from === "app" ? "/app/produits/caisse" : "/boutique/caisse";
    } catch { /* storage blocked: the hosted page needs none */ }
  }
  const { url } = await api.shopCheckout(items, from);
  if (!url) throw new Error("no url");
  return url;
}

export function pendingCheckout(): PendingCheckout | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as PendingCheckout | null;
    return v && Array.isArray(v.items) && v.items.length > 0 ? v : null;
  } catch { return null; }
}
