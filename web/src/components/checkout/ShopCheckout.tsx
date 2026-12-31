"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ErrorNote, Spinner } from "@/components/app/ui";
import { CopyTestCard, TestModeBox } from "@/components/billing/TestMode";
import { api, ApiError } from "@/lib/api";
import { item, trackCheckout } from "@/lib/measure";
import { cents, usePayPage } from "@/lib/payPage";
import { cartTotals, formatMoney, useShopCatalog } from "@/lib/shop";
import { pendingCheckout, type PendingCheckout } from "@/lib/shopCheckout";
import { stripeSetup } from "@/lib/stripeKey";
import { ConceptImage } from "@/components/shop/ConceptImage";
import { FALLBACK_JAR, hasConcept, type Product } from "@/lib/supplements";
import { BackLink, CardFields, CheckoutFrame, DeliveryFields, ExpressPay, FieldsLoading, LockIcon, Or, PayBar, Step, SummaryCard, TickIcon, Totals } from "./parts";

/** The product's photo (or a plain jar when none was uploaded), with the quantity on its corner. */
function Thumb({ p, qty }: { p: Product | undefined; qty: number }) {
  return (
    <span className="relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-sprout-2">
      {p?.imageUrl
        // eslint-disable-next-line @next/next/no-img-element -- photos uploaded in the admin (/api/images)
        ? <img src={p.imageUrl} alt="" className="h-[54px] w-auto max-w-[54px] object-contain" />
        : p && hasConcept(p) ? <ConceptImage p={p} className="rounded-2xl" />
        : p?.id === "proteine" ? <Image src={FALLBACK_JAR} alt="" sizes="64px" className="h-[54px] w-auto object-contain" />
        : <svg aria-hidden width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="text-leaf-dark"><rect x="7" y="3" width="10" height="3.5" rx="1" /><path d="M6.5 6.5h11l.5 2.5v9.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9Z" /><path d="M9 12.5h6M9 15.5h4" /></svg>}
      <span className="absolute -right-1.5 -top-1.5 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-spruce px-1 text-xs font-bold text-white"><span className="sr-only">Quantité : </span>{qty}</span>
    </span>
  );
}

/**
 * The shop's checkout on our own page (the public site or the app): wallet buttons first, then the email, the
 * delivery address and the card, in one column; the order and its total stay in sight. Stripe draws the address,
 * the card and the wallet buttons. back: where the cart lives; member: the page is in the member's app.
 */
