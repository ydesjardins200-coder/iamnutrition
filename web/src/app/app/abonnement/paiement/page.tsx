"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Spinner } from "@/components/app/ui";
import { EmbeddedCheckout } from "@/components/billing/EmbeddedCheckout";
import { CopyTestCard, TestModeBox } from "@/components/billing/TestMode";
import { api, ApiError } from "@/lib/api";
import { PLANS } from "@/lib/format";
import { stripeSetup } from "@/lib/stripeKey";

/** Paying for Premium without leaving the app: the plan chosen, then Stripe's payment page inside ours. */
function Payment() {
  const router = useRouter();
  const wanted = useSearchParams().get("forfait");
  const plan = PLANS.find((p) => p.id === wanted);
  const [setup, setSetup] = useState<{ key: string | null; testMode: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!plan) return;
    stripeSetup().then(async (s) => {
      if (s.key) { setSetup(s); return; }
      // No publishable key: the page hosted by Stripe, as before.
      try {
        const { url } = await api.checkout(plan.id);
        if (url) window.location.href = url; else setError("Le paiement n'est pas disponible pour le moment.");
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) router.replace("/app/abonnement");
        else setError("Le paiement n'est pas disponible pour le moment. Réessaie dans quelques minutes.");
      }
    });
  }, [plan, router]);

  if (!plan) return <><PageHead title="Paiement" /><ErrorNote>Ce forfait n&apos;existe pas. <Link href="/app/abonnement" className="underline">Voir les forfaits</Link></ErrorNote></>;

  return (
    <>
      <Link href="/app/abonnement" className="mb-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-spruce/70 hover:text-spruce"><Ico d={ICONS.chevL} size={16} />Abonnement</Link>
      <PageHead title="Paiement" sub={`Premium · ${plan.label} · ${plan.price}, taxes en sus`} />
      {error ? <ErrorNote>{error}</ErrorNote> : !setup?.key ? <Spinner /> : (
        <>
          <EmbeddedCheckout publishableKey={setup.key}
            getSecret={async () => {
              const { clientSecret } = await api.checkout(plan.id, true);
              if (!clientSecret) throw new Error("no client secret");
              return clientSecret;
            }}
            onError={(e) => e instanceof ApiError && e.status === 409 ? "Tu as déjà un abonnement actif. Tu peux le gérer dans Abonnement." : null} />
          {setup.testMode && <TestModeBox className="mt-4"><CopyTestCard /></TestModeBox>}
          <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-spruce/55"><Ico d={ICONS.lock} size={14} />Paiement sécurisé par Stripe. Ta carte n&apos;est jamais gardée chez nous.</p>
        </>
      )}
    </>
  );
}

export default function PaymentPage() {
  return <Suspense fallback={<Spinner />}><Payment /></Suspense>;
}
