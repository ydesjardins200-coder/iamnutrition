"use client";

import type { StripeCheckoutElementsSdk, StripeCheckoutExpressCheckoutElementOptions, StripeExpressCheckoutElementConfirmEvent, StripeExpressCheckoutElementReadyEvent } from "@stripe/stripe-js";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import type { PayActions } from "@/lib/payPage";

/** Everything our payment pages share (Premium and the shop's checkout): the frame, the cards, and Stripe's fields. */

const stroke = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;
export const LockIcon = ({ size = 18, className = "" }: { size?: number; className?: string }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.1" {...stroke} className={className}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
);
export const TickIcon = ({ size = 16, className = "" }: { size?: number; className?: string }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" strokeWidth="2.6" {...stroke} className={`shrink-0 text-leaf-dark ${className}`}><path d="m5 12 5 5L20 7" /></svg>
);
const BackIcon = () => <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.2" {...stroke}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>;
const BagIcon = () => <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" strokeWidth="2" {...stroke}><path d="M5 7h14l-1.2 11.2a2 2 0 0 1-2 1.8H8.2a2 2 0 0 1-2-1.8Z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></svg>;
const DownIcon = ({ className = "" }: { className?: string }) => <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" strokeWidth="2.2" {...stroke} className={className}><path d="m6 9 6 6 6-6" /></svg>;

/**
 * The page of a payment: a bare top bar (the logo, "Paiement sécurisé", help) so the only ways out are back or paid;
 * the form on the left, the summary always in sight on the right. On a phone the summary folds under the bar,
 * its total still showing.
 */
export function CheckoutFrame({ home, homeLabel, total, summary, aside, children }: {
  home: string; homeLabel: string;
  /** The amount shown on the folded summary (phone). */
  total: string;
  /** The order summary: on the right on a computer, folded on top on a phone. */
  summary: React.ReactNode;
  /** More cards under the summary, on a computer only. */
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-paper text-spruce">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Aller au contenu</a>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex w-full max-w-[1160px] items-center justify-between gap-4 px-4 py-2 sm:px-8 sm:py-3">
          <Link href={home} aria-label={homeLabel} className="flex min-h-11 items-center"><BrandLogo height={36} /></Link>
          <p className="flex items-center gap-2 text-[14.5px] font-semibold"><LockIcon className="text-leaf-dark" />Paiement sécurisé</p>
          <Link href="/contact" className="hidden min-h-11 items-center text-[14.5px] font-semibold text-leaf-dark hover:text-spruce sm:inline-flex">Besoin d&apos;aide?</Link>
        </div>
      </header>

      <details className="group border-b border-line bg-sprout-2 lg:hidden">
        <summary className="flex min-h-[54px] cursor-pointer list-none items-center gap-2 px-4 text-[15px] font-semibold [&::-webkit-details-marker]:hidden">
          <BagIcon />
          <span className="group-open:hidden">Voir le résumé</span><span className="hidden group-open:inline">Masquer le résumé</span>
          <DownIcon className="transition-transform group-open:rotate-180" />
          <span className="ml-auto font-display text-lg font-bold tabular-nums">{total}</span>
        </summary>
        <div className="px-4 pb-4">{summary}</div>
      </details>

      <main id="contenu" className="mx-auto grid w-full max-w-[1160px] gap-10 px-4 pb-32 pt-2 sm:px-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:pb-14 lg:pt-7">
        <div className="flex min-w-0 flex-col gap-5">{children}</div>
        <aside aria-label="Résumé de la commande" className="sticky top-6 hidden flex-col gap-4 lg:flex">{summary}{aside}</aside>
      </main>
    </div>
  );
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="inline-flex min-h-11 items-center gap-1.5 self-start text-[14.5px] font-semibold text-[#44604f] hover:text-spruce"><BackIcon />{children}</Link>;
}

