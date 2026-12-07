"use client";

import Link from "next/link";
import { ICONS, Ico, PageHead } from "@/components/app/ui";
import { ShopCheckoutPage } from "@/components/shop/ShopCheckoutPage";

/** The shop's checkout, in the app: the member pays without leaving it. */
export default function AppCheckoutPage() {
  return (
    <>
      <Link href="/app/produits" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-spruce/70 hover:text-spruce"><Ico d={ICONS.chevL} size={16} />Produits</Link>
      <PageHead title="Caisse" sub="Ton adresse de livraison et ta carte. La prochaine fois, tu commanderas en un clic." />
      <ShopCheckoutPage back="/app/produits" backLabel="Retour aux produits" />
    </>
  );
}
