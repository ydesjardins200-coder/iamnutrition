import { SUPPLEMENT_PRODUCTS, type Product } from "./supplements";

/**
 * Shop rules (display). To fill in when Dominic/Yan confirm:
 * - SHIPPING_CENTS: flat shipping fee (null = to be confirmed)
 * - FREE_SHIPPING_FROM_CENTS: free shipping from this subtotal (null = none)
 * Taxes: calculated at checkout (depend on the delivery address).
 */
export const SHOP = {
  currency: "CAD",
  SHIPPING_CENTS: null as number | null,
  FREE_SHIPPING_FROM_CENTS: null as number | null,
  MAX_QTY: 10,
};

export type CartLine = { id: string; qty: number };

export const productById = (id: string): Product | undefined => SUPPLEMENT_PRODUCTS.find((p) => p.id === id);

const money = new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" });
export const formatMoney = (cents: number) => money.format(cents / 100);

export interface CartTotals {
  count: number;
  subtotalCents: number;
  /** null = at least one price, or shipping, still to be confirmed. */
  shippingCents: number | null;
  pricesReady: boolean;
}

export function cartTotals(lines: CartLine[]): CartTotals {
  let count = 0, subtotal = 0, ready = true;
  for (const l of lines) {
    const p = productById(l.id);
    if (!p || l.qty <= 0) continue;
    count += l.qty;
    if (p.priceCents === null) ready = false;
    else subtotal += p.priceCents * l.qty;
  }
  let shipping: number | null = null;
  if (count > 0 && ready) {
    if (SHOP.FREE_SHIPPING_FROM_CENTS !== null && subtotal >= SHOP.FREE_SHIPPING_FROM_CENTS) shipping = 0;
    else shipping = SHOP.SHIPPING_CENTS;
  }
  return { count, subtotalCents: subtotal, shippingCents: shipping, pricesReady: ready && count > 0 };
}
