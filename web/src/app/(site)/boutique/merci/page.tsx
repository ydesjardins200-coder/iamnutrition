import type { Metadata } from "next";
import Link from "next/link";
import { ClearCart } from "@/components/shop/ClearCart";

export const metadata: Metadata = { title: "Merci pour ta commande", robots: { index: false } };

export default function ThankYouPage() {
  return (
    <div className="container-site flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <ClearCart />
      <span className="grid h-16 w-16 place-items-center rounded-full bg-sprout text-leaf">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg>
      </span>
      <h1 className="mt-6 font-display text-4xl font-bold">Merci pour ta commande!</h1>
      <p className="mt-3 max-w-md text-lg text-spruce/75">Tu recevras un courriel de confirmation avec le détail de ta commande et de la livraison.</p>
      <Link href="/" className="btn-primary mt-8 min-h-12 !px-6">Retour à l&apos;accueil</Link>
    </div>
  );
}
