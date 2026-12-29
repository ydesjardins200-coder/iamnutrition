"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Spinner } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { PlanCards } from "@/components/PlanCards";
import { CopyTestCard, TestModeBox } from "@/components/billing/TestMode";
import { api, type BillingStatus, type Plan } from "@/lib/api";
import { PLANS } from "@/lib/format";
import { PREMIUM_LIST } from "@/lib/content";
import { WANTED, forgetWanted, keepWanted, wanted, type Wanted } from "@/lib/carry";
import { item, trackPurchase } from "@/lib/measure";

const STATUS: Record<string, [string, string]> = {
  active: ["Actif", "bg-[#e3f2df] text-[#235c26]"], trialing: ["Essai", "bg-[#e3f2df] text-[#235c26]"],
  past_due: ["Paiement en retard", "bg-[#fbeceb] text-[#8a2a20]"], canceled: ["Annulé", "bg-spruce/[0.06] text-spruce/70"],
  incomplete: ["Incomplet", "bg-[#fcefd6] text-[#7a4c0c]"], unpaid: ["Impayé", "bg-[#fbeceb] text-[#8a2a20]"],
  paused: ["En pause", "bg-[#fcefd6] text-[#7a4c0c]"], none: ["Gratuit", "bg-spruce/[0.06] text-spruce/70"],
};

const INCLUDED: [string, boolean][] = PREMIUM_LIST.map((p) => [p.label, !p.soon]);
const MINE: [string, string, string][] = [
  ["/app/plans", "Plans de repas et liste d'épicerie", ICONS.planMeal], ["/app/plans-types", "Plans types préparés par I AM NUTRITION", ICONS.plan],
  ["/app/entrainement", "Séance guidée avec minuterie et records", ICONS.clock], ["/app/entrainement?vue=exercices", "Progression pour chaque exercice", ICONS.progress],
  ["/app/progres#bilan", "Vitamines et minéraux dans ton bilan", ICONS.check],
];

