"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorNote } from "@/components/app/ui";
import { CopyTestCard, TestModeBox } from "@/components/billing/TestMode";
import { useMe } from "@/components/MeProvider";
import { api, ApiError, type Plan } from "@/lib/api";
import { WANTED, wanted as wantedFunction, type Wanted } from "@/lib/carry";
import { PREMIUM_LIST } from "@/lib/content";
import { PLANS } from "@/lib/format";
import { item, trackCheckout } from "@/lib/measure";
import { cents, usePayPage } from "@/lib/payPage";
import { formatMoney } from "@/lib/shop";
import { stripeSetup } from "@/lib/stripeKey";
import { BackLink, CardFields, CheckoutFrame, ExpressPay, FieldsLoading, Or, PayBar, Step, SummaryCard, TickIcon, Ticks, Totals } from "./parts";

const MONTHLY = PLANS.find((p) => p.id === "monthly")!;
/** What a plan saves against paying month by month for the same time: [amount in cents, percent]. */
const saving = (p: (typeof PLANS)[number]): [number, number] => {
  const full = MONTHLY.cents * p.months;
  return [full - p.cents, Math.round(((full - p.cents) / full) * 100)];
};
/** How often a plan is billed: [in full, short for a phone]. */
const BILLED: Record<Plan, [string, string]> = { monthly: ["chaque mois", "par mois"], six_months: ["tous les 6 mois", "aux 6 mois"], yearly: ["une fois par an", "par an"] };
const UNLOCKED = [...PREMIUM_LIST.filter((p) => !p.soon).map((p) => p.label), "Tout ce que tu as déjà en gratuit"];
/** The longest plan first: the best price per month is the first one read. */
const CHOICES = [...PLANS].reverse();
const longDate = (d: Date) => d.toLocaleDateString("fr-CA", { dateStyle: "long" });

/**
 * Paying for Premium on our own page: the duration is chosen here (the yearly plan first, with what it saves),
 * the total and the renewal date sit next to the button, and Stripe only draws the wallet buttons and the card fields.
 */
