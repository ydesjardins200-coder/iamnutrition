"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, EmptyState, ErrorNote, ICONS, Ico, PageHead, Spinner } from "@/components/app/ui";
import { Welcome } from "@/components/app/Welcome";
import { useMe } from "@/components/MeProvider";
import { api, ApiError, type ShopOrder } from "@/lib/api";
import { formatMoney } from "@/lib/shop";

/** "Mes commandes": the member's paid shop orders, read from Stripe (nothing is copied in our database). */
export default function OrdersPage() {
  const { me } = useMe();
  const [orders, setOrders] = useState<ShopOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!me.hasProfile) return;
    api.shopOrders().then(setOrders).catch((e) => setError(e instanceof ApiError ? e.message : "Impossible de charger tes commandes."));
  }, [me.hasProfile]);
  if (!me.hasProfile) return <Welcome />;

  return (
    <>
      <Link href="/app/produits" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Produits</Link>
      <PageHead title="Mes commandes" sub="Tes achats à la boutique, du plus récent au plus ancien." />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {!orders ? (!error && <Spinner />) : orders.length === 0 ? (
        <EmptyState icon={ICONS.cart} title="Aucune commande pour l'instant" actions={<Link href="/app/produits" className="btn-primary min-h-11 !px-5">Voir les produits</Link>}>
          Tes commandes payées apparaîtront ici, avec leur reçu.
        </EmptyState>
      ) : (
        <ul className="flex max-w-2xl flex-col gap-3">
          {orders.map((o) => (
            <li key={o.id}>
              <Card as="div">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-display text-lg font-bold">{new Date(o.at).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" })}</p>
                  <p className="font-display text-lg font-bold tabular-nums">{formatMoney(o.totalCents)}</p>
                </div>
                {o.number && <p className="text-[13px] text-spruce/55">Facture {o.number}</p>}
                <ul className="mt-2 space-y-0.5 text-sm text-spruce/80">
                  {o.lines.map((l, i) => <li key={i}>{l.name}{l.qty > 1 ? ` × ${l.qty}` : ""}</li>)}
                </ul>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sprout px-2.5 py-1 text-[12.5px] font-bold text-[#17683a]"><Ico d={ICONS.check} size={14} />Payée</span>
                  {o.shippedAt
                    ? <span className="inline-flex items-center rounded-full bg-sprout px-2.5 py-1 text-[12.5px] font-bold text-[#17683a]">Expédiée le {new Date(o.shippedAt).toLocaleDateString("fr-CA", { day: "numeric", month: "long" })}</span>
                    : <span className="inline-flex items-center rounded-full bg-[#fcefd6] px-2.5 py-1 text-[12.5px] font-bold text-[#7a4c0c]">En préparation</span>}
                  {o.receiptUrl && <a href={o.receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-bold text-leaf underline">Voir le reçu</a>}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-5 max-w-2xl text-[13px] text-spruce/60">Une question sur une commande ou une livraison? Écris-nous avec la date de la commande.</p>
    </>
  );
}
