"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { cartTotals, useShopCatalog, type CartLine, type CartTotals, type ShopCatalog } from "@/lib/shop";

interface CartCtx {
  /** Products, prices and shipping from Admin › Boutique. */
  catalog: ShopCatalog;
  lines: CartLine[];
  totals: CartTotals;
  open: boolean;
  setOpen: (v: boolean) => void;
  qty: (id: string) => number;
  setQty: (id: string, qty: number) => void;
  clear: () => void;
  /** Opens the drawer; if a product is given and absent from the cart, adds it (qty 1). */
  openWith: (id?: string) => void;
}

const Ctx = createContext<CartCtx | null>(null);
const KEY = "iam_cart_v1";

/** Cart kept in this browser (localStorage, convenience only: nothing personal). */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [open, setOpen] = useState(false);
  const catalog = useShopCatalog();

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setLines((JSON.parse(raw) as CartLine[]).filter((l) => typeof l.id === "string" && l.qty > 0));
    } catch { /* storage unavailable: empty cart */ }
  }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* ignore */ } }, [lines]);

  const setQty = useCallback((id: string, qty: number) => {
    const q = Math.max(0, Math.min(catalog.maxQty, Math.round(qty)));
    setLines((ls) => {
      if (q === 0) return ls.filter((l) => l.id !== id);
      return ls.some((l) => l.id === id) ? ls.map((l) => (l.id === id ? { id, qty: q } : l)) : [...ls, { id, qty: q }];
    });
  }, [catalog.maxQty]);
  const qty = useCallback((id: string) => lines.find((l) => l.id === id)?.qty ?? 0, [lines]);
  const openWith = useCallback((id?: string) => {
    if (id) setLines((ls) => (ls.some((l) => l.id === id) ? ls : [...ls, { id, qty: 1 }]));
    setOpen(true);
  }, []);

  const clear = useCallback(() => setLines((ls) => (ls.length ? [] : ls)), []);

  const value = useMemo<CartCtx>(() => ({
    catalog, lines, totals: cartTotals(lines, catalog), open, setOpen, qty, setQty, clear, openWith,
  }), [catalog, lines, open, qty, setQty, clear, openWith]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Like useCart, but null outside the provider (header shown on pages without a shop, e.g. 404). */
export const useCartOptional = () => useContext(Ctx);

export function useCart() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useCart hors CartProvider");
  return v;
}
