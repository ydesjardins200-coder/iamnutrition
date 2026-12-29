"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ApiError } from "@/lib/api";
import { shopCheckoutUrl } from "@/lib/shopCheckout";
import { formatMoney } from "@/lib/shop";
import { FALLBACK_JAR, hasConcept } from "@/lib/supplements";
import { usePrefersReducedMotion } from "../hero/shared";
import { useCart, useCartOptional } from "./CartProvider";
import { ConceptImage } from "./ConceptImage";
import { useQuickBuy } from "./QuickBuy";

/**
 * Purchase drawer: the products on sale (Admin › Boutique) with quantity, totals, and checkout (Stripe, with or without an account).
 * As long as a price is not confirmed, checkout is blocked and the price shows "Prix à venir".
 */
export function CartDrawer() {
  const { open, setOpen, lines, qty, setQty, totals, catalog } = useCart();
  const reduced = usePrefersReducedMotion();
  /** In the app only: the confirmation popup with the saved address and card. */
  const quick = useQuickBuy();
  const closeBtn = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); prevFocus?.focus?.(); };
  }, [open, setOpen]);

  useEffect(() => setError(null), [lines]);

  async function checkout() {
    setBusy(true); setError(null);
    try {
      const items = lines.filter((l) => catalog.products.some((p) => p.id === l.id))
        .map((l) => ({ id: l.id, qty: l.qty, unitPriceCents: catalog.products.find((p) => p.id === l.id)?.priceCents ?? 0 }));
      window.location.href = await shopCheckoutUrl(items);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409
        ? "Les prix ont changé. Rafraîchis la page pour voir les prix à jour."
        : "Le paiement en ligne n'est pas encore disponible. Réessaie bientôt.");
      setBusy(false);
    }
  }

  if (!mounted) return null;
  const d = reduced ? 0 : 0.35;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div key="cart" className="fixed inset-0 z-[90]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: d * 0.7 }}>
          <div aria-hidden className="absolute inset-0 bg-[rgba(6,22,16,.55)] backdrop-blur-sm" onClick={() => setOpen(false)} />
          <motion.aside role="dialog" aria-modal="true" aria-labelledby="cart-title"
            className="absolute inset-y-0 right-0 flex w-full max-w-[460px] flex-col bg-paper text-spruce shadow-[-30px_0_80px_-30px_rgba(0,0,0,.6)]"
            initial={{ x: reduced ? 0 : "100%" }} animate={{ x: 0 }} exit={{ x: reduced ? 0 : "100%" }} transition={{ duration: d, ease: [0.2, 0.8, 0.2, 1] }}>

            <header className="flex items-center justify-between border-b border-line/70 px-5 py-4 sm:px-6">
              <div>
                <h2 id="cart-title" className="font-display text-2xl font-bold">Nos suppléments</h2>
                <p className="text-sm text-spruce/60">{totals.count > 0 ? `${totals.count} article${totals.count > 1 ? "s" : ""} dans ton panier` : "Choisis tes produits"}</p>
              </div>
              <button ref={closeBtn} type="button" onClick={() => setOpen(false)} aria-label="Fermer le panier"
                className="grid h-11 w-11 place-items-center rounded-full bg-spruce/[0.06] transition hover:bg-spruce/10 focus-visible:outline-2 focus-visible:outline-leaf">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </header>

            {/* Catalog (stable order: no jumping on add) */}
            <ul className="flex-1 divide-y divide-line/60 overflow-y-auto px-5 sm:px-6">
              {catalog.products.map((p) => {
                const q = qty(p.id);
                return (
                  <li key={p.id} className="flex items-center gap-3.5 py-3.5">
                    <div className={`relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl ${q > 0 ? "bg-sprout/70" : "bg-white"} ring-1 ring-line/70 transition-colors`}>
                      {p.imageUrl
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={p.imageUrl} alt="" loading="lazy" className="h-12 w-auto object-contain" />
                        : hasConcept(p) ? <ConceptImage p={p} className="rounded-2xl" />
                        : <Image src={FALLBACK_JAR} alt="" sizes="64px" className="h-12 w-auto object-contain" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold leading-tight">{p.name}</div>
                      <div className="text-xs text-spruce/55">{p.brand}{p.format ? ` · ${p.format}` : ""}</div>
                      <div className="mt-0.5 text-sm font-semibold">
                        {p.priceCents !== null ? formatMoney(p.priceCents) : <span className="font-medium text-[#7a4c0c]">Prix à venir</span>}
                      </div>
                    </div>
                    <Stepper value={q} name={p.name} max={catalog.maxQty} onChange={(v) => setQty(p.id, v)} />
                  </li>
                );
              })}
            </ul>

            {/* Totals + checkout */}
            <footer className="border-t border-line/70 bg-white/70 px-5 pb-5 pt-4 backdrop-blur sm:px-6">
              <dl className="space-y-1.5 text-sm">
                <Row label="Sous-total" value={totals.count === 0 ? formatMoney(0) : totals.pricesReady ? formatMoney(totals.subtotalCents) : "À venir"} />
                <Row label="Livraison" value={totals.count === 0 ? "—" : totals.shippingCents === null ? "À confirmer" : totals.shippingCents === 0 ? "Gratuite" : formatMoney(totals.shippingCents)} />
                <Row label="Taxes" value="Calculées à la caisse" muted />
              </dl>
              <div className="mt-3 flex items-baseline justify-between border-t border-line/70 pt-3">
                <span className="font-display text-lg font-bold">Total estimé</span>
                <span className="font-display text-2xl font-extrabold tabular-nums">
                  {totals.count === 0 ? formatMoney(0) : totals.pricesReady && totals.shippingCents !== null ? formatMoney(totals.subtotalCents + totals.shippingCents) : "—"}
                </span>
              </div>
              {error && <p className="error mt-3" role="alert">{error}</p>}
              <button type="button" onClick={quick ? () => quick.buy(lines, true) : checkout} disabled={!totals.pricesReady || totals.shippingCents === null || busy}
                className="btn-primary mt-4 min-h-12 w-full text-base disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? "Ouverture du paiement…" : quick ? "Commander" : "Passer à la caisse"}
              </button>
              <p className="mt-2.5 text-center text-xs text-spruce/55">
                {totals.count > 0 && !totals.pricesReady
                  ? "Les prix seront affichés très bientôt. Ton panier est gardé."
                  : quick ? "Paiement sécurisé par Stripe. Tu confirmes à la prochaine étape." : "Paiement sécurisé par Stripe. Aucun compte requis."}
              </p>
            </footer>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function Row({ label, value, muted = false }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex justify-between">
      <dt className="text-spruce/70">{label}</dt>
      <dd className={`font-semibold tabular-nums ${muted ? "font-medium text-spruce/55" : ""}`}>{value}</dd>
    </div>
  );
}

