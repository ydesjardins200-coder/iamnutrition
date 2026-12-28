"use client";

import Link from "next/link";
import { formatMoney } from "@/lib/shop";
import type { ProductSheet } from "@/lib/server";
import { photoPending } from "@/lib/supplements";
import { Rise } from "../home/fx";
import { useCart } from "./CartProvider";
import { SheetText } from "./SheetText";
import { ProductImage } from "./ShopPage";

/** /boutique/{id}: photo, price and cart button, then the description and the label's information. */
export function ProductPage({ p }: { p: ProductSheet }) {
  const { openWith, qty, catalog } = useCart();
  const inCart = qty(p.id);
  const pending = photoPending(p);
  const shipping = catalog.shippingCents == null ? null
    : catalog.shippingCents === 0 ? "Livraison gratuite au Canada."
    : `Livraison au Canada : ${formatMoney(catalog.shippingCents)}${catalog.freeShippingFromCents != null ? `, gratuite dès ${formatMoney(catalog.freeShippingFromCents)}` : ""}.`;
  return (
    <div className="mx-auto w-full max-w-[1240px] px-5 pb-16 pt-6 sm:px-8 lg:pb-24 lg:pt-10">
      <nav aria-label="Fil d'Ariane">
        <Link href="/boutique" className="inline-flex min-h-11 items-center gap-2 text-[0.95rem] font-semibold text-leaf-dark underline-offset-4 hover:underline">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 12H5M11 6l-6 6 6 6" /></svg>
          Tous les produits
        </Link>
      </nav>
      <div className="mt-3 grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-16">
        <div className="relative flex h-[320px] items-center justify-center overflow-hidden rounded-[28px] bg-sprout-2 sm:h-[440px] lg:sticky lg:top-28 lg:h-[540px]">
          <ProductImage p={p} eager className={`h-[78%] ${pending ? "opacity-45" : "drop-shadow-[0_18px_18px_rgba(18,55,42,.28)]"}`} />
          {pending && <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#44604f]">Photo à venir</span>}
        </div>
        <div>
          <p className="text-[0.8rem] font-bold uppercase tracking-[0.12em] text-leaf-dark">{p.brand}</p>
          <h1 lang="fr" className="mt-1 hyphens-auto break-words font-display text-[2.2rem] font-bold leading-[1.05] sm:text-[3rem]">{p.name}</h1>
          {p.format && <p className="mt-2 text-[#44604f]">{p.format}</p>}
          <p className="mt-4 text-2xl font-bold tabular-nums">
            {p.priceCents != null ? <>{formatMoney(p.priceCents)} <span className="text-sm font-medium text-[#44604f]">taxes en sus</span></> : <span className="text-lg font-semibold text-[#44604f]">Prix à venir</span>}
          </p>
          <button type="button" onClick={() => openWith(p.id)} className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-leaf-dark px-8 text-base font-semibold text-white transition hover:bg-spruce sm:w-auto">
            {inCart > 0 ? `Voir mon panier (${inCart})` : "Ajouter au panier"}
          </button>
          {shipping && <p className="mt-3 text-sm text-[#44604f]">{shipping}</p>}
          <Rise y={16}>
            <p className="mt-8 whitespace-pre-line break-words text-lg leading-relaxed text-[#33503f]">{p.description}</p>
            <SheetText s={p} className="mt-8 border-t border-line pt-8" />
          </Rise>
          <p className="mt-8 text-[0.85rem] leading-relaxed text-[#44604f]">
            Les suppléments ne remplacent pas une alimentation variée. Parle à ton médecin ou à ton pharmacien si tu prends des médicaments, si tu es enceinte ou si tu allaites.
          </p>
        </div>
      </div>
    </div>
  );
}