/** One numbered step of the form. */
export function Step({ n, id, title, right, children }: { n: number; id: string; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3.5 rounded-[24px] border border-line bg-surface p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="flex items-center gap-2.5 font-display text-[1.2rem] font-bold sm:text-[1.3rem]">
          <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-spruce font-sans text-sm text-white">{n}</span>{title}
        </h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function SummaryCard({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-[24px] border border-line bg-surface p-5 shadow-[0_30px_60px_-44px_rgba(18,55,42,.55)] sm:p-6">
      <div className="flex items-center justify-between gap-3"><h2 className="font-display text-[1.3rem] font-bold">{title}</h2>{right}</div>
      {children}
    </section>
  );
}

/** The lines of a total (Sous-total, Livraison, taxes) and the amount to pay. */
export function Totals({ rows, label, total, note, bare = false }: { rows: [string, string][]; label: string; total: string; note?: React.ReactNode; bare?: boolean }) {
  return (
    <>
      <dl className={`flex flex-col gap-2 text-[15px] ${bare ? "" : "border-t border-line pt-4"}`}>
        {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-[#44604f]">{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
        <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line pt-3">
          <dt className="text-[16.5px] font-bold">{label}</dt>
          <dd className="font-display text-[1.875rem] font-bold leading-none tabular-nums" data-testid="total-a-payer">{total}</dd>
        </div>
      </dl>
      {note && <p className="text-[13px] text-[#44604f]">{note}</p>}
    </>
  );
}

/**
 * The Pay button with its error just above: stuck to the bottom of the screen on a phone (always under the thumb),
 * in its place at the end of the form on a computer.
 */
export function PayBar({ label, busy, disabled, error }: { label: string; busy: boolean; disabled: boolean; error: string | null }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-3 shadow-[0_-14px_30px_-22px_rgba(18,55,42,.5)] lg:static lg:z-auto lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
      {error && <p role="alert" className="mb-2.5 rounded-xl bg-[#fbeceb] px-4 py-2.5 text-sm text-[#8a2a20]">{error}</p>}
      <button type="submit" disabled={disabled || busy}
        className="flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-full bg-leaf-dark text-[17px] font-bold text-white shadow-[0_16px_34px_-14px_rgba(47,114,50,.9)] transition hover:bg-spruce disabled:cursor-not-allowed disabled:opacity-60 lg:min-h-[60px] lg:text-lg">
        <LockIcon />{busy ? "Paiement en cours…" : label}
      </button>
    </div>
  );
}

export function Ticks({ items, column = false }: { items: string[]; column?: boolean }) {
  return (
    <ul className={`flex text-sm font-medium text-[#33503f] ${column ? "flex-col gap-2" : "flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-x-6"}`}>
      {items.map((x) => <li key={x} className="flex items-center gap-2"><TickIcon />{x}</li>)}
    </ul>
  );
}

/** The line that separates the wallet buttons from the form. */
export function Or({ children }: { children: React.ReactNode }) {
  return <div aria-hidden className="flex items-center gap-3.5 text-[13.5px] text-[#44604f]"><span className="h-px flex-1 bg-[#c9d6c2]" />{children}<span className="h-px flex-1 bg-[#c9d6c2]" /></div>;
}

/** What shows in place of Stripe's fields while they load. */
export function FieldsLoading({ lines = 2 }: { lines?: number }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">Ouverture du paiement sécurisé…</span>
      {Array.from({ length: lines }, (_, i) => <div key={i} aria-hidden className="skeleton h-[52px]" />)}
    </div>
  );
}

// ---------- Stripe's own fields: each one is a frame served by Stripe, placed in our page ----------

/**
 * A place in our page for one of Stripe's fields. If Stripe refuses to draw it, the page stays up and says so
 * (an error thrown here would otherwise take the whole page down).
 */
function StripeField({ checkout, make, testId }: { checkout: StripeCheckoutElementsSdk; make: (c: StripeCheckoutElementsSdk) => { mount(el: HTMLElement): void; unmount(): void }; testId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const build = useRef(make); build.current = make;
  useEffect(() => {
    if (!box.current) return;
    try {
      const el = build.current(checkout);
      el.mount(box.current);
      setFailed(false);
      return () => { try { el.unmount(); } catch { /* already gone with its session */ } };
    } catch { setFailed(true); }
  }, [checkout]);
  return (
    <>
      <div ref={box} data-testid={testId} className={failed ? "" : "min-h-[52px]"} />
      {failed && <p role="alert" className="rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">Ce champ ne s&apos;affiche pas. Recharge la page pour réessayer.</p>}
    </>
  );
}

/** The card fields (and the other payment methods turned on in Stripe). */
export function CardFields({ checkout }: { checkout: StripeCheckoutElementsSdk }) {
  return <StripeField checkout={checkout} testId="paiement-stripe" make={(c) => c.getPaymentElement() ?? c.createPaymentElement({ layout: "tabs" })} />;
}

/** The delivery address, with the name: Stripe completes the address as it is typed. */
export function DeliveryFields({ checkout }: { checkout: StripeCheckoutElementsSdk }) {
  return <StripeField checkout={checkout} testId="adresse-stripe" make={(c) => c.getShippingAddressElement() ?? c.createShippingAddressElement()} />;
}

const EXPRESS = {
  buttonHeight: 52,
  layout: { maxColumns: 2, maxRows: 1, overflow: "auto" },
  // The wallets of the phone or the browser, and Link. Pay-later buttons stay with the card, lower on the page.
  paymentMethods: { applePay: "auto", googlePay: "auto", link: "auto", klarna: "never", amazonPay: "never", paypal: "never" },
} as StripeCheckoutExpressCheckoutElementOptions;

/**
 * One-touch payment (Apple Pay, Google Pay, Link), first on the page. Shown only when this phone or browser has one
 * ready: otherwise nothing, not even the title. before / under: around the buttons; after: the separator that
 * follows; card: the buttons in a card of their own (the shop's checkout).
 */
export function ExpressPay({ checkout, actions, onError, before, under, after, card = false }: {
  checkout: StripeCheckoutElementsSdk; actions: PayActions; onError: (message: string) => void;
  before?: React.ReactNode; under?: React.ReactNode; after?: React.ReactNode; card?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  const fail = useRef(onError); fail.current = onError;

  useEffect(() => {
    if (!box.current) return;
    setShown(false);
    // The wallets are a shortcut: if Stripe cannot draw them, the form below still takes the payment.
    try {
      const el = checkout.getExpressCheckoutElement() ?? checkout.createExpressCheckoutElement(EXPRESS);
      const ready = (e: StripeExpressCheckoutElementReadyEvent) => setShown(Object.values(e.availablePaymentMethods ?? {}).some(Boolean));
      const confirm = async (e: StripeExpressCheckoutElementConfirmEvent) => {
        const r = await actions.confirm({ expressCheckoutConfirmEvent: e });
        if (r.type === "error") fail.current(r.error.message);
      };
      el.on("ready", ready);
      el.on("confirm", confirm);
      el.mount(box.current);
      return () => { try { el.off("ready", ready); el.off("confirm", confirm); el.unmount(); } catch { /* already gone with its session */ } };
    } catch { /* no wallet buttons */ }
  }, [checkout, actions]);

  // Kept in the page while hidden: Stripe needs the place to find out which wallets are ready.
  return (
    <div className={shown ? "flex flex-col gap-5" : "h-0 overflow-hidden"} aria-hidden={!shown} data-testid="paiement-express">
      <div className={!shown ? "" : card ? "flex flex-col gap-3.5 rounded-[24px] border border-line bg-surface p-4 sm:p-6" : "flex flex-col gap-3.5"}>
        {shown && before}
        <div ref={box} />
        {shown && under}
      </div>
      {shown && after}
    </div>
  );
}
