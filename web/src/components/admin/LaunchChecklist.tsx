"use client";

import { useEffect, useState } from "react";
import { shopAdminApi, type AdminShop, type ShopReadiness } from "@/lib/api";
import { isPlaceholder, SITE } from "@/lib/site";
import { ICONS, Ico } from "../app/ui";

const MISSING: Record<string, string> = {
  price: "prix", "trial-price": "vrai prix (prix d'essai en place)", format: "format", photo: "photo", sheet: "fiche affichée",
  ingredients: "ingrédients", directions: "mode d'emploi", warnings: "mises en garde",
};
const filled = (...v: string[]) => !v.some(isPlaceholder);

/** Everything to settle before the shop sells for real: what the server knows, and the company's details kept in lib/site.ts. */
function shopItems(r: ShopReadiness) {
  return [
    { ok: r.shipping && !r.trialShipping, text: "Frais de livraison", how: r.trialShipping ? "Ce sont encore ceux d'essai." : "Plus bas, « Livraison »." },
    { ok: r.trialPrices === 0, text: "Aucun prix d'essai", how: `Il en reste ${r.trialPrices} : « Retirer les prix d'essai », puis les vrais prix.` },
    { ok: filled(SITE.legalName, SITE.address, SITE.email, SITE.phone), text: "Nom légal, adresse, téléphone et courriel", how: "À donner à Claude ou à ChatGPT, qui les inscrit sur le site." },
    { ok: filled(SITE.refundPolicy), text: "Politique de remboursement", how: "Une phrase, affichée dans les conditions." },
    { ok: filled(SITE.deliveryPolicy), text: "Délai de livraison, transporteur et retours", how: "Une phrase, affichée dans les conditions." },
    { ok: r.taxes, text: "TPS et TVQ calculées", how: "Inscription aux taxes, réglage dans Stripe, puis Stripe__AutomaticTax=true dans Railway." },
    { ok: r.buyerEmails, text: "Confirmation par courriel à l'acheteur", how: "Quand le domaine sera prêt (Resend)." },
    { ok: r.teamEmail, text: "Courriel à l'équipe pour chaque commande", how: "Shop__OrdersEmail dans Railway. Sinon, regarde Admin › Commandes." },
    { ok: r.stripeLive && r.webhook, text: "Stripe en mode réel", how: "En dernier, quand tout le reste est coché." },
  ];
}

export function LaunchChecklist({ shop }: { shop: AdminShop }) {
  const [r, setR] = useState<ShopReadiness | null>(null);
  // Read again whenever the shop changes.
  useEffect(() => { shopAdminApi.readiness().then(setR).catch(() => setR(null)); }, [shop]);
  if (!r) return null;
  const items = shopItems(r);
  const ready = r.products.filter((p) => p.missing.length === 0).length;
  const left = items.filter((i) => !i.ok).length + r.products.length - ready;
  const noNpn = r.products.filter((p) => !p.npn);
  return (
    <details className="group mb-4 rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
      <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 sm:px-6 [&::-webkit-details-marker]:hidden">
        <h2 className="flex-1 font-display text-lg font-bold">Prêt pour le lancement</h2>
        <span className={`rounded-full px-3 py-1 text-[13px] font-bold ${left ? "bg-[#fdf1dc] text-[#5c3a0a]" : "bg-sprout text-spruce"}`}>{left ? `${left} à compléter` : "Tout est en place"}</span>
        <Ico d={ICONS.chevR} size={17} className="text-spruce/50 transition-transform group-open:rotate-90" />
      </summary>
      <div className="grid gap-6 border-t border-spruce/[0.07] px-5 py-4 sm:px-6 lg:grid-cols-2">
        <section aria-labelledby="pret-boutique">
          <h3 id="pret-boutique" className="font-bold">La boutique</h3>
          <ul className="mt-2 space-y-2.5 text-sm">
            {items.map((i) => (
              <li key={i.text} className="flex gap-2.5">
                <Mark ok={i.ok} />
                <span><span className={i.ok ? "text-spruce/70" : "font-semibold"}>{i.text}<span className="sr-only">{i.ok ? " : fait" : " : à faire"}</span></span>{!i.ok && <span className="block text-[13px] text-spruce/70">{i.how}</span>}</span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="pret-produits">
          <h3 id="pret-produits" className="font-bold">Les produits en vente · {ready} sur {r.products.length} complet{ready > 1 ? "s" : ""}</h3>
          <ul className="mt-2 space-y-2.5 text-sm">
            {r.products.map((p) => (
              <li key={p.id} className="flex gap-2.5">
                <Mark ok={p.missing.length === 0} />
                <span><span className={p.missing.length ? "font-semibold" : "text-spruce/70"}>{p.name}</span>
                  <span className="block text-[13px] text-spruce/70">{p.missing.length ? `Il manque : ${p.missing.map((m) => MISSING[m] ?? m).join(", ")}.` : "Complet."}</span></span>
              </li>
            ))}
          </ul>
          {noNpn.length > 0 && (
            <p className="mt-4 rounded-2xl bg-[#e3f0fa] px-4 py-3 text-[13px] text-[#143a5c]"><strong>Sans NPN : {noNpn.map((p) => p.name).join(", ")}.</strong> Au Canada, un produit de santé naturel ne se vend pas sans ce numéro de Santé Canada, écrit sur l&apos;étiquette. Un aliment n&apos;en a pas : vérifie auprès du fournisseur.</p>
          )}
        </section>
        <p className="text-[13px] text-spruce/70 lg:col-span-2">Cette liste ne remplace pas la relecture des conditions par un avocat.</p>
      </div>
    </details>
  );
}

function Mark({ ok }: { ok: boolean }) {
  return ok
    ? <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sprout text-leaf-dark"><Ico d={ICONS.check} size={13} /></span>
    : <span aria-hidden className="mt-0.5 h-5 w-5 shrink-0 rounded-full border-2 border-[#d9a441]" />;
}
