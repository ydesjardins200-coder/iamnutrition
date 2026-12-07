import type { Metadata } from "next";
import Link from "next/link";
import { ClearCart } from "@/components/shop/ClearCart";

export const metadata: Metadata = { title: "Merci pour ta commande", robots: { index: false } };

export default function ThankYouPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-[1240px] items-center justify-center px-5 py-14 sm:px-8 lg:py-20">
      <ClearCart />
      <div className="slide-up flex w-full max-w-xl flex-col items-center rounded-[28px] border border-line bg-surface px-6 py-12 text-center shadow-[0_30px_60px_-44px_rgba(18,55,42,.55)] sm:px-12">
        <span className="relative grid h-16 w-16 place-items-center rounded-full bg-leaf-dark text-white">
          <span aria-hidden className="home-ping absolute inset-0 rounded-full bg-leaf/40" />
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="relative">
            <path className="draw-line" pathLength={1} d="m5 12 5 5L20 7" style={{ "--d": "300ms" } as React.CSSProperties} />
          </svg>
        </span>
        <p className="mt-6 text-[0.78rem] font-bold uppercase tracking-[0.14em] text-leaf-dark">Commande reçue</p>
        <h1 className="mt-2 font-display text-[2rem] font-bold leading-[1.08] sm:text-[2.6rem]">Merci pour ta commande!</h1>
        <p className="mt-3 max-w-md text-lg text-[#33503f]">Tu recevras un courriel de confirmation avec le détail de ta commande et de la livraison.</p>
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link href="/boutique" className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-leaf-dark px-7 text-base font-semibold text-white transition hover:bg-spruce">Retour à la boutique</Link>
          <Link href="/" className="inline-flex min-h-[52px] items-center justify-center rounded-full border border-[#c9d6c2] bg-white px-7 text-base font-semibold text-spruce transition hover:border-leaf hover:text-leaf-dark">Accueil</Link>
        </div>
      </div>
    </div>
  );
}
