"use client";

import { useCallback, useEffect, useState } from "react";
import { ErrorNote, Ico, Spinner } from "@/components/app/ui";
import { adminApi, type MemberBilling as Billing, type MemberPayment } from "@/lib/api";

const money = new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD" });
const fmt = (cents: number) => money.format(cents / 100);
const day = (s: string) => new Date(s).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" });
const INVOICE: Record<string, string> = { paid: "Payée", open: "À payer", void: "Annulée", uncollectible: "Irrécouvrable", draft: "Brouillon" };
const input = "mt-1.5 block h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf";
const LINK = "M7 17 17 7M8 7h9v9";

function toCents(s: string): number | undefined {
  const t = s.trim().replace(/\s|\$/g, "").replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : undefined;
}
function paymentState(p: MemberPayment): string {
  if (p.status !== "succeeded") return p.status === "failed" ? "Échoué" : "En attente";
  if (p.refundedCents >= p.amountCents) return "Remboursé";
  return p.refundedCents > 0 ? `Remboursé en partie (${fmt(p.refundedCents)})` : "Payé";
}

/**
 * Billing of one member: payments (refund in full or in part), invoices, cancel or resume the subscription.
 * Every action asks for a reason (kept in the action log) and a second click. The money moves in Stripe.
 */
export function MemberBilling({ memberId, subscription, onChanged }: {
  memberId: string; subscription: { status: string; cancelAtPeriodEnd: boolean } | null; onChanged: () => Promise<unknown>;
}) {
  const [b, setB] = useState<Billing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null); // payment id being refunded, or "cancel"
  const load = useCallback(() => adminApi.billing(memberId).then(setB).catch((e) => setError(e instanceof Error ? e.message : "Impossible de charger la facturation.")), [memberId]);
  useEffect(() => { load(); }, [load]);
  const done = async (text: string) => { setOpen(null); setError(null); setNote(text); await Promise.all([load(), onChanged()]); };
  const running = subscription !== null && subscription.status !== "canceled" && subscription.status !== "none";

  return (
    <section aria-labelledby="facturation" className="mt-4 rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
      <h2 id="facturation" className="font-display text-lg font-bold">Facturation</h2>
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      {note && <p role="status" className="mt-3 rounded-xl bg-sprout px-4 py-3 text-sm font-semibold text-[#235c26]">{note}</p>}
      {!b ? (!error && <Spinner />) : !b.configured ? (
        <p className="mt-2 text-sm text-spruce/70">Stripe n&apos;est pas encore configuré (clés sur Railway) : les paiements apparaîtront ici ensuite.</p>
      ) : !b.hasCustomer ? (
        <p className="mt-2 text-sm text-spruce/70">Ce membre n&apos;a jamais payé d&apos;abonnement. Les achats de la boutique se voient dans Stripe.</p>
      ) : (
        <>
          {running && (
            <div className="mt-3 rounded-2xl bg-spruce/[0.03] p-4">
              {subscription!.cancelAtPeriodEnd ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm">L&apos;abonnement se termine à la fin de la période payée.</p>
                  <Confirm label="Reprendre l'abonnement" confirm="Oui, reprendre" onGo={async () => { await adminApi.resumeSubscription(memberId); await done("L'abonnement continue : l'annulation est retirée."); }} onError={setError} />
                </div>
              ) : open === "cancel" ? (
                <CancelForm onCancel={() => setOpen(null)} onGo={async (now, reason) => { await adminApi.cancelSubscription(memberId, now, reason); await done(now ? "Abonnement terminé tout de suite." : "L'abonnement se terminera à la fin de la période payée."); }} />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm">L&apos;abonnement est en cours.</p>
                  <button type="button" onClick={() => { setOpen("cancel"); setNote(null); }} className="min-h-10 rounded-full border border-[#a3321f]/30 px-4 text-sm font-semibold text-[#a3321f] hover:bg-[#fbeae6]">Annuler l&apos;abonnement</button>
                </div>
              )}
            </div>
          )}

          <h3 className="mt-5 text-sm font-bold uppercase tracking-[0.08em] text-spruce/70">Paiements</h3>
          {b.payments.length === 0 ? <p className="mt-2 text-sm text-spruce/70">Aucun paiement.</p> : (
            <ul className="mt-1 divide-y divide-spruce/[0.07]">
              {b.payments.map((p) => {
                const left = p.status === "succeeded" ? p.amountCents - p.refundedCents : 0;
                return (
                  <li key={p.id} className="py-3">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <span className="w-40 text-[15px] tabular-nums">{day(p.at)}</span>
                      <span className="w-24 font-semibold tabular-nums">{fmt(p.amountCents)}</span>
                      <span className="min-w-0 flex-1 text-sm text-spruce/70">{paymentState(p)}</span>
                      {p.receiptUrl && <a href={p.receiptUrl} target="_blank" rel="noopener" className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-leaf">Reçu<Ico d={LINK} size={13} /></a>}
                      {left > 0 && open !== p.id && <button type="button" onClick={() => { setOpen(p.id); setNote(null); }} className="min-h-9 rounded-full border border-spruce/12 px-3 text-sm font-semibold">Rembourser</button>}
                    </div>
                    {open === p.id && (
                      <RefundForm left={left} canCancel={running} onCancel={() => setOpen(null)}
                        onGo={async (amountCents, reason, cancelNow, requestId) => {
                          const { warning } = await adminApi.refund(memberId, { paymentId: p.id, amountCents, reason, cancelNow, requestId });
                          await done(`Remboursement de ${fmt(amountCents ?? left)} envoyé. Le membre le verra sur sa carte dans 5 à 10 jours ouvrables.`);
                          // The refund went through, what was asked with it did not: said apart, once the form is closed.
                          if (warning) setError(warning);
                        }} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {b.invoices.length > 0 && (
            <>
              <h3 className="mt-5 text-sm font-bold uppercase tracking-[0.08em] text-spruce/70">Factures</h3>
              <ul className="mt-1 divide-y divide-spruce/[0.07]">
                {b.invoices.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-[15px]">
                    <span className="w-40 tabular-nums">{day(i.at)}</span>
                    <span className="w-24 font-semibold tabular-nums">{fmt(i.totalCents)}</span>
                    <span className="min-w-0 flex-1 text-sm text-spruce/70">{i.number ?? "Sans numéro"} · {INVOICE[i.status] ?? i.status}</span>
                    {i.url && <a href={i.url} target="_blank" rel="noopener" className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-leaf">Voir la facture<Ico d={LINK} size={13} /></a>}
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-4 text-[13px] text-spruce/60">Changer de forfait ou de prix : dans Stripe. Un prix Stripe ne se modifie pas, il se remplace.</p>
        </>
      )}
    </section>
  );
}

/** A button that asks once more before acting. */
function Confirm({ label, confirm, onGo, onError }: { label: string; confirm: string; onGo: () => Promise<void>; onError: (e: string) => void }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  if (step === "idle") return <button type="button" onClick={() => setStep("confirm")} className="min-h-10 rounded-full border border-spruce/15 bg-white px-4 text-sm font-semibold">{label}</button>;
  return (
    <span className="flex items-center gap-2">
      <button type="button" disabled={step === "busy"} onClick={async () => { setStep("busy"); try { await onGo(); } catch (e) { onError(e instanceof Error ? e.message : "L'action n'a pas fonctionné."); setStep("idle"); } }} className="btn-primary min-h-10 !px-4 disabled:opacity-50">{step === "busy" ? "…" : confirm}</button>
      <button type="button" disabled={step === "busy"} onClick={() => setStep("idle")} className="min-h-10 rounded-full px-3 text-sm font-semibold text-spruce/70">Annuler</button>
    </span>
  );
}

function RefundForm({ left, canCancel, onGo, onCancel }: {
  left: number; canCancel: boolean; onCancel: () => void;
  onGo: (amountCents: number | null, reason: string, cancelNow: boolean, requestId: string) => Promise<void>;
}) {
  const [amount, setAmount] = useState((left / 100).toFixed(2).replace(".", ","));
  const [reason, setReason] = useState("");
  const [cancelNow, setCancelNow] = useState(canCancel);
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);
  // One id per opened form: a second click or a retry of the same refund is counted once by Stripe.
  const [requestId] = useState(() => crypto.randomUUID());
  const cents = toCents(amount);
  const valid = cents !== undefined && cents > 0 && cents <= left && reason.trim().length >= 5;
  async function go() {
    setStep("busy"); setError(null);
    try { await onGo(cents === left ? null : cents!, reason.trim(), cancelNow, requestId); }
    catch (e) { setError(e instanceof Error ? e.message : "Le remboursement n'a pas fonctionné."); setStep("idle"); }
  }
  return (
    <div className="mt-3 space-y-3 rounded-2xl bg-spruce/[0.03] p-4">
      <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
        <label className="text-sm font-bold">Montant ($)<input value={amount} inputMode="decimal" onChange={(e) => { setAmount(e.target.value); setStep("idle"); }} className={`${input} tabular-nums`} />
          <span className="mt-1 block text-[12px] font-normal text-spruce/60">Au plus {fmt(left)}</span></label>
        <label className="text-sm font-bold">Raison <span className="font-normal text-spruce/55">(gardée au journal des actions)</span>
          <input value={reason} maxLength={200} onChange={(e) => { setReason(e.target.value); setStep("idle"); }} placeholder="Ex. : double paiement signalé par le membre" className={input} /></label>
      </div>
      {canCancel && (
        <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold">
          <input type="checkbox" checked={cancelNow} onChange={(e) => { setCancelNow(e.target.checked); setStep("idle"); }} className="mt-0.5 h-5 w-5 accent-[#3e8e41]" />
          <span>Terminer aussi l&apos;abonnement tout de suite<span className="block text-[13px] font-normal text-spruce/60">Sinon le membre garde Premium et sera facturé au prochain renouvellement.</span></span>
        </label>
      )}
      {error && <p role="alert" className="rounded-xl bg-[#fbeae6] px-3 py-2 text-[13px] text-[#7a2415]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {step === "idle"
          ? <button type="button" disabled={!valid} onClick={() => setStep("confirm")} className="btn-primary min-h-11 !px-5 disabled:opacity-40">Rembourser {cents !== undefined && cents > 0 && cents <= left ? fmt(cents) : ""}</button>
          : <button type="button" disabled={step === "busy"} onClick={go} className="min-h-11 rounded-full bg-[#a3321f] px-5 font-semibold text-white disabled:opacity-50">{step === "busy" ? "Remboursement…" : `Oui, rembourser ${fmt(cents!)}${cancelNow && canCancel ? " et terminer l'abonnement" : ""}`}</button>}
        <button type="button" disabled={step === "busy"} onClick={onCancel} className="min-h-11 rounded-full px-3 text-sm font-semibold text-spruce/70">Annuler</button>
        <span className="text-[13px] text-spruce/60">Un remboursement ne peut pas être défait.</span>
      </div>
    </div>
  );
}

function CancelForm({ onGo, onCancel }: { onGo: (now: boolean, reason: string) => Promise<void>; onCancel: () => void }) {
  const [now, setNow] = useState(false);
  const [reason, setReason] = useState("");
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setStep("busy"); setError(null);
    try { await onGo(now, reason.trim()); }
    catch (e) { setError(e instanceof Error ? e.message : "L'annulation n'a pas fonctionné."); setStep("idle"); }
  }
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Quand terminer l'abonnement" className="grid gap-2 sm:grid-cols-2">
        {([[false, "À la fin de la période payée", "Le membre garde Premium jusque-là. Recommandé."], [true, "Tout de suite", "Premium s'arrête maintenant, sans remboursement."]] as const).map(([v, l, sub]) => (
          <button key={l} type="button" role="radio" aria-checked={now === v} onClick={() => { setNow(v); setStep("idle"); }}
            className={`rounded-2xl border p-3 text-left ${now === v ? "border-leaf bg-white ring-1 ring-leaf" : "border-spruce/12 bg-white"}`}>
            <span className="block text-sm font-bold">{l}</span><span className="block text-[13px] text-spruce/70">{sub}</span>
          </button>
        ))}
      </div>
      <label className="block text-sm font-bold">Raison <span className="font-normal text-spruce/55">(gardée au journal des actions)</span>
        <input value={reason} maxLength={200} onChange={(e) => { setReason(e.target.value); setStep("idle"); }} placeholder="Ex. : demande du membre par courriel" className={input} /></label>
      {error && <p role="alert" className="rounded-xl bg-[#fbeae6] px-3 py-2 text-[13px] text-[#7a2415]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {step === "idle"
          ? <button type="button" disabled={reason.trim().length < 5} onClick={() => setStep("confirm")} className="btn-primary min-h-11 !px-5 disabled:opacity-40">Annuler l&apos;abonnement</button>
          : <button type="button" disabled={step === "busy"} onClick={go} className="min-h-11 rounded-full bg-[#a3321f] px-5 font-semibold text-white disabled:opacity-50">{step === "busy" ? "Annulation…" : now ? "Oui, terminer tout de suite" : "Oui, terminer à la fin de la période"}</button>}
        <button type="button" disabled={step === "busy"} onClick={onCancel} className="min-h-11 rounded-full px-3 text-sm font-semibold text-spruce/70">Fermer</button>
      </div>
    </div>
  );
}
