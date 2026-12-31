"use client";

import { productText } from "@/lib/productDetail";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Sheet, Skeleton, Toast } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { CartButton } from "@/components/shop/CartDrawer";
import { useCart } from "@/components/shop/CartProvider";
import { useQuickBuy } from "@/components/shop/QuickBuy";
import { SheetText } from "@/components/shop/SheetText";
import { api, linkApi, type SharedSupplement } from "@/lib/api";
import { item, trackPurchase } from "@/lib/measure";
import type { ProductSheet } from "@/lib/server";
import { formatMoney } from "@/lib/shop";
import { ConceptImage } from "@/components/shop/ConceptImage";
import { FALLBACK_JAR, hasConcept, photoPending, type Product } from "@/lib/supplements";

/**
 * Volet Produits: the supplements of the shop (Admin › Boutique), what my pro recommends, the cart, and
 * "Acheter" (one click: a confirmation with the saved address and card). Next: suggestions by deficiency.
 */
export default function ProductsPage() {
  const { me } = useMe();
  const { catalog, openWith, qty, clear } = useCart();
  const quick = useQuickBuy();
  const [thanks, setThanks] = useState(false);
  // Back from the checkout: the order is paid, the cart is done.
  useEffect(() => {
    const back = new URLSearchParams(window.location.search);
    if (back.get("merci") !== "1") return;
    clear(); setThanks(true);
    // Counted once, with the order's amounts (only if the member accepted measurement).
    const session = back.get("session_id");
    if (session) api.shopReceipt(session).then((r) => trackPurchase(session, r.totalCents, r.lines.map((l) => item(l.name, l.name, 0, l.qty)), { taxCents: r.taxCents, shippingCents: r.shippingCents })).catch(() => {});
    window.history.replaceState(null, "", "/app/produits");
    const t = setTimeout(() => setThanks(false), 6000);
    return () => clearTimeout(t);
  }, [clear]);
  const [shared, setShared] = useState<SharedSupplement[]>([]);
  useEffect(() => { if (me.hasProfile) linkApi.sharedSupplements().then(setShared).catch(() => {}); }, [me.hasProfile]);
  const [reading, setReading] = useState<Product | null>(null);
  const closeSheet = useCallback(() => setReading(null), []);
  if (!me.hasProfile) return <Welcome />;

  const brands = [...new Set(catalog.products.map((p) => p.brand))];
  return (
    <>
      <PageHead title="Produits" sub="Nos suppléments, pour compléter ton alimentation et ton entraînement." action={<span className="flex items-center gap-2"><Link href="/app/produits/commandes" className="btn-ghost min-h-11 !px-4 text-sm">Mes commandes</Link><CartButton /></span>} />
      {shared.length > 0 && (
        <section aria-labelledby="pro-reco" className="app-rise mb-6 rounded-[24px] bg-[#12372a] p-5 text-white">
          <h2 id="pro-reco" className="font-display text-lg font-bold">Recommandé par ton professionnel</h2>
          <ul className="mt-3 flex flex-col gap-2">
            {shared.map((s) => (
              <li key={s.productId + s.createdAt} className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 p-3">
                <span className="min-w-0"><span className="block font-semibold">{s.productName}</span><span className="block text-[13px] text-white/70">{s.proName}{s.note ? ` · ${s.note}` : ""}</span></span>
                <button type="button" onClick={() => openWith(s.productId)} className="btn-light min-h-11 shrink-0 !px-4 text-sm">Ajouter</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {brands.map((brand) => (
        <section key={brand} aria-label={brand} className="mb-6">
          <h2 className="mb-3 font-display text-xl font-bold">{brand}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {catalog.products.filter((p) => p.brand === brand).map((p) => <ProductCard key={p.id} p={p} inCart={qty(p.id)} onRead={p.hasSheet ? () => setReading(p) : undefined} onAdd={() => openWith(p.id)} onBuy={quick && p.priceCents != null ? () => quick.buy([{ id: p.id, qty: 1 }]) : undefined} />)}
          </ul>
        </section>
      ))}
      <p className="mt-2 flex items-start gap-2 text-[13px] text-spruce/60"><Ico d={ICONS.shield} size={16} className="mt-0.5 shrink-0" />Les suppléments ne remplacent pas une alimentation variée. Parle à ton médecin ou à ton pharmacien si tu prends des médicaments, si tu es enceinte ou si tu allaites.</p>
      <Sheet open={reading !== null} onClose={closeSheet} title={reading?.name ?? ""}>{reading && <SheetContent key={reading.id} id={reading.id} />}</Sheet>
      {thanks && <Toast>Merci pour ta commande! Elle est dans Mes commandes.</Toast>}
    </>
  );
}

/** The product's page, read without leaving the app. */
function SheetContent({ id }: { id: string }) {
  const [s, setS] = useState<ProductSheet | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { api.productSheet(id).then(setS).catch(() => setFailed(true)); }, [id]);
  if (failed) return <ErrorNote>La fiche n&apos;a pas pu être chargée. Réessaie dans un instant.</ErrorNote>;
  if (!s) return <Skeleton className="h-48" />;
  const { description, nutrition } = productText(s.description);
  return (
    <>
      {description && <p className="whitespace-pre-line break-words leading-relaxed">{description}</p>}
      {nutrition && (
        <details className="mt-4 rounded-2xl bg-sprout-2 px-4">
          <summary className="cursor-pointer py-3 font-bold">Valeur nutritive</summary>
          <div className="divide-y divide-line pb-3 tabular-nums">
            {nutrition.split(/\r?\n/).map((line, index) => {
              const row = /^([^:]+:)[ \t]+(.+)$/.exec(line);
              return row
                ? <div key={index} className="flex justify-between gap-3 py-2 [overflow-wrap:anywhere]"><span>{row[1]}</span><strong>{row[2]}</strong></div>
                : <div key={index} className="py-2 [overflow-wrap:anywhere]">{line}</div>;
            })}
          </div>
        </details>
      )}
      <SheetText s={s} className="mt-5 border-t border-line pt-5" />
    </>
  );
}

function ProductCard({ p, inCart, onAdd, onBuy, onRead }: { p: Product; inCart: number; onAdd: () => void; onBuy?: () => void; onRead?: () => void }) {
  const pending = photoPending(p) || hasConcept(p);
  return (
    <li className="flex flex-col rounded-[22px] bg-white p-3 ring-1 ring-spruce/[0.06]">
      <div className="relative grid aspect-square place-items-center overflow-hidden rounded-2xl bg-[#fdf6e8]">
        {p.imageUrl
          // eslint-disable-next-line @next/next/no-img-element -- photos uploaded in the admin (/api/images)
          ? <img src={p.imageUrl} alt={p.name} className="absolute inset-0 m-auto h-[85%] w-auto max-w-[90%] object-contain" />
          : hasConcept(p) ? <ConceptImage p={p} label={`Illustration temporaire de ${p.name}, ${p.brand}`} />
          : <Image src={FALLBACK_JAR} alt={pending ? "" : p.name} className={`absolute inset-0 m-auto h-[85%] w-auto max-w-[90%] object-contain ${pending ? "opacity-40" : ""}`} sizes="200px" />}
        {pending && <span className="absolute bottom-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-spruce/70">Photo à venir</span>}
      </div>
      <p className="mt-2 font-semibold leading-tight">{p.name}</p>
      {p.format && <p className="text-[12.5px] text-spruce/60">{p.format}</p>}
      <p className="mt-1 text-sm font-bold">{p.priceCents != null ? formatMoney(p.priceCents) : <span className="font-semibold text-spruce/55">Prix à venir</span>}</p>
      {onRead && <button type="button" onClick={onRead} aria-label={`Voir la fiche de ${p.name}`} className="min-h-11 self-start text-sm font-semibold text-leaf-dark underline-offset-4 hover:underline">Voir la fiche</button>}
      <div className="mt-auto flex flex-col gap-1.5 pt-2.5">
        {onBuy && <button type="button" onClick={onBuy} aria-label={`Acheter ${p.name}`} className="btn-primary min-h-11 w-full !px-3 text-sm">Acheter</button>}
        <button type="button" onClick={onAdd} aria-label={inCart > 0 ? `${p.name}, dans le panier (${inCart})` : `Ajouter ${p.name} au panier`} className={`${onBuy ? "btn-ghost" : "btn-primary"} min-h-11 w-full !px-3 text-sm`}>
          {inCart > 0 ? `Dans le panier (${inCart})` : "Ajouter au panier"}
        </button>
      </div>
    </li>
  );
}
