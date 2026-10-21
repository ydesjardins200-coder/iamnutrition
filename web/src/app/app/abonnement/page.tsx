"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useMe } from "@/components/MeProvider";
import { api, type BillingStatus } from "@/lib/api";
import { PLANS } from "@/lib/format";

const STATUS: Record<string, string> = {
  active: "Actif", trialing: "Essai", past_due: "Paiement en retard", canceled: "Annulé",
  incomplete: "Incomplet", unpaid: "Impayé", paused: "En pause", none: "Aucun",
};

function Subscription() {
  const params = useSearchParams();
  const { reload } = useMe();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const justPaid = params.get("succes") === "1";

  useEffect(() => {
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      const s = await api.billingStatus();
      setStatus(s);
      // After the payment, the Stripe webhook can take a few seconds.
      if (justPaid && !s.premium && tries++ < 10) timer = setTimeout(load, 1500);
      else if (s.premium) reload();
    };
    load().catch(() => setError("Impossible de charger l'abonnement."));
    return () => clearTimeout(timer);
  }, [justPaid, reload]);

  async function portal() {
    try { window.location.href = (await api.portal()).url; }
    catch (err) { setError(err instanceof Error ? err.message : "Erreur"); }
  }

  if (!status) return <div className="text-muted">Chargement…</div>;
  const plan = PLANS.find((p) => p.id === status.plan);

  return (
    <div className="card mx-auto flex max-w-lg flex-col gap-4">
      <h1 className="text-2xl font-bold">Mon abonnement</h1>
      {justPaid && status.premium && <div className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm text-brand-strong">Merci! Ton abonnement Premium est actif.</div>}
      {justPaid && !status.premium && <div className="text-sm text-muted">Confirmation du paiement en cours…</div>}
      <dl className="grid grid-cols-2 gap-y-2 text-sm">
        <dt className="text-muted">Statut</dt><dd className="font-semibold">{STATUS[status.status] ?? status.status}</dd>
        {plan && (<><dt className="text-muted">Forfait</dt><dd>{plan.label} · {plan.price}</dd></>)}
        {status.currentPeriodEnd && (
          <>
            <dt className="text-muted">{status.cancelAtPeriodEnd ? "Se termine le" : "Renouvellement"}</dt>
            <dd>{new Date(status.currentPeriodEnd).toLocaleDateString("fr-CA", { dateStyle: "long" })}</dd>
          </>
        )}
      </dl>
      {error && <div className="error">{error}</div>}
      {status.status === "none" || !status.premium
        ? <Link href="/tarifs" className="btn-primary">Voir les forfaits</Link>
        : <button className="btn-ghost" onClick={portal}>Gérer l&apos;abonnement (factures, carte, annulation)</button>}
    </div>
  );
}

export default function SubscriptionPage() {
  return <Suspense><Subscription /></Suspense>;
}