function Stepper({ value, name, max, onChange }: { value: number; name: string; max: number; onChange: (v: number) => void }) {
  if (value === 0) {
    return (
      <button type="button" onClick={() => onChange(1)} aria-label={`Ajouter ${name} au panier`}
        className="min-h-11 rounded-full border border-leaf/40 px-4 text-sm font-semibold text-leaf transition hover:bg-leaf hover:text-white focus-visible:outline-2 focus-visible:outline-leaf">
        Ajouter
      </button>
    );
  }
  const b = "grid h-11 w-10 place-items-center text-lg font-semibold transition hover:text-leaf disabled:opacity-30";
  return (
    <div className="flex items-center rounded-full bg-white ring-1 ring-line" role="group" aria-label={`Quantité de ${name}`}>
      <button type="button" className={b} onClick={() => onChange(value - 1)} aria-label={value === 1 ? `Retirer ${name}` : `Diminuer ${name}`}>{value === 1 ? <TrashIcon /> : "−"}</button>
      <span className="w-6 text-center font-semibold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className={b} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`Augmenter ${name}`}>+</button>
    </div>
  );
}

const TrashIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
);

/** Cart button (header): opens the drawer, badge with the number of items. */
export function CartButton({ light = false }: { light?: boolean }) {
  const cart = useCartOptional();
  if (!cart) return null;
  const { totals, setOpen } = cart;
  return (
    <button type="button" onClick={() => setOpen(true)} aria-label={`Panier${totals.count ? `, ${totals.count} article${totals.count > 1 ? "s" : ""}` : ""}`}
      className={`relative grid h-11 w-11 place-items-center rounded-full transition ${light ? "bg-white/15 text-white ring-1 ring-white/40 backdrop-blur hover:bg-white/25" : "border border-line bg-surface text-spruce hover:border-leaf"}`}>
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8Z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></svg>
      {totals.count > 0 && (
        <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-citrus px-1 text-[11px] font-bold text-spruce">{totals.count}</span>
      )}
    </button>
  );
}