export function PremiumCheckout() {
  const router = useRouter();
  const { me } = useMe();
  const wanted = useSearchParams().get("forfait");
  const [planId, setPlanId] = useState<Plan>(() => PLANS.find((p) => p.id === wanted)?.id ?? "yearly");
  const plan = PLANS.find((p) => p.id === planId)!;
  const [setup, setSetup] = useState<{ key: string | null; testMode: boolean } | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => { stripeSetup().then(setSetup); }, []);
  // The locked function that led here, if any: named under the title.
  const [want, setWant] = useState<Wanted | null>(null);
  useEffect(() => setWant(wantedFunction()), []);

  // No publishable key: the page hosted by Stripe, as before.
  useEffect(() => {
    if (!setup || setup.key) return;
    api.checkout(planId)
      .then(({ url }) => { if (url) window.location.href = url; else setClosed("Le paiement n'est pas disponible pour le moment."); })
      .catch((e) => {
        if (e instanceof ApiError && e.status === 409) router.replace("/app/abonnement");
        else setClosed("Le paiement n'est pas disponible pour le moment. Réessaie dans quelques minutes.");
      });
    // Once, with the plan the page opened on: this page then leaves for Stripe's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup, router]);

  const page = usePayPage(setup?.key ?? null, planId, async () => {
    const r = await api.checkout(planId, true);
    if (r.clientSecret) return r.clientSecret;
    // An API not yet updated answers with Stripe's hosted page: go there rather than fail.
    if (r.url) { window.location.href = r.url; return new Promise<string>(() => {}); }
    throw new Error("no client secret");
  }, (e) => (e instanceof ApiError && e.status === 409 ? e.message || "Tu as déjà un abonnement actif. Tu peux le gérer dans Abonnement." : null));

  // Measured once per duration shown with its payment fields (only if the visitor accepted measurement).
  const shown = page.state === "ready";
  useEffect(() => {
    if (!shown) return;
    const p = PLANS.find((x) => x.id === planId)!;
    trackCheckout(p.cents, [item(`premium_${p.id}`, `Premium · ${p.label}`, p.cents)]);
  }, [shown, planId]);

  function choose(id: Plan) {
    if (id === planId || paying) return;
    setPlanId(id); setPayError(null);
    window.history.replaceState(null, "", `?forfait=${id}`);
  }

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!page.actions || paying) return;
    setPaying(true); setPayError(null);
    try {
      const r = await page.actions.confirm();
      if (r.type === "error") { setPayError(r.error.message); setPaying(false); return; }
      // Stripe normally sends the browser to the return address itself.
      router.push("/app/abonnement?succes=1");
    } catch {
      setPayError("Le paiement n'a pas pu être envoyé. Vérifie ta connexion et réessaie.");
      setPaying(false);
    }
  }

  // The amounts are Stripe's as soon as its session answers; until then, our own price for the plan.
  const s = page.session;
  const subtotal = s ? cents(s.total.subtotal) : plan.cents;
  const total = s ? cents(s.total.total) : plan.cents;
  const taxes = (s?.taxAmounts ?? []).filter((t) => !t.inclusive && t.minorUnitsAmount > 0);
  const anchor = s?.recurring?.dueNext.billingCycleAnchor;
  const renewal = anchor ? new Date(anchor < 1e11 ? anchor * 1000 : anchor) : (() => { const d = new Date(); d.setMonth(d.getMonth() + plan.months); return d; })();
  const [saved] = saving(plan);
  const perMonth = plan.perMonth.replace("/mois", "");

  const summary = (
    <SummaryCard title="Ton forfait">
      <div className="flex items-center gap-3.5">
        <span aria-hidden className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-spruce text-[#d6ebc4]">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5Z" /></svg>
        </span>
        <p className="min-w-0 flex-1"><span className="block text-[16.5px] font-bold">I AM NUTRITION Premium</span><span className="block text-sm text-[#44604f]">{plan.label} · {perMonth} par mois</span></p>
        <span className="text-[16.5px] font-bold tabular-nums">{formatMoney(subtotal)}</span>
      </div>
      {saved > 0 && <p className="flex items-center gap-2 rounded-[14px] bg-sprout-2 px-3.5 py-2.5 text-[14.5px] font-semibold"><TickIcon />Tu économises {formatMoney(saved)} par rapport au mensuel</p>}
      <Totals label="Total aujourd'hui" total={formatMoney(total)}
        rows={[["Sous-total", formatMoney(subtotal)], ...taxes.map((t): [string, string] => [t.displayName, formatMoney(t.minorUnitsAmount)])]} />
    </SummaryCard>
  );

  return (
    <CheckoutFrame home="/app" homeLabel="I AM NUTRITION, retour à mon espace" total={formatMoney(total)} summary={summary}
      aside={(
        <>
          <section className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface p-6">
            <h2 className="font-display text-lg font-bold">Ce que tu débloques</h2>
            <ul className="flex flex-col gap-2.5 text-[15px]">{UNLOCKED.map((x) => <li key={x} className="flex gap-2.5"><TickIcon className="mt-1" />{x}</li>)}</ul>
          </section>
          <div className="flex items-start gap-3.5 rounded-[24px] bg-spruce px-6 py-5 text-white">
            <svg aria-hidden width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#d6ebc4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" /></svg>
            <p className="text-[15px] leading-normal"><strong className="block text-base">Annule quand tu veux.</strong><span className="text-[#d6ebc4]">Tu gardes Premium jusqu&apos;à la fin de la période payée. Aucun appel à faire.</span></p>
          </div>
        </>
      )}>
      <BackLink href="/app/abonnement">Retour à mon abonnement</BackLink>
      <div className="-mt-2 flex flex-col gap-1.5">
        <h1 className="font-display text-[2rem] font-bold leading-[1.06] tracking-[-0.02em] sm:text-[2.75rem]">Passe à Premium</h1>
        <p className="text-[#44604f]">Connecté en tant que <strong className="break-all font-semibold text-spruce">{me.email}</strong>. Ton reçu ira à cette adresse.</p>
        {want && <p className="mt-1 flex items-start gap-2 font-semibold"><TickIcon className="mt-1" />Tu débloques {WANTED[want.key]}, et tout le reste de Premium.</p>}
      </div>

      {closed ? <ErrorNote>{closed} <Link href="/app/abonnement" className="underline">Retour à mon abonnement</Link></ErrorNote> : (
        <>
          <Step n={1} id="etape-duree" title="Choisis ta durée">
            <div role="group" aria-label="Durée de l'abonnement" className="flex flex-col gap-2.5">
              {CHOICES.map((p) => {
                const on = p.id === planId;
                const [, pct] = saving(p);
                return (
                  <button key={p.id} type="button" aria-pressed={on} disabled={paying} onClick={() => choose(p.id)}
                    className={`flex min-h-[72px] w-full items-center gap-3.5 rounded-[18px] px-3.5 py-3 text-left transition sm:px-[18px] ${on ? "border-2 border-spruce bg-sprout-2" : "border border-[#b9c7b3] bg-surface hover:border-leaf"}`}>
                    <span aria-hidden className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 bg-surface ${on ? "border-spruce" : "border-[#8fa391]"}`}>{on && <span className="h-2.5 w-2.5 rounded-full bg-leaf-dark" />}</span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-display text-lg font-bold">{p.label}</span>
                        {pct > 0 && (
                          <span className="whitespace-nowrap rounded-full bg-sprout px-2.5 py-0.5 text-xs font-bold">
                            {p.badge && `${p.badge} · `}<span className="sm:hidden">−{pct} %</span><span className="hidden sm:inline">{p.badge ? "économise" : "Économise"} {pct} %</span>
                          </span>
                        )}
                      </span>
                      <span className="text-sm text-[#44604f]"><span className="sm:hidden">{p.price} {BILLED[p.id][1]}</span><span className="hidden sm:inline">Facturé {p.price} {BILLED[p.id][0]}</span></span>
                    </span>
                    <span className="flex flex-col items-end leading-tight"><span className="font-display text-[1.3rem] font-bold tabular-nums">{p.perMonth.replace("/mois", "")}</span><span className="text-[13px] text-[#44604f]">par mois</span></span>
                  </button>
                );
              })}
            </div>
          </Step>

          <Step n={2} id="etape-paiement" title="Paiement">
            {page.state === "error" ? (
              <>
                <ErrorNote>{page.message}</ErrorNote>
                <Link href="/app/abonnement" className="inline-flex min-h-11 items-center self-start font-semibold text-leaf-dark underline">Retour à mon abonnement</Link>
              </>
            ) : (
              <form onSubmit={pay} className="flex flex-col gap-4">
                {page.state === "ready" && page.checkout && page.actions ? (
                  <>
                    <ExpressPay checkout={page.checkout} actions={page.actions} onError={setPayError} after={<Or>ou par carte</Or>} />
                    <CardFields checkout={page.checkout} />
                  </>
                ) : <FieldsLoading />}
                <div className="rounded-[18px] border border-line p-4 lg:hidden">
                  <Totals bare label="Total aujourd'hui" total={formatMoney(total)}
                    rows={[[`Premium · ${plan.label}`, formatMoney(subtotal)], ...taxes.map((t): [string, string] => [t.displayName, formatMoney(t.minorUnitsAmount)])]} />
                </div>
                <PayBar label={`Payer ${formatMoney(total)}`} busy={paying} disabled={page.state !== "ready"} error={payError} />
                <p className="text-[13.5px] leading-relaxed text-[#44604f] lg:text-center">
                  Renouvellement automatique le {longDate(renewal)}, au même prix. Tu annules quand tu veux dans Abonnement. En payant, tu acceptes les <Link href="/conditions" className="underline">conditions d&apos;utilisation</Link>.
                </p>
              </form>
            )}
            {setup?.testMode && page.state !== "error" && <TestModeBox><CopyTestCard /></TestModeBox>}
          </Step>

          <Ticks items={["Paiement chiffré par Stripe", "Ta carte n'est jamais gardée chez nous", "Annulable en tout temps"]} />
        </>
      )}
    </CheckoutFrame>
  );
}
