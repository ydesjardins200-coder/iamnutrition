import type { Metadata } from "next";
import Link from "next/link";
import { ShopCheckoutPage } from "@/components/shop/ShopCheckoutPage";

export const metadata: Metadata = { title: "Caisse", robots: { index: false } };

/** The shop's checkout on the public site (with or without an account). */
export default function CheckoutPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-5 pb-16 pt-6 sm:px-8 lg:pt-10">
      <Link href="/boutique" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#44604f] hover:text-spruce">← Retour à la boutique</Link>
      <p className="mt-3 text-[0.78rem] font-bold uppercase tracking-[0.14em] text-leaf-dark">Boutique</p>
      <h1 className="mt-2 font-display text-[2.3rem] font-bold leading-[1.04] sm:text-[3rem]">Caisse</h1>
      <p className="mb-6 mt-2 text-lg text-[#33503f]">Ton adresse de livraison et ta carte, sur une page sécurisée.</p>
      <ShopCheckoutPage back="/boutique" backLabel="Retour à la boutique" />
    </div>
  );
}
