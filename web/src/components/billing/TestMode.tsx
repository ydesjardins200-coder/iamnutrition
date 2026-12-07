"use client";

import { useState } from "react";

/** Stripe's test Visa: always accepted in test mode, with any future date and any 3 digits. */
export const TEST_CARD = "4242 4242 4242 4242";

/**
 * Frame for what only exists while the API runs on a Stripe test key: clearly marked, so nobody takes it
 * for a real payment. The API answers 404 on the routes behind it as soon as the key is a live one.
 */
export function TestModeBox({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section aria-label="Mode test" className={`rounded-2xl border border-dashed border-[#b98a2e] bg-[#fff8e6] p-4 text-left text-[#5c3a0a] ${className}`}>
      <p className="text-[12.5px] font-bold uppercase tracking-wide">Mode test · aucun vrai paiement</p>
      {children}
    </section>
  );
}

/** For the Stripe payment page itself, which we cannot pre-fill: the test card number, one touch to copy it. */
export function CopyTestCard() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3 text-[13px] leading-snug">
      <p>Sur la page de paiement de Stripe, entre la carte <span className="whitespace-nowrap font-bold tabular-nums">{TEST_CARD}</span>, une date future et 3 chiffres.</p>
      <button type="button" className="mt-1 min-h-11 font-bold underline"
        onClick={async () => { try { await navigator.clipboard.writeText(TEST_CARD.replaceAll(" ", "")); setCopied(true); } catch { /* the number is on screen */ } }}>
        {copied ? "Numéro copié" : "Copier le numéro"}
      </button>
    </div>
  );
}
