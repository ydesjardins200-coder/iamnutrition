"use client";

import { useEffect } from "react";
import { useCart } from "./CartProvider";

/** Empties the cart after a successful payment (Stripe return). */
export function ClearCart() {
  const { clear } = useCart();
  useEffect(() => { clear(); }, [clear]);
  return null;
}
