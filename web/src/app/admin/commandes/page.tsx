"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorNote, ICONS, Ico, PageHead, Skeleton } from "@/components/app/ui";
import { shopAdminApi, type AdminShopOrder } from "@/lib/api";
import { formatMoney } from "@/lib/shop";

const day = (iso: string) => new Date(iso).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });
const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-CA", { hour: "numeric", minute: "2-digit" });

/**
 * Admin › Commandes: the shop's paid orders, read from Stripe, with what is needed to ship them. The ones still to
 * ship come first; "Expédiée" is a note left on the order (the member sees it in "Mes commandes").
 */
export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminShopOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const load = useCallback(() => shopAdminApi.orders().then(setOrders).catch((e) => setError(e instanceof Error ? e.message : "Impossible de charger les commandes.")), []);
  useEffect(() => { load(); }, [load]);

  async function mark(o: AdminShopOrder, shipped: boolean) {
    setBusy(o.id); setError(null);
    try {
      const saved = await shopAdminApi.shipped(o.id, shipped);
      setOrders((list) => list?.map((x) => (x.id === o.id ? saved : x)) ?? null);
    } catch { setError("Le changement n'a pas été enregistré. Réessaie dans un instant."); }
    finally { setBusy(null); }
  }

  async function copy(o: AdminShopOrder) {
    const a = o.shipping;
    if (!a) return;
    const text = [a.name, a.line1, a.line2, `${a.city} ${a.state ?? ""} ${a.postalCode}`.replace(/\s+/g, " ").trim(), a.country].filter(Boolean).join("\n");
    try { await navigator.clipboard.writeText(text); setCopied(o.id); } catch { /* the address is on screen */ }
  }

  const waiting = orders?.filter((o) => !o.shippedAt) ?? [];
  const done = orders?.filter((o) => o.shippedAt) ?? [];

  return (
    <>
      <PageHead title="Commandes" sub="Les commandes payées de la boutique, lues dans Stripe. Marque une commande « Expédiée » quand le colis est parti." />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {!orders ? (!error && <div className="space-y-3"><Skeleton className="h-36" /><Skeleton className="h-36" /></div>) : orders.length === 0 ? (
        <EmptyState icon={ICONS.cart} title="Aucune commande pour l'instant">Les commandes payées à la boutique apparaîtront ici, avec l&apos;adresse de livraison.</EmptyState>
      ) : (
        <>
          <p role="status" className={`mb-4 flex items-start gap-3 rounded-2xl px-4 py-3 text-sm ${waiting.length ? "bg-[#fdf1dc] text-[#5c3a0a]" : "bg-sprout text-spruce"}`}>
            <Ico d={waiting.length ? ICONS.clock : ICONS.check} size={18} className="mt-0.5 shrink-0" />
            <span><strong>{waiting.length === 0 ? "Tout est expédié." : waiting.length === 1 ? "1 commande à expédier." : `${waiting.length} commandes à expédier.`}</strong>{done.length > 0 && ` ${done.length} déjà expédiée${done.length > 1 ? "s" : ""}.`}</span>
          </p>
          {[["a-expedier", "À expédier", waiting] as const, ["expediees", "Expédiées", done] as const].map(([id, title, list]) => list.length > 0 && (
            <section key={id} aria-labelledby={id} className="mb-6">
              <h2 id={id} className="mb-2 font-display text-lg font-bold">{title}</h2>
              <ul className="flex flex-col gap-3">
                {list.map((o) => (
                  <li key={o.id} className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <p className="font-display text-lg font-bold">{day(o.at)} <span className="text-sm font-medium text-spruce/55">à {time(o.at)}{o.number ? ` · facture ${o.number}` : ""}</span></p>
                      <p className="font-display text-lg font-bold tabular-nums">{formatMoney(o.totalCents)}</p>
                    </div>
                    <div className="mt-3 grid gap-4 sm:grid-cols-2">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-spruce/55">À mettre dans le colis</h3>
                        <ul className="mt-1.5 space-y-0.5 font-semibold">{o.lines.map((l, i) => <li key={i}>{l.name}{l.qty > 1 ? ` × ${l.qty}` : ""}</li>)}</ul>
                        <p className="mt-2 text-sm text-spruce/65">Sous-total {formatMoney(o.subtotalCents)} · livraison {o.shippingCents === 0 ? "gratuite" : formatMoney(o.shippingCents)}{o.taxCents > 0 ? ` · taxes ${formatMoney(o.taxCents)}` : ""}</p>
                      </div>
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-[0.1em] text-spruce/55">Livrer à</h3>
                        {o.shipping ? (
                          <address className="mt-1.5 not-italic leading-snug">
                            <span className="block font-semibold">{o.shipping.name}</span>
                            <span className="block">{o.shipping.line1}{o.shipping.line2 ? `, ${o.shipping.line2}` : ""}</span>
                            <span className="block">{o.shipping.city} {o.shipping.state} {o.shipping.postalCode}</span>
                            <span className="block">{o.shipping.country}</span>
                          </address>
                        ) : <p className="mt-1.5 text-sm text-spruce/65">Adresse absente : vois la commande dans Stripe.</p>}
                        {o.email && <a href={`mailto:${o.email}`} className="mt-1 inline-flex min-h-11 items-center break-all text-sm font-semibold text-leaf-dark underline">{o.email}</a>}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-spruce/[0.07] pt-3">
                      {o.shippedAt ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-sprout px-3 py-1.5 text-sm font-bold text-[#17683a]"><Ico d={ICONS.check} size={15} />Expédiée le {day(o.shippedAt)}</span>
                          <button type="button" disabled={busy === o.id} onClick={() => mark(o, false)} className="min-h-11 text-sm font-semibold text-spruce/65 underline disabled:opacity-50">Annuler l&apos;expédition</button>
                        </>
                      ) : (
                        <button type="button" disabled={busy === o.id} onClick={() => mark(o, true)} className="btn-primary min-h-11 !px-5 disabled:opacity-60">{busy === o.id ? "Un instant…" : "Marquer expédiée"}</button>
                      )}
                      {o.shipping && <button type="button" onClick={() => copy(o)} className="min-h-11 text-sm font-semibold text-leaf-dark underline">{copied === o.id ? "Adresse copiée" : "Copier l'adresse"}</button>}
                      {o.receiptUrl && <a href={o.receiptUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-leaf-dark underline">Reçu Stripe</a>}
                      <span className="ml-auto text-xs text-spruce/50">{o.noticeSent ? "Confirmation envoyée par courriel" : "Aucun courriel envoyé"}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <p className="text-[13px] text-spruce/60">Les 50 commandes les plus récentes. Remboursements et détails de paiement : dans Stripe.</p>
        </>
      )}
    </>
  );
}
