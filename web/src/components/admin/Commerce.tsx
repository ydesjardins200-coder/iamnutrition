"use client";

import { useEffect, useState } from "react";
import { Skeleton, nf0 } from "@/components/app/ui";
import { adminApi, type AdminCommerce, type JourneyStats } from "@/lib/api";
import { PLANS } from "@/lib/format";
import { formatMoney } from "@/lib/shop";

const PERIODS = [7, 30, 90] as const;
const pct = (n: number, of: number) => (of > 0 ? `${Math.round((n / of) * 100)} %` : "–");
const day = (s: string) => new Date(s).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });

/**
 * Money and subscriptions. Three things that must never be added together are kept apart: what was collected for Premium, what was
 * collected by the shop, and the monthly value of the running subscriptions (MRR), which is not money received.
 */
export function Commerce() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [c, setC] = useState<AdminCommerce | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stale = false;
    setFailed(false);
    adminApi.commerce(days).then((x) => { if (!stale) setC(x); }).catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [days]);

  return (
    <section aria-labelledby="ventes" className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="ventes" className="font-display text-lg font-bold">Ventes et abonnements</h2>
          <p className="text-sm text-spruce/60">Paiements confirmés par Stripe. Testeurs, équipe et pros non comptés.</p>
        </div>
        <div role="group" aria-label="Période des ventes" className="flex rounded-full bg-spruce/[0.05] p-1">
          {PERIODS.map((p) => (
            <button key={p} type="button" aria-pressed={days === p} onClick={() => setDays(p)}
              className={`min-h-9 rounded-full px-3.5 text-sm font-semibold ${days === p ? "bg-white text-spruce shadow-sm" : "text-spruce/60 hover:text-spruce"}`}>{p} jours</button>
          ))}
        </div>
      </div>
      {failed ? <p role="alert" className="mt-4 text-sm text-[#a3321f]">Impossible de charger les ventes.</p>
        : !c ? <Skeleton className="mt-4 h-[320px] !rounded-2xl" />
        : (
          <>
            {c.testMode && <p className="mt-4 rounded-2xl bg-[#fcefd6] px-4 py-2.5 text-sm font-semibold text-[#5c3a0a]">Stripe est en mode test : ce ne sont pas de vrais revenus.</p>}
            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              <Journey title="Premium" j={c.premium} unit="personnes" />
              <Journey title="Boutique" j={c.shop} unit="paniers" />
              <div className="rounded-2xl bg-spruce/[0.035] p-4">
                <h3 className="font-bold">Abonnements en cours</h3>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums">{formatMoney(Math.round(c.mrr * 100))}<span className="ml-1 text-sm font-semibold text-spruce/60">par mois</span></p>
                <p className="text-[13px] leading-snug text-spruce/60">Valeur mensuelle (MRR), pas de l&apos;argent encaissé : un forfait de 12 mois compte pour un douzième.</p>
                <dl className="mt-2 divide-y divide-spruce/[0.07] text-[15px]">
                  <Line k="Sur un an (ARR)" v={formatMoney(Math.round(c.arr * 100))} />
                  <Line k="Abonnés payants" v={nf0.format(c.subscribers)} />
                  <Line k="Par abonné, par mois" v={c.revenuePerSubscriber === null ? "–" : formatMoney(Math.round(c.revenuePerSubscriber * 100))} />
                </dl>
              </div>
            </div>
            <div className="mt-4 grid gap-x-8 sm:grid-cols-2">
              <dl className="divide-y divide-spruce/[0.07] text-[15px]">
                {PLANS.map((p) => <Line key={p.id} k={`Nouveaux abonnements, ${p.label}`} v={nf0.format(c.plans.find((x) => x.plan === p.id)?.purchases ?? 0)} />)}
                <Line k="Renouvellements" v={nf0.format(c.renewals)} />
              </dl>
              <dl className="divide-y divide-spruce/[0.07] text-[15px]">
                <Line k="Annulations demandées" v={nf0.format(c.cancellations)} />
                <Line k="Annulations reprises" v={nf0.format(c.reactivations)} />
              </dl>
            </div>
            <Churn c={c} />
            <p className="mt-3 text-[13px] text-spruce/65">Montants avant taxes. {c.since ? `Compté depuis le ${day(c.since)}.` : "Rien à compter pour l'instant : les ventes s'inscrivent à partir de maintenant."}</p>
          </>
        )}
    </section>
  );
}

function Journey({ title, j, unit }: { title: string; j: JourneyStats; unit: string }) {
  return (
    <div className="rounded-2xl bg-spruce/[0.035] p-4">
      <h3 className="font-bold">{title}</h3>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums">{formatMoney(j.collectedCents - j.refundedCents)}</p>
      <p className="text-[13px] leading-snug text-spruce/60">Encaissé, remboursements déduits.</p>
      <dl className="mt-2 divide-y divide-spruce/[0.07] text-[15px]">
        <Line k={`Paiement ouvert (${unit})`} v={nf0.format(j.started)} />
        <Line k="… puis payé" v={`${nf0.format(j.finished)} · ${pct(j.finished, j.started)}`} />
        <Line k="Achats" v={nf0.format(j.purchases)} />
        <Line k="Remboursé" v={formatMoney(j.refundedCents)} />
        <Line k="Paiements refusés" v={nf0.format(j.failed)} />
      </dl>
    </div>
  );
}

/** Who left: the share first, then why, then per plan. The figures are always shown beside the share. */
function Churn({ c }: { c: AdminCommerce }) {
  const { ended, asked, rate, plans } = c.churn;
  return (
    <div className="mt-4 rounded-2xl bg-spruce/[0.035] p-4">
      <h3 className="font-bold">Attrition</h3>
      <div className="mt-1 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        <div>
          <p className="font-display text-2xl font-bold tabular-nums">{rate === null ? "–" : `${rate.toLocaleString("fr-CA")} %`}</p>
          <p className="text-[13px] leading-snug text-spruce/65">
            {rate === null ? "Aucun abonnement payant sur la période." : `${nf0.format(ended)} terminé${ended > 1 ? "s" : ""} sur ${nf0.format(ended + c.subscribers)} abonnements qui ont roulé pendant la période.`}
          </p>
          <dl className="mt-2 divide-y divide-spruce/[0.07] text-[15px]">
            <Line k="Le membre l'avait demandé" v={nf0.format(asked)} />
            <Line k="Paiement refusé, équipe ou compte supprimé" v={nf0.format(ended - asked)} />
          </dl>
        </div>
        <dl className="divide-y divide-spruce/[0.07] text-[15px]">
          {PLANS.map((p) => {
            const x = plans.find((y) => y.plan === p.id);
            return <Line key={p.id} k={p.label} v={`${nf0.format(x?.ended ?? 0)} terminé${(x?.ended ?? 0) > 1 ? "s" : ""} · ${nf0.format(x?.running ?? 0)} en cours`} />;
          })}
        </dl>
      </div>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return <div className="flex items-baseline justify-between gap-3 py-2"><dt className="min-w-0 text-spruce/75">{k}</dt><dd className="whitespace-nowrap font-bold tabular-nums">{v}</dd></div>;
}
