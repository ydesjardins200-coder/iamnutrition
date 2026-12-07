import type { Metadata } from "next";
import { ShopCheckout } from "@/components/checkout/ShopCheckout";

export const metadata: Metadata = { title: "Caisse", robots: { index: false } };

/**
 * The shop's checkout on the public site (with or without an account). In its own route group: no site menu nor
 * footer around a payment, only the way back to the shop.
 */
export default function CheckoutPage() {
  return <ShopCheckout back="/boutique" backLabel="Retour à la boutique" home="/boutique" homeLabel="I AM NUTRITION, retour à la boutique" />;
}
