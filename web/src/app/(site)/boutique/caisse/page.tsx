import type { Metadata } from "next";
import Link from "next/link";
import { ShopCheckoutPage } from "@/components/shop/ShopCheckoutPage";

export const metadata: Metadata = { title: "Caisse", robots: { index: false } };

/** The shop's checkout on the public site (with or without an account). */
export default function CheckoutPage() {
  return (
    <div className="container-site max-w-3xl py-10 sm:py-14">
      <Link href="/#supplements" className="inline-flex min-h-11 items-center text-sm font-semibold text-spruce/70 hover:text-spruce">← Retour aux suppléments</Link>
      <h1 className="mt-2 font-display text-4xl font-bold">Caisse</h1>
      <p className="mb-6 mt-2 text-spruce/70">Ton adresse de livraison et ta carte, sur une page sécurisée.</p>
      <ShopCheckoutPage back="/#supplements" backLabel="Retour aux suppléments" />
    </div>
  );
}
