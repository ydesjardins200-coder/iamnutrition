"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Card, ErrorNote, PageHead, Spinner } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { PlanCards } from "@/components/PlanCards";
import { api, type BillingStatus } from "@/lib/api";
import { PLANS } from "@/lib/format";

const STATUS: Record<string, [string, string]> = {
  active: ["Actif", "bg-[#e3f2df] text-[#235c26]"], trialing: ["Essai", "bg-[#e3f2df] text-[#235c26]"],
  past_due: ["Paiement en retard", "bg-[#fbeceb] text-[#8a2a20]"], canceled: ["Annulé", "bg-spruce/[0.06] text-spruce/70"],
  incomplete: ["Incomplet", "bg-[#fcefd6] text-[#7a4c0c]"], unpaid: ["Impayé", "bg-[#fbeceb] text-[#8a2a20]"],
  paused: ["En pause", "bg-[#fcefd6] text-[#7a4c0c]"], none: ["Gratuit", "bg-spruce/[0.06] text-spruce/70"],
};

const INCLUDED: [string, boolean][] = [["Plan de repas hebdomadaire et liste d'épicerie", true], ["Analyses avancées de tes progrès", false], ["Recettes exclusives", false], ["Coaching personnalisé par IA", false]];

function Subscription() {
  const params = useSearchParams();
  const { me, reload } = useMe();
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
    load().catch(() => setError("Impossible de charger ton abonnement."));
    return () => clearTimeout(timer);
  }, [justPaid, reload]);

  async function portal() {
    setError(null);
    try { window.location.href = (await api.portal()).url; }
    catch { setError("Le portail de gestion n'est pas disponible pour le moment."); }
  }

  if (error && !status) return <ErrorNote>{error}</ErrorNote>;
  if (!status) return <Spinner />;
  const plan = PLANS.find((p) => p.id === status.plan);
  const [label, cls] = STATUS[status.status] ?? [status.status, "bg-spruce/[0.06] text-spruce/70"];
  const staff = me.premium && !status.premium; // pro/admin access without a subscription

  return (
    <>
      <PageHead title="Abonnement" />
      {justPaid && status.premium && <p role="status" className="mb-4 rounded-2xl bg-sprout px-4 py-3 font-semibold text-[#235c26]">Merci! Ton abonnement Premium est actif.</p>}
      {justPaid && !status.premium && <p role="status" className="mb-4 rounded-2xl bg-white px-4 py-3 text-spruce/70">Confirmation du paiement en cours…</p>}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-spruce/60">Ton forfait</p>
            <p className="font-display text-2xl font-bold">{status.premium ? `Premium${plan ? ` · ${plan.label}` : ""}` : staff ? "Accès professionnel" : "Gratuit"}</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${cls}`}>{staff ? "Inclus" : label}</span>
        </div>
        {status.premium && (
          <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            {plan && <div><dt className="text-spruce/60">Prix</dt><dd className="font-semibold">{plan.price}</dd></div>}
            {status.currentPeriodEnd && <div><dt className="text-spruce/60">{status.cancelAtPeriodEnd ? "Se termine le" : "Prochain renouvellement"}</dt><dd className="font-semibold">{new Date(status.currentPeriodEnd).toLocaleDateString("fr-CA", { dateStyle: "long" })}</dd></div>}
          </dl>
        )}
        {status.premium && (
          <>
            <button type="button" className="btn-ghost mt-5 min-h-11 border-spruce/15 bg-white !px-5" onClick={portal}>Gérer l&apos;abonnement</button>
            <p className="mt-2 text-sm text-spruce/60">Factures, carte de paiement, changement de forfait ou annulation, dans le portail sécurisé de Stripe.</p>
          </>
        )}
        {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
      </Card>

      {!status.premium && !staff && (
        <section className="mt-8" aria-labelledby="premium-titre">
          <h2 id="premium-titre" className="font-display text-2xl font-bold">Passe à Premium</h2>
          <p className="mt-1 text-spruce/65">Un seul Premium, trois durées. Ton forfait Gratuit reste inclus.</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {INCLUDED.map(([x, ready]) => <li key={x} className="rounded-full bg-white px-3 py-1.5 text-sm text-spruce/75 ring-1 ring-spruce/10">{x} {ready ? <span className="text-[#235c26]">· disponible</span> : <span className="text-[#7a4c0c]">· bientôt</span>}</li>)}
          </ul>
          <div className="mt-5"><PlanCards glass /></div>
          <p className="mt-3 text-sm text-spruce/60">Prix en dollars canadiens, taxes en sus. <Link href="/tarifs" className="underline">Comparer les forfaits</Link></p>
        </section>
      )}
    </>
  );
}

export default function SubscriptionPage() {
  return <Suspense fallback={<Spinner />}><Subscription /></Suspense>;
}
