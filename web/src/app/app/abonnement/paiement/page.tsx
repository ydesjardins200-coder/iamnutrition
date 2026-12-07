"use client";

import { Suspense } from "react";
import { Spinner } from "@/components/app/ui";
import { PremiumCheckout } from "@/components/checkout/PremiumCheckout";

/** Paying for Premium without leaving the app, on our own payment page (?forfait= picks the duration first shown). */
export default function PaymentPage() {
  return <Suspense fallback={<Spinner />}><PremiumCheckout /></Suspense>;
}
