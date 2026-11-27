"use client";

import { useEffect, useState } from "react";
import { SUPPLEMENT_PRODUCTS, type Product } from "./supplements";

/**
 * Shop catalog: products, prices and shipping come from the API (Admin › Boutique). The site starts with the
 * built-in list (no prices) and replaces it when the API answers. The API stays the price authority at checkout.
 * Taxes: calculated at checkout (they depend on the delivery address).
 */
export interface ShopCatalog {
  products: Product[];
  /** Flat shipping fee in cents; null = to be confirmed (checkout closed). */
  shippingCents: number | null;
  /** Free shipping from this subtotal; null = never. */
  freeShippingFromCents: number | null;
  maxQty: number;
}

export const DEFAULT_CATALOG: ShopCatalog = { products: SUPPLEMENT_PRODUCTS, shippingCents: null, freeShippingFromCents: null, maxQty: 10 };

let pending: Promise<ShopCatalog> | null = null;
/** One request per page load, shared by everything that shows the shop. */
export function loadCatalog(fresh = false): Promise<ShopCatalog> {
  if (fresh) pending = null;
  pending ??= fetch("/api/shop/catalog")
    .then((r) => (r.ok ? (r.json() as Promise<ShopCatalog>) : DEFAULT_CATALOG))
    .then((c) => (Array.isArray(c.products) ? c : DEFAULT_CATALOG))
    .catch(() => DEFAULT_CATALOG);
  return pending;
}

export function useShopCatalog(): ShopCatalog {
  const [catalog, setCatalog] = useState(DEFAULT_CATALOG);
  useEffect(() => { let on = true; loadCatalog().then((c) => { if (on) setCatalog(c); }); return () => { on = false; }; }, []);
  return catalog;
}

export type CartLine = { id: string; qty: number };

const money = new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" });
export const formatMoney = (cents: number) => money.format(cents / 100);

export interface CartTotals {
  count: number;
  subtotalCents: number;
  /** null = at least one price, or shipping, still to be confirmed. */
  shippingCents: number | null;
  pricesReady: boolean;
}

/** Lines whose product left the shop are ignored. */
export function cartTotals(lines: CartLine[], catalog: ShopCatalog): CartTotals {
  let count = 0, subtotal = 0, ready = true;
  for (const l of lines) {
    const p = catalog.products.find((x) => x.id === l.id);
    if (!p || l.qty <= 0) continue;
    count += l.qty;
    if (p.priceCents === null) ready = false;
    else subtotal += p.priceCents * l.qty;
  }
  let shipping: number | null = null;
  if (count > 0 && ready) {
    if (catalog.freeShippingFromCents !== null && subtotal >= catalog.freeShippingFromCents) shipping = 0;
    else shipping = catalog.shippingCents;
  }
  return { count, subtotalCents: subtotal, shippingCents: shipping, pricesReady: ready && count > 0 };
}
