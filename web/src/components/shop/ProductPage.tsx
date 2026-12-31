"use client";

import "./product-detail.css";
import Link from "next/link";
import { useRef } from "react";
import { DEFAULT_CATALOG, formatMoney } from "@/lib/shop";
import { productText, portionCost } from "@/lib/productDetail";
import type { ProductSheet } from "@/lib/server";
import { useCart } from "./CartProvider";
import { SheetText } from "./SheetText";
import { ProductImage } from "./ShopPage";

export function ProductPage({ p }: { p: ProductSheet }) {
  const { openWith, qty, catalog, totals } = useCart();
  const zoom = useRef<HTMLDialogElement>(null);
  const inCart = qty(p.id);
  const item = catalog === DEFAULT_CATALOG ? p : catalog.products.find(x => x.id === p.id);
  const price = item?.priceCents ?? null;
  const format = item ? item.format : p.format;
  const cost = portionCost(format, price);
  const { description, nutrition } = productText(p.description);
  const threshold = catalog.freeShippingFromCents;
  const shipping = catalog.shippingCents == null ? "Frais de livraison à confirmer."
    : catalog.shippingCents === 0 ? "Livraison gratuite au Canada."
    : `Livraison au Canada : ${formatMoney(catalog.shippingCents)}${threshold != null ? `, gratuite dès ${formatMoney(threshold)}` : ""}.`;
  const projected = price != null && (!totals.count || totals.pricesReady)
    ? totals.subtotalCents + (inCart ? 0 : price) : null;
  const buy = inCart > 0 ? `Voir mon panier (${inCart})` : !item ? "Indisponible" : "Ajouter au panier";
  const action = <button type="button" className="pd-buy" disabled={!inCart && (!item || catalog === DEFAULT_CATALOG)}
    onClick={() => openWith(inCart ? undefined : p.id)}>{buy}</button>;
  return (
    <div className="pd-wrap">
      <nav aria-label="Fil d’Ariane"><Link href="/boutique">←　Tous les produits</Link></nav>
      <div className="pd-grid">
        <div className="pd-media">
          <div className="pd-frame">
            <ProductImage p={p} eager className="h-[82%] max-w-[88%] object-contain drop-shadow-xl" />
            {p.imageUrl && <button className="pd-zoom" type="button" aria-label="Agrandir la photo" onClick={() => zoom.current?.showModal()}>
              <span>＋ Agrandir</span>
            </button>}
          </div>
          {!p.imageUrl && <p className="pd-caption">Photo à venir. L’emballage illustré est provisoire.</p>}
        </div>
        <div className="pd-copy">
          <div className="pd-brand">{p.brand}</div>
          <h1 className="font-display">{p.name}</h1>
          {format && <p className="pd-format">{format}</p>}
          {nutrition && <a href="#valeur-nutritive" className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">Voir la valeur nutritive ↓</a>}
          <div className="pd-price">
            <strong>{!item ? "Indisponible" : price == null ? "Prix à venir" : formatMoney(price)}</strong>
            {price != null && <span>CAD · taxes en sus</span>}
          </div>
          {cost != null && cost > 0 && <p className="pd-cost">≈ {formatMoney(cost)} par portion</p>}
          {item && price == null && <p className="pd-caption">Tu peux garder ce produit au panier. Le paiement sera possible une fois le prix publié.</p>}
          <div className="pd-desktop">{action}</div>
          <div className="pd-delivery">
            <p>{shipping}</p>
            {threshold != null && catalog.shippingCents != null && catalog.shippingCents > 0 && projected != null &&
              <strong>{projected >= threshold
                ? inCart ? "Ton panier atteint le seuil de livraison gratuite." : "Avec ce produit, la livraison est gratuite."
                : `${inCart ? "Il manque" : "Après cet ajout, il manquera"} ${formatMoney(threshold - projected)} pour la livraison gratuite.`}</strong>}
          </div>
          {description && <section className="pd-description"><h2>À propos du produit</h2><p>{description}</p></section>}
          {nutrition && <section id="valeur-nutritive" className="pd-nutrition scroll-mt-28"><h2>Valeur nutritive</h2>{nutrition.split(/\r?\n/).map((line, index) => {
            const row = /^([^:]+:)[ \t]+(.+)$/.exec(line);
            return row
              ? <p key={index} className="flex justify-between gap-3 border-t border-white/20 pt-1.5"><span>{row[1]}</span><strong className="text-right">{row[2]}</strong></p>
              : <p key={index}>{line || "\u00a0"}</p>;
          })}</section>}
          {(p.ingredients || p.directions || p.warnings || p.npn) && <SheetText s={p} className="pd-label divide-y divide-line" />}
          <Link href="/contact" className="pd-contact">Une question sur ce produit?<span aria-hidden>↗</span></Link>
          <p className="pd-note">Les suppléments ne remplacent pas une alimentation variée. Parle à ton médecin ou à ton pharmacien si tu prends des médicaments, si tu es enceinte ou si tu allaites.</p>
        </div>
      </div>
      <div className="pd-mobile">
        <div><span>{p.name}</span><strong>{price == null ? p.brand : formatMoney(price)}</strong></div>
        {action}
      </div>
      {p.imageUrl && <dialog className="pd-dialog" ref={zoom} aria-label={`Photo de ${p.name}`}>
        <button type="button" onClick={() => zoom.current?.close()}>Fermer ×</button>
        <ProductImage p={p} className="max-h-[80dvh] w-full object-contain" />
      </dialog>}
    </div>
  );
}
