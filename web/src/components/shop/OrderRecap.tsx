"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type ShopReceipt } from "@/lib/api";
import { looksLikeMember } from "@/lib/carry";
import { item, trackPurchase } from "@/lib/measure";
import { formatMoney } from "@/lib/shop";

/**
 * On the thank-you page: the order just paid (found by the session Stripe put in the return address), then what to
 * do next. A visitor is invited to try the app; a member goes to their orders. Without a readable order (a page
 * opened later, a link without its session), only the next steps show.
 */
export function OrderRecap() {
  const session = useSearchParams().get("session_id");
  const [order, setOrder] = useState<ShopReceipt | null>(null);
  const [member, setMember] = useState(false);
  useEffect(() => { setMember(looksLikeMember()); }, []);
  useEffect(() => {
    if (!session) return;
    let on = true;
    api.shopReceipt(session).then((r) => {
      if (!on) return;
      setOrder(r);
      // Counted once (only if the visitor accepted measurement): the products and the amounts, never the buyer.
      trackPurchase(session, r.totalCents, r.lines.map((l) => item(l.name, l.name, 0, l.qty)), { taxCents: r.taxCents, shippingCents: r.shippingCents });
    }).catch(() => { /* the page stands without the recap */ });
    return () => { on = false; };
  }, [session]);

  const row = "flex justify-between gap-4";
  return (
    <>
      {order && (
        <section aria-label="Ta commande" className="fade-up mt-7 w-full rounded-[20px] border border-line bg-paper p-5 text-left">
          <ul className="flex flex-col gap-1.5 font-semibold">
            {order.lines.map((l, i) => <li key={i}>{l.name}{l.qty > 1 ? ` × ${l.qty}` : ""}</li>)}
          </ul>
          <dl className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-[15px]">
            <div className={row}><dt className="text-[#44604f]">Sous-total</dt><dd className="tabular-nums">{formatMoney(order.subtotalCents)}</dd></div>
            <div className={row}><dt className="text-[#44604f]">Livraison</dt><dd className="tabular-nums">{order.shippingCents === 0 ? "Gratuite" : formatMoney(order.shippingCents)}</dd></div>
            {order.taxCents > 0 && <div className={row}><dt className="text-[#44604f]">Taxes</dt><dd className="tabular-nums">{formatMoney(order.taxCents)}</dd></div>}
            <div className={`${row} mt-1 items-baseline border-t border-line pt-3`}><dt className="font-bold">Total payé</dt><dd className="font-display text-2xl font-bold tabular-nums">{formatMoney(order.totalCents)}</dd></div>
          </dl>
          {(order.confirmationByEmail || order.receiptUrl) && (
            <p className="mt-3 text-sm text-[#44604f]">
              {order.confirmationByEmail && order.email && <>Une confirmation est en route vers <strong className="break-all font-semibold text-spruce">{order.email}</strong>. </>}
              {order.receiptUrl && <a href={order.receiptUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-leaf-dark underline">Voir mon reçu</a>}
            </p>
          )}
        </section>
      )}

      {member ? (
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Link href="/app/produits/commandes" className="inline-flex min-h-[52px] items-center justify-center rounded-full bg-leaf-dark px-7 text-base font-semibold text-white transition hover:bg-spruce">Voir mes commandes</Link>
          <Link href="/boutique" className="inline-flex min-h-[52px] items-center justify-center rounded-full border border-[#c9d6c2] bg-white px-7 text-base font-semibold text-spruce transition hover:border-leaf hover:text-leaf-dark">Retour à la boutique</Link>
        </div>
      ) : (
        <>
          <div className="mt-8 w-full rounded-[20px] bg-sprout-2 p-5 text-left">
            <p className="font-display text-lg font-bold">Pendant que ton colis se prépare</p>
            <p className="mt-1 text-[15px] text-[#33503f]">Calcule tes besoins, note tes repas et suis ta séance du jour dans l&apos;app. C&apos;est gratuit, sans carte.</p>
            <Link href="/inscription" className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-leaf-dark px-7 text-base font-semibold text-white transition hover:bg-spruce sm:w-auto">Créer mon compte gratuit</Link>
          </div>
          <Link href="/boutique" className="mt-3 inline-flex min-h-11 items-center text-[15px] font-semibold text-leaf-dark underline">Retour à la boutique</Link>
        </>
      )}
    </>
  );
}
