"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ICONS, Ico, Sheet, Spinner } from "@/components/app/ui";
import { api, ApiError, type QuickPreview, type QuickStatus, type ShopItem } from "@/lib/api";
import { formatMoney, type CartLine } from "@/lib/shop";
import { shopCheckoutUrl } from "@/lib/shopCheckout";
import { CopyTestCard, TestModeBox } from "@/components/billing/TestMode";
import { useCart } from "./CartProvider";
import { item, trackPurchase } from "@/lib/measure";

interface QuickCtx {
  /** Opens the confirmation for these lines. fromCart: the cart is emptied once paid. */
  buy: (lines: CartLine[], fromCart?: boolean) => void;
}
const Ctx = createContext<QuickCtx | null>(null);
export const useQuickBuy = () => useContext(Ctx);

const CARD: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover" };
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);

/**
 * One-click purchase in the app: a confirmation popup with the address and the card Stripe kept from a previous
 * order, the exact total with taxes, then one button. A first order (nothing saved yet) goes through the checkout.
 */
export function QuickBuyProvider({ children }: { children: React.ReactNode }) {
  const { catalog, clear, setOpen } = useCart();
  const [lines, setLines] = useState<CartLine[] | null>(null);
  const [fromCart, setFromCart] = useState(false);
  const [status, setStatus] = useState<QuickStatus | null>(null);
  const [preview, setPreview] = useState<QuickPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ number: string | null; totalCents: number; receiptUrl: string | null } | null>(null);
  const key = useRef(newKey());

  const buy = useCallback((ls: CartLine[], cart = false) => {
    setOpen(false);
    setLines(ls.filter((l) => l.qty > 0)); setFromCart(cart);
    setStatus(null); setPreview(null); setError(null); setDone(null); setBusy(false);
    key.current = newKey();
    api.shopQuick().then(setStatus).catch(() => setStatus({ ready: false, card: null, shipping: null }));
  }, [setOpen]);

  const items = useMemo<ShopItem[]>(() => (lines ?? []).flatMap((l) => {
    const p = catalog.products.find((x) => x.id === l.id);
    return p && p.priceCents !== null ? [{ id: l.id, qty: l.qty, unitPriceCents: p.priceCents }] : [];
  }), [lines, catalog]);

  // The exact total, again each time the quantities change.
  useEffect(() => {
    if (!status?.ready || items.length === 0 || done) return;
    let on = true;
    setPreview(null);
    api.shopQuickPreview(items)
      .then((p) => { if (on) setPreview(p); })
      .catch((e) => { if (on) setError(e instanceof ApiError && e.status === 409 ? "Les prix ont changé. Rafraîchis la page pour voir les prix à jour." : e instanceof ApiError ? e.message : "Impossible de calculer le total."); });
    return () => { on = false; };
  }, [status, items, done]);

  const close = () => { if (!busy) setLines(null); };

  async function checkout() {
    setBusy(true); setError(null);
    try { window.location.href = await shopCheckoutUrl(items, "app"); }
    catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? "Les prix ont changé. Rafraîchis la page pour voir les prix à jour." : "Le paiement en ligne n'est pas encore disponible. Réessaie bientôt.");
      setBusy(false);
    }
  }

  async function confirm() {
    if (!preview) return;
    setBusy(true); setError(null);
    try {
      const paid = await api.shopQuickBuy(items, preview.totalCents, key.current);
      setDone(paid);
      trackPurchase(paid.number ?? key.current, paid.totalCents, items.map((i) => item(i.id, i.id, i.unitPriceCents, i.qty)), { taxCents: preview.taxCents, shippingCents: preview.shippingCents });
      if (fromCart) clear();
    } catch (e) {
      key.current = newKey();
      if (e instanceof ApiError && e.status === 409) {
        setError("Le total a changé. Vérifie le nouveau montant avant de confirmer.");
        setPreview(null);
        api.shopQuickPreview(items).then(setPreview).catch(() => {});
      } else setError(e instanceof ApiError ? e.message : "La commande n'a pas pu être passée. Réessaie.");
    } finally { setBusy(false); }
  }

  /** Test mode: Stripe's test card and a test address saved on the member, so the order is one confirmation away. */
  async function fillTest() {
    setBusy(true); setError(null);
    try {
      await api.testCard();
      setStatus(await api.shopQuick());
    } catch { setError("La carte de test n'a pas pu être enregistrée. Réessaie dans un instant."); }
    finally { setBusy(false); }
  }

  const setQty = (id: string, qty: number) => {
    setError(null);
    setLines((ls) => ls && ls.map((l) => (l.id === id ? { ...l, qty: Math.max(1, Math.min(catalog.maxQty, qty)) } : l)));
  };
  const value = useMemo(() => ({ buy }), [buy]);
  const a = status?.shipping;

  return (
    <Ctx.Provider value={value}>
      {children}
      <Sheet open={lines !== null} onClose={close} title={done ? "Commande confirmée" : "Confirmer ma commande"}>
        {lines !== null && (done ? (
          <div className="text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-sprout text-leaf"><Ico d={ICONS.check} size={28} /></span>
            <p className="mt-4 font-display text-xl font-bold">Merci pour ta commande!</p>
            <p className="mt-1 text-sm text-spruce/70">
              {formatMoney(done.totalCents)} payés{done.number ? ` · Facture ${done.number}` : ""}. Ta commande est en préparation : tu la retrouves dans Mes commandes.
            </p>
            {done.receiptUrl && <a href={done.receiptUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost mt-4 min-h-11 w-full">Voir ma facture</a>}
            <button type="button" data-autofocus onClick={() => setLines(null)} className="btn-primary mt-2 min-h-12 w-full">Fermer</button>
          </div>
        ) : !status ? <Spinner /> : (
          <div>
            <ul className="divide-y divide-spruce/10">
              {lines.map((l) => {
                const p = catalog.products.find((x) => x.id === l.id);
                if (!p) return null;
                return (
                  <li key={l.id} className="flex items-center gap-3 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-tight">{p.name}</span>
                      <span className="block text-[13px] text-spruce/60">{p.priceCents !== null ? formatMoney(p.priceCents) : "Prix à venir"}{p.format ? ` · ${p.format}` : ""}</span>
                    </span>
                    <span className="flex items-center rounded-full bg-white ring-1 ring-spruce/15" role="group" aria-label={`Quantité de ${p.name}`}>
                      <button type="button" className="grid h-11 w-10 place-items-center text-lg font-semibold disabled:opacity-30" disabled={l.qty <= 1 || busy} onClick={() => setQty(l.id, l.qty - 1)} aria-label={`Diminuer ${p.name}`}>−</button>
                      <span className="w-6 text-center font-semibold tabular-nums" aria-live="polite">{l.qty}</span>
                      <button type="button" className="grid h-11 w-10 place-items-center text-lg font-semibold disabled:opacity-30" disabled={l.qty >= catalog.maxQty || busy} onClick={() => setQty(l.id, l.qty + 1)} aria-label={`Augmenter ${p.name}`}>+</button>
                    </span>
                  </li>
                );
              })}
            </ul>

            {items.length < lines.length || items.length === 0 ? (
              <p className="mt-3 rounded-2xl bg-[#fcefd6] p-4 text-sm text-[#5c3a0a]">Le prix de ce produit sera affiché très bientôt. Il n&apos;est pas encore en vente.</p>
            ) : status.ready && a && status.card ? (
              <>
                <dl className="mt-3 space-y-3 rounded-2xl bg-spruce/[0.04] p-4 text-sm">
                  <div>
                    <dt className="text-[12.5px] font-semibold uppercase tracking-wide text-spruce/55">Livré à</dt>
                    <dd className="mt-0.5">{a.name && <span className="block font-semibold">{a.name}</span>}{a.line1}{a.line2 ? `, ${a.line2}` : ""}<br />{a.city}{a.state ? ` (${a.state})` : ""} {a.postalCode}</dd>
                  </div>
                  <div>
                    <dt className="text-[12.5px] font-semibold uppercase tracking-wide text-spruce/55">Payé avec</dt>
                    <dd className="mt-0.5 font-semibold">{CARD[status.card.brand] ?? "Carte"} se terminant par {status.card.last4}</dd>
                  </div>
                </dl>
                <dl className="mt-3 space-y-1.5 text-sm" aria-live="polite">
                  <Row label="Sous-total" value={preview ? formatMoney(preview.subtotalCents) : "…"} />
                  <Row label="Livraison" value={preview ? (preview.shippingCents === 0 ? "Gratuite" : formatMoney(preview.shippingCents)) : "…"} />
                  <Row label="Taxes" value={preview ? formatMoney(preview.taxCents) : "…"} />
                  <div className="flex items-baseline justify-between border-t border-spruce/10 pt-2">
                    <dt className="font-display text-lg font-bold">Total</dt>
                    <dd className="font-display text-2xl font-extrabold tabular-nums">{preview ? formatMoney(preview.totalCents) : "…"}</dd>
                  </div>
                </dl>
                {error && <p className="error mt-3" role="alert">{error}</p>}
                <button type="button" onClick={confirm} disabled={!preview || busy} className="btn-primary mt-4 min-h-[54px] w-full text-base disabled:opacity-50">
                  {busy ? "Paiement en cours…" : preview ? `Confirmer et payer ${formatMoney(preview.totalCents)}` : "Calcul du total…"}
                </button>
                <button type="button" onClick={checkout} disabled={busy} className="btn-ghost mt-2 min-h-11 w-full text-sm">Changer l&apos;adresse ou la carte</button>
                <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-xs text-spruce/55"><Ico d={ICONS.lock} size={14} />Paiement sécurisé par Stripe. Ta carte n&apos;est jamais gardée chez nous.</p>
              </>
            ) : (
              <>
                <p className="mt-3 rounded-2xl bg-[#e3f0fa] p-4 text-sm text-[#143a5c]">
                  <strong>Première commande?</strong> Entre ton adresse et ta carte à la caisse sécurisée. La prochaine fois, tu commanderas en un clic.
                </p>
                {error && <p className="error mt-3" role="alert">{error}</p>}
                <button type="button" onClick={checkout} disabled={busy} className="btn-primary mt-4 min-h-[54px] w-full text-base disabled:opacity-50">{busy ? "Ouverture du paiement…" : "Passer à la caisse"}</button>
                {status.testMode && (
                  <TestModeBox className="mt-4">
                    <p className="mt-1 text-sm">Enregistre la carte de test Visa 4242 et une adresse de test, puis confirme la commande en un clic.</p>
                    <button type="button" onClick={fillTest} disabled={busy} className="app-press mt-3 min-h-11 w-full rounded-full bg-[#5c3a0a] px-4 text-sm font-bold text-white disabled:opacity-50">
                      Remplir avec la carte et l&apos;adresse de test
                    </button>
                    <CopyTestCard />
                  </TestModeBox>
                )}
              </>
            )}
          </div>
        ))}
      </Sheet>
    </Ctx.Provider>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><dt className="text-spruce/70">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>;
}
