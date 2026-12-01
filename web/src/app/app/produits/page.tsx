"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ICONS, Ico, PageHead } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { CartButton } from "@/components/shop/CartDrawer";
import { useCart } from "@/components/shop/CartProvider";
import { linkApi, type SharedSupplement } from "@/lib/api";
import { formatMoney } from "@/lib/shop";
import { FALLBACK_JAR, photoPending, type Product } from "@/lib/supplements";

/**
 * Volet Produits: the supplements of the shop (Admin › Boutique), what my pro recommends, and the cart.
 * Next (plan du revamp, phase 2): one-click purchase with the saved address and card, suggestions by deficiency.
 */
export default function ProductsPage() {
  const { me } = useMe();
  const { catalog, openWith, qty } = useCart();
  const [shared, setShared] = useState<SharedSupplement[]>([]);
  useEffect(() => { if (me.hasProfile) linkApi.sharedSupplements().then(setShared).catch(() => {}); }, [me.hasProfile]);
  if (!me.hasProfile) return <Welcome />;

  const brands = [...new Set(catalog.products.map((p) => p.brand))];
  return (
    <>
      <PageHead title="Produits" sub="Nos suppléments, pour compléter ton alimentation et ton entraînement." action={<CartButton />} />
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
            {catalog.products.filter((p) => p.brand === brand).map((p) => <ProductCard key={p.id} p={p} inCart={qty(p.id)} onAdd={() => openWith(p.id)} />)}
          </ul>
        </section>
      ))}
      <p className="mt-2 flex items-start gap-2 text-[13px] text-spruce/60"><Ico d={ICONS.shield} size={16} className="mt-0.5 shrink-0" />Les suppléments ne remplacent pas une alimentation variée. Parle à ton médecin ou à ton pharmacien si tu prends des médicaments, si tu es enceinte ou si tu allaites.</p>
    </>
  );
}

function ProductCard({ p, inCart, onAdd }: { p: Product; inCart: number; onAdd: () => void }) {
  const pending = photoPending(p);
  return (
    <li className="flex flex-col rounded-[22px] bg-white p-3 ring-1 ring-spruce/[0.06]">
      <div className="relative grid aspect-square place-items-center overflow-hidden rounded-2xl bg-[#fdf6e8]">
        {p.imageUrl
          // eslint-disable-next-line @next/next/no-img-element -- photos uploaded in the admin (/api/images)
          ? <img src={p.imageUrl} alt={p.name} className="h-[85%] w-auto object-contain" />
          : <Image src={FALLBACK_JAR} alt={pending ? "" : p.name} className={`h-[85%] w-auto object-contain ${pending ? "opacity-40" : ""}`} sizes="200px" />}
        {pending && <span className="absolute bottom-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-spruce/70">Photo à venir</span>}
      </div>
      <p className="mt-2 font-semibold leading-tight">{p.name}</p>
      {p.format && <p className="text-[12.5px] text-spruce/60">{p.format}</p>}
      <p className="mt-1 text-sm font-bold">{p.priceCents != null ? formatMoney(p.priceCents) : <span className="font-semibold text-spruce/55">Prix à venir</span>}</p>
      <button type="button" onClick={onAdd} className="btn-primary mt-auto min-h-11 w-full !px-3 text-sm [margin-top:.6rem]">
        {inCart > 0 ? `Dans le panier (${inCart})` : "Ajouter au panier"}
      </button>
    </li>
  );
}
