"use client";

import { useSearchParams } from "next/navigation";

export function CancelNotice() {
  const params = useSearchParams();
  if (!params.get("annule")) return null;
  return <p className="rounded-xl bg-sprout-2 px-4 py-3 text-sm">Paiement annulé. Aucun montant n&apos;a été facturé.</p>;
}
