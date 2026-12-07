"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, Spinner } from "@/components/app/ui";
import { EmbeddedCheckout } from "@/components/billing/EmbeddedCheckout";
import { CopyTestCard, TestModeBox } from "@/components/billing/TestMode";
import { api, ApiError } from "@/lib/api";
import { pendingCheckout, type PendingCheckout } from "@/lib/shopCheckout";
import { stripeSetup } from "@/lib/stripeKey";

/**
 * The shop's checkout inside our own pages (the app or the public site): Stripe's payment page, with the delivery
 * address and the card, embedded here. back: where the cart lives.
 */
export function ShopCheckoutPage({ back, backLabel }: { back: string; backLabel: string }) {
  const [order, setOrder] = useState<PendingCheckout | null | undefined>(undefined);
  const [setup, setSetup] = useState<{ key: string | null; testMode: boolean } | null>(null);
  useEffect(() => { setOrder(pendingCheckout()); stripeSetup().then(setSetup); }, []);

  if (order === undefined || !setup) return <Spinner />;
  if (!order) return <ErrorNote>Ton panier est vide. <Link href={back} className="underline">{backLabel}</Link></ErrorNote>;
  if (!setup.key) return <ErrorNote>Le paiement en ligne n&apos;est pas encore disponible. <Link href={back} className="underline">{backLabel}</Link></ErrorNote>;

  return (
    <>
      <EmbeddedCheckout publishableKey={setup.key}
        getSecret={async () => {
          const { clientSecret } = await api.shopCheckout(order.items, order.from, true);
          if (!clientSecret) throw new Error("no client secret");
          return clientSecret;
        }}
        onError={(e) => e instanceof ApiError && e.status === 409 ? "Les prix ont changé. Retourne à ton panier pour voir les prix à jour." : e instanceof ApiError && e.status < 500 ? e.message : null} />
      {setup.testMode && <TestModeBox className="mt-4"><CopyTestCard /></TestModeBox>}
      <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-spruce/55"><Ico d={ICONS.lock} size={14} />Paiement sécurisé par Stripe. Ta carte n&apos;est jamais gardée chez nous.</p>
    </>
  );
}