export function ShopCheckout({ back, backLabel, home, homeLabel, member = false }: { back: string; backLabel: string; home: string; homeLabel: string; member?: boolean }) {
  const router = useRouter();
  const catalog = useShopCatalog();
  const [order, setOrder] = useState<PendingCheckout | null | undefined>(undefined);
  const [setup, setSetup] = useState<{ key: string | null; testMode: boolean } | null>(null);
  const [askEmail, setAskEmail] = useState<boolean | null>(null);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const emailBox = useRef<HTMLInputElement>(null);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  useEffect(() => { setOrder(pendingCheckout()); stripeSetup().then(setSetup); }, []);

  const page = usePayPage(setup?.key ?? null, order ? JSON.stringify(order.items) : null, async () => {
    // In the app (also when arriving from the site's checkout after logging in): Stripe comes back to the app.
    const r = await api.shopCheckout(order!.items, member ? "app" : order!.from, true);
    if (r.clientSecret) return r.clientSecret;
    // An API not yet updated answers with Stripe's hosted page: go there rather than fail.
    if (r.url) { window.location.href = r.url; return new Promise<string>(() => {}); }
    throw new Error("no client secret");
  }, (e) => (e instanceof ApiError && e.status === 409 ? "Les prix ont changé. Retourne à ton panier pour voir les prix à jour." : e instanceof ApiError && e.status < 500 ? e.message : null));

  // A member's session already carries their email (Stripe will not let it change); a visitor types theirs.
  const ready = page.state === "ready";
  const known = page.session?.email ?? null;
  useEffect(() => { if (ready && askEmail === null) setAskEmail(!known); }, [ready, known, askEmail]);

  // Measured once the payment fields are shown (only if the visitor accepted measurement).
  useEffect(() => {
    if (!ready || !order) return;
    trackCheckout(order.items.reduce((sum, i) => sum + i.unitPriceCents * i.qty, 0), order.items.map((i) => item(i.id, catalog.products.find((p) => p.id === i.id)?.name ?? i.id, i.unitPriceCents, i.qty)));
    // Once per order shown: the catalog only gives the names.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, order]);

  async function checkEmail(): Promise<boolean> {
    if (!askEmail || !page.actions) return true;
    const r = await page.actions.updateEmail(email.trim());
    setEmailError(r.type === "error" ? r.error.message || "Entre une adresse courriel valide." : null);
    return r.type !== "error";
  }

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!page.actions || paying) return;
    setPaying(true); setPayError(null);
    try {
      if (!(await checkEmail())) { setPaying(false); emailBox.current?.focus(); return; }
      const r = await page.actions.confirm();
      if (r.type === "error") { setPayError(r.error.message); setPaying(false); return; }
      // Stripe normally sends the browser to the return address itself.
      router.push(member ? "/app/produits?merci=1" : "/boutique/merci");
    } catch {
      setPayError("Le paiement n'a pas pu être envoyé. Vérifie ta connexion et réessaie.");
      setPaying(false);
    }
  }

  if (order === undefined || !setup) return <div className="min-h-dvh bg-paper"><Spinner /></div>;

  // The amounts are Stripe's as soon as its session answers; until then, the cart's own prices.
  const items = order?.items ?? [];
  const ours = cartTotals(items.map(({ id, qty }) => ({ id, qty })), catalog);
  const s = page.session;
  const subtotal = s ? cents(s.total.subtotal) : items.reduce((sum, i) => sum + i.unitPriceCents * i.qty, 0);
  const shipping = s ? cents(s.total.shippingRate) : ours.shippingCents;
  const total = s ? cents(s.total.total) : subtotal + (shipping ?? 0);
  const taxes = (s?.taxAmounts ?? []).filter((t) => !t.inclusive && t.minorUnitsAmount > 0);
  const shippingLabel = shipping === 0 ? "Livraison gratuite" : "Livraison standard";
  const shippingPrice = shipping === null ? "—" : shipping === 0 ? "Gratuite" : formatMoney(shipping);
  const freeFrom = catalog.freeShippingFromCents;
  const missing = freeFrom !== null && shipping !== 0 ? freeFrom - subtotal : 0;

  const count = items.reduce((sum, i) => sum + i.qty, 0);
  const summary = (
    <SummaryCard title="Ta commande" right={<Link href={back} className="inline-flex min-h-11 items-center text-[14.5px] font-semibold text-leaf-dark hover:text-spruce">Modifier le panier</Link>}>
      <p className="-mt-2 text-sm font-semibold">{count} article{count > 1 ? "s" : ""} · Prix en dollars canadiens</p>
      <ul className="flex flex-col gap-3.5">
        {items.map((i) => {
          const p = catalog.products.find((x) => x.id === i.id);
          return (
            <li key={i.id} className="flex items-center gap-3.5">
              <Thumb p={p} qty={i.qty} />
              <p className="min-w-0 flex-1 [overflow-wrap:anywhere]"><span className="block font-bold">{p?.name ?? i.id}</span>{p && <span className="block text-sm text-[#44604f]">{[p.brand, p.format].filter(Boolean).join(" · ")}</span>}
                <span className="block text-sm tabular-nums">{i.qty} × {formatMoney(i.unitPriceCents)}</span>
              </p>
              <span className="font-bold tabular-nums">{formatMoney(i.unitPriceCents * i.qty)}</span>
            </li>
          );
        })}
      </ul>
      {freeFrom !== null && missing > 0 && (
        <div className="flex flex-col gap-2 rounded-[14px] bg-sprout-2 px-3.5 py-3">
          <p className="text-[14.5px] font-semibold">Plus que {formatMoney(missing)} pour la livraison gratuite</p>
          <div aria-hidden className="h-2 rounded-full bg-surface"><div className="h-2 rounded-full bg-leaf-dark" style={{ width: `${Math.max(4, Math.min(100, Math.round((subtotal / freeFrom) * 100)))}%` }} /></div>
        </div>
      )}
      {shipping === 0 && <p className="flex items-center gap-2 rounded-[14px] bg-sprout-2 px-3.5 py-2.5 text-[14.5px] font-semibold"><TickIcon />Tu as la livraison gratuite</p>}
      {!ready && <p className="text-sm">Montant provisoire. Vérifie les frais et les taxes après avoir saisi ton adresse.</p>}
      <Totals label={ready ? "Total" : "Total provisoire"} total={formatMoney(total)}
        rows={[["Sous-total", formatMoney(subtotal)], [shippingLabel, shippingPrice], ...taxes.map((t): [string, string] => [t.displayName, formatMoney(t.minorUnitsAmount)])]} />
    </SummaryCard>
  );

  const stop = !order ? <>Ton panier est vide. <Link href={back} className="underline">{backLabel}</Link></>
    : !setup.key ? <>Le paiement en ligne n&apos;est pas encore disponible. <Link href={back} className="underline">{backLabel}</Link></>
    : page.state === "error" ? <>{page.message} <Link href={back} className="underline">{backLabel}</Link></> : null;

  return (
    <CheckoutFrame home={home} homeLabel={homeLabel} total={formatMoney(total)} summary={summary}
      aside={(
        <ul className="flex flex-col gap-3 rounded-[24px] border border-line bg-surface px-6 py-5 text-[15px]">
          <li className="flex items-center gap-3"><LockIcon size={20} className="shrink-0 text-leaf-dark" />Paiement chiffré par Stripe</li>
          <li className="flex items-center gap-3"><svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-leaf-dark"><path d="M4 6h16v12H4z" /><path d="m4 7 8 6 8-6" /></svg>Confirmation de commande par courriel</li>
          <li className="flex items-center gap-3"><svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-leaf-dark"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.9-1L3 20l1.1-4.6A8.4 8.4 0 1 1 21 11.5Z" /></svg><span>Une question? <Link href="/contact" className="font-semibold underline">Écris-nous</Link></span></li>
        </ul>
      )}>
      <BackLink href={back}>{backLabel}</BackLink>
      <h1 className="-mt-2 font-display text-[2rem] font-bold leading-[1.06] tracking-[-0.02em] sm:text-[2.75rem]">Caisse</h1>

      {stop ? <ErrorNote>{stop}</ErrorNote> : (
        <form onSubmit={pay} className="flex flex-col gap-5" noValidate>
          {ready && page.checkout && page.actions && (
            <ExpressPay card checkout={page.checkout} actions={page.actions} onError={setPayError}
              before={<h2 className="font-display text-[1.15rem] font-bold">Paiement express</h2>}
              under={<p className="text-[13.5px] text-[#44604f]">Ton adresse et ta carte viennent de ton téléphone : rien à taper.</p>}
              after={<Or>ou remplis le formulaire</Or>} />
          )}

          <Step n={1} id="etape-coordonnees" title="Tes coordonnées"
            right={!member && askEmail !== false && <Link href={`/connexion?suivant=${encodeURIComponent("/app/produits/caisse")}`} className="inline-flex min-h-11 items-center text-[14.5px] font-semibold text-leaf-dark hover:text-spruce">Déjà membre? Connecte-toi</Link>}>
            {askEmail === false ? (
              <p className="text-[#44604f]">Ta confirmation de commande ira à <strong className="break-all font-semibold text-spruce">{known}</strong>.</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="caisse-courriel" className="text-sm font-semibold">Courriel</label>
                <input ref={emailBox} id="caisse-courriel" type="email" inputMode="email" autoComplete="email" placeholder="ton@courriel.com" required
                  value={email} onChange={(e) => { setEmail(e.target.value); if (emailError) setEmailError(null); }} onBlur={() => { if (email.trim()) void checkEmail(); }}
                  aria-invalid={emailError ? true : undefined} aria-describedby={emailError ? "caisse-courriel-erreur" : "caisse-courriel-aide"}
                  className={`min-h-[52px] w-full rounded-[14px] border bg-surface px-4 text-base text-spruce outline-none placeholder:text-[#6b8274] focus:border-leaf-dark focus:ring-[3px] focus:ring-leaf/30 ${emailError ? "border-danger" : "border-[#b9c7b3]"}`} />
                {emailError
                  ? <p id="caisse-courriel-erreur" role="alert" className="text-[13.5px] font-semibold text-[#8a2a20]">{emailError}</p>
                  : <p id="caisse-courriel-aide" className="text-[13px] text-[#44604f]">Pour ta confirmation de commande. Pas de compte à créer.</p>}
              </div>
            )}
          </Step>

          <Step n={2} id="etape-livraison" title="Adresse de livraison">
            {ready && page.checkout ? <DeliveryFields checkout={page.checkout} /> : <FieldsLoading lines={3} />}
            <div className="flex items-center justify-between gap-3.5 rounded-2xl border-2 border-spruce bg-sprout-2 px-4 py-3.5">
              <span className="flex items-center gap-3">
                <span aria-hidden className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 border-spruce bg-surface"><span className="h-2.5 w-2.5 rounded-full bg-leaf-dark" /></span>
                <span><span className="block font-bold">{shippingLabel}</span><span className="block text-sm text-[#44604f]">Au Canada</span></span>
              </span>
              <span className="font-bold tabular-nums">{shippingPrice}</span>
            </div>
          </Step>

          <Step n={3} id="etape-paiement" title="Paiement">
            {ready && page.checkout ? <CardFields checkout={page.checkout} /> : <FieldsLoading />}
            <div className="rounded-[18px] border border-line p-4 lg:hidden">
              <Totals bare label={ready ? "Total" : "Total provisoire"} total={formatMoney(total)}
                rows={[["Sous-total", formatMoney(subtotal)], [shippingLabel, shippingPrice], ...taxes.map((t): [string, string] => [t.displayName, formatMoney(t.minorUnitsAmount)])]} />
            </div>
            <details className="rounded-2xl border border-line px-4 lg:hidden">
              <summary className="cursor-pointer py-3.5 font-semibold">Vérifier les articles ({count})</summary>
              <ul className="divide-y divide-line">
                {items.map(i => <li key={i.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{catalog.products.find(p => p.id === i.id)?.name ?? i.id}
                    <span className="block">{i.qty} × {formatMoney(i.unitPriceCents)}</span>
                  </span>
                  <strong className="shrink-0">{formatMoney(i.qty * i.unitPriceCents)}</strong>
                </li>)}
              </ul>
              <Link href={back} className="inline-flex min-h-11 items-center font-semibold underline">Modifier le panier</Link>
            </details>
            <PayBar label={`Payer ${formatMoney(total)}`} busy={paying} disabled={!ready} error={payError} />
            <p className="text-[13.5px] leading-relaxed text-[#44604f] lg:text-center">
              Un seul paiement, aucun abonnement.{member && " Ta carte sera gardée chez Stripe pour commander en un clic la prochaine fois."} En payant, tu acceptes les <Link href="/conditions" className="underline">conditions d&apos;utilisation</Link>.
            </p>
            {setup.testMode && <TestModeBox><CopyTestCard /></TestModeBox>}
          </Step>
        </form>
      )}
    </CheckoutFrame>
  );
}