function Subscription() {
  const params = useSearchParams();
  const { me, reload } = useMe();
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testing, setTesting] = useState<Plan | null>(null);
  const [testPaid, setTestPaid] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const justPaid = params.get("succes") === "1" || testPaid;
  // Came from a lock in the app: which function was wanted (kept for the tab), to name it here and to go back to it once paid.
  const pour = params.get("pour"), retour = params.get("retour");
  const [want, setWant] = useState<Wanted | null>(null);
  useEffect(() => { setWant(keepWanted(pour, retour) ?? wanted()); }, [pour, retour]);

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

  // Back from a real payment, Premium confirmed: counted once (only if the visitor accepted measurement).
  const paidSession = params.get("succes") === "1" ? params.get("session_id") : null;
  const paidPlan = status?.premium ? status.plan : null;
  useEffect(() => {
    const p = PLANS.find((x) => x.id === paidPlan);
    if (paidSession && p) trackPurchase(paidSession, p.cents, [item(`premium_${p.id}`, `Premium · ${p.label}`, p.cents)]);
  }, [paidSession, paidPlan]);

  /** Test mode: Premium paid with Stripe's test card, without the hosted payment page. */
  async function testSubscribe(plan: Plan) {
    setTesting(plan); setTestError(null);
    try {
      setStatus(await api.testSubscribe(plan));
      setTestPaid(true);
      reload();
    } catch { setTestError("L'abonnement de test n'a pas fonctionné. Réessaie dans un instant."); }
    finally { setTesting(null); }
  }

  async function portal() {
    setError(null);
    try { window.location.href = (await api.portal()).url; }
    catch { setError("Le portail de gestion n'est pas disponible pour le moment."); }
  }

  if (error && !status) return <ErrorNote>{error}</ErrorNote>;
  if (!status) return <Spinner />;
  const plan = PLANS.find((p) => p.id === status.plan);
  const [label, cls] = STATUS[status.status] ?? [status.status, "bg-spruce/[0.06] text-spruce/70"];
  const staff = me.premium && !status.premium; // Premium without a subscription: offered by the team, or a pro/team account
  const offeredPremium = staff && me.roles.length === 0;

  return (
    <>
      <PageHead title="Abonnement" />
      {justPaid && status.premium && <p role="status" className="mb-4 rounded-2xl bg-sprout px-4 py-3 font-semibold text-[#235c26]">Merci! Ton abonnement Premium est actif.</p>}
      {justPaid && !status.premium && <p role="status" className="mb-4 rounded-2xl bg-white px-4 py-3 text-spruce/70">Confirmation du paiement en cours…</p>}
      {justPaid && status.premium && me.hasProfile && want && (
        <Link href={want.back} onClick={forgetWanted} className="app-press mb-4 flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-leaf-dark px-5 py-3 font-bold text-white hover:bg-spruce">
          <span>Continuer : {WANTED[want.key]}</span><Ico d={ICONS.chevR} size={20} />
        </Link>
      )}
      {/* Paid right after signing up (a plan chosen on the site): the profile is the next thing to do. */}
      {justPaid && !me.hasProfile && (
        <Link href="/app/profil" className="app-press mb-4 flex min-h-14 items-center justify-between gap-3 rounded-2xl bg-leaf-dark px-5 py-3 font-bold text-white hover:bg-spruce">
          Prochaine étape : crée ton profil pour calculer tes besoins<Ico d={ICONS.chevR} size={20} />
        </Link>
      )}

      <section className={`app-rise rounded-[28px] p-5 sm:p-7 ${status.premium || staff ? "bg-spruce text-white" : "bg-white shadow-[0_1px_2px_rgba(18,55,42,.06),0_8px_24px_-16px_rgba(18,55,42,.28)]"}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className={`grid h-12 w-12 place-items-center rounded-2xl ${status.premium || staff ? "bg-citrus text-spruce" : "bg-sprout-2 text-leaf-dark"}`}><Ico d={ICONS.plan} size={22} /></span>
            <div>
              <p className={`text-sm ${status.premium || staff ? "text-[#c9e3b8]" : "text-spruce/60"}`}>Ton forfait</p>
              <p className="font-display text-2xl font-bold">{status.premium ? `Premium${plan ? ` · ${plan.label}` : ""}` : offeredPremium ? "Premium offert" : staff ? "Accès professionnel" : "Gratuit"}</p>
            </div>
          </div>
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${staff ? "bg-[#a6dc8c] text-spruce" : status.premium && status.status === "active" ? "bg-[#a6dc8c] text-spruce" : cls}`}>{offeredPremium ? "Offert" : staff ? "Inclus" : label}</span>
        </div>
        {status.premium && (
          <dl className="mt-5 grid gap-3 sm:grid-cols-2">
            {plan && <div className="rounded-2xl bg-white/[0.07] px-4 py-3"><dt className="text-sm text-[#c9e3b8]">Prix</dt><dd className="font-display text-lg font-bold">{plan.price}</dd></div>}
            {status.currentPeriodEnd && <div className="rounded-2xl bg-white/[0.07] px-4 py-3"><dt className="text-sm text-[#c9e3b8]">{status.cancelAtPeriodEnd ? "Se termine le" : "Prochain renouvellement"}</dt><dd className="font-display text-lg font-bold">{new Date(status.currentPeriodEnd).toLocaleDateString("fr-CA", { dateStyle: "long" })}</dd></div>}
          </dl>
        )}
        {status.premium && (
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" className="app-press inline-flex min-h-11 items-center rounded-full bg-white px-5 text-sm font-bold text-spruce hover:bg-sprout-2" onClick={portal}>Gérer l&apos;abonnement</button>
            <p className="text-sm text-[#c9e3b8]">Factures, carte de paiement, changement de forfait ou annulation, dans le portail sécurisé de Stripe.</p>
          </div>
        )}
        {status.needsPayment && (
          <div className="mt-5 border-t border-spruce/10 pt-5" role="alert">
            <p className="font-bold">Ton dernier paiement n&apos;a pas fonctionné.</p>
            <p className="mt-1 text-spruce/70">Mets ta carte à jour et règle la facture en attente : Premium reprend tout de suite, sans payer deux fois. Tes données sont toujours là.</p>
            <button type="button" className="app-press mt-4 inline-flex min-h-11 items-center rounded-full bg-leaf-dark px-5 text-sm font-bold text-white hover:bg-spruce" onClick={portal}>Mettre ma carte à jour</button>
          </div>
        )}
        {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
      </section>

      {(status.premium || staff) && (
        <section className="mt-6" aria-labelledby="inclus">
          <h2 id="inclus" className="mb-3 text-xs font-bold uppercase tracking-[0.1em] text-spruce/55">Inclus dans ton forfait</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {MINE.map(([href, label, icon]) => (
              <Link key={href} href={href} className="app-press flex items-center gap-3 rounded-[20px] bg-white p-4 shadow-[0_1px_2px_rgba(18,55,42,.06),0_8px_24px_-18px_rgba(18,55,42,.3)] hover:ring-1 hover:ring-leaf/30">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-sprout-2 text-leaf-dark"><Ico d={icon} size={19} /></span>
                <span className="flex-1 font-semibold">{label}</span>
                <Ico d={ICONS.chevR} size={18} className="text-spruce/40" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {!status.premium && !staff && !status.needsPayment && (
        <section className="mt-8" aria-labelledby="premium-titre">
          <h2 id="premium-titre" className="font-display text-2xl font-bold">Passe à Premium</h2>
          {want
            ? <p role="note" className="mt-2 flex items-start gap-2 rounded-2xl bg-sprout-2 px-4 py-3 font-semibold"><Ico d={ICONS.lock} size={18} className="mt-0.5 shrink-0 text-leaf-dark" /><span>Tu voulais {WANTED[want.key]} : c&apos;est inclus dans Premium. On t&apos;y ramène après le paiement.</span></p>
            : null}
          <p className="mt-1 text-spruce/65">Un seul Premium, trois durées. Ton forfait Gratuit reste inclus.</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {INCLUDED.map(([x, ready]) => <li key={x} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm text-spruce/80 ring-1 ring-spruce/10">{ready && <Ico d={ICONS.check} size={14} className="text-leaf" />}{x}{!ready && <span className="text-[#7a4c0c]">· bientôt</span>}</li>)}
          </ul>
          <div className="mt-5"><PlanCards glass /></div>
          {status.testMode && (
            <TestModeBox className="mt-4">
              <p className="mt-1 text-sm">S&apos;abonner en un geste avec la carte de test Visa 4242, sans passer par la page de paiement :</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {PLANS.map((p) => (
                  <button key={p.id} type="button" disabled={testing !== null} onClick={() => testSubscribe(p.id)}
                    className="app-press min-h-11 rounded-full bg-[#5c3a0a] px-4 text-sm font-bold text-white disabled:opacity-50">
                    {testing === p.id ? "Un instant…" : `${p.label} · carte de test`}
                  </button>
                ))}
              </div>
              {testError && <p role="alert" className="mt-2 text-sm font-semibold text-[#8a2a20]">{testError}</p>}
              <CopyTestCard />
            </TestModeBox>
          )}
          <p className="mt-3 text-sm text-spruce/60">Prix en dollars canadiens, taxes en sus. <Link href="/tarifs" className="underline">Comparer les forfaits</Link></p>
        </section>
      )}
    </>
  );
}

export default function SubscriptionPage() {
  return <Suspense fallback={<Spinner />}><Subscription /></Suspense>;
}
