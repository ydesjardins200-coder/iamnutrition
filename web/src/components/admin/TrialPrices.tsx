"use client";

import { useEffect, useState } from "react";
import { shopAdminApi, type AdminShop, type ShopTrialPrices } from "@/lib/api";

/**
 * Invented prices, to try the cart and the payment before the real ones are known. Shown while Stripe is in test mode, and as long as
 * one of them is left, whatever the mode: none may still be there on launch day.
 */
export function TrialPrices({ shop, onChanged }: { shop: AdminShop; onChanged: () => Promise<unknown> }) {
  const [t, setT] = useState<ShopTrialPrices | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Read again whenever the shop changes: a real price typed over an invented one is no longer counted.
  useEffect(() => { shopAdminApi.trialPrices().then(setT).catch(() => setT(null)); }, [shop]);
  if (!t) return null;
  const on = t.count > 0 || t.shipping;
  const canAdd = t.allowed && shop.products.some((p) => p.priceCents === null);
  if (!on && !canAdd) return null;

  async function set(value: boolean) {
    setBusy(true); setError(null);
    try { setT(await shopAdminApi.setTrialPrices(value)); await onChanged(); }
    catch (e) { setError(e instanceof Error ? e.message : "Les prix d'essai n'ont pas changé."); }
    finally { setBusy(false); }
  }
  const what = [...(t.count ? [`${t.count} prix`] : []), ...(t.shipping ? ["la livraison"] : [])].join(" et ");
  return (
    <section aria-labelledby="prix-essai" className={`mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl px-4 py-3 text-sm ${on ? "bg-[#fbeae6] text-[#7a2415]" : "bg-white text-spruce ring-1 ring-spruce/[0.05]"}`}>
      <div className="min-w-[220px] flex-1">
        <h2 id="prix-essai" className="font-bold">{on ? "Prix d'essai en place" : "Prix d'essai"}</h2>
        <p>{on
          ? <>Inventés : {what}. {t.allowed ? "Ils sont visibles sur le site public." : "Stripe est en mode réel : le site affiche « Prix à venir » à leur place."} Retire-les avant le lancement; tes vrais prix ne bougent pas.</>
          : "Des prix inventés pour essayer le panier et la caisse. Seulement là où rien n'est inscrit, et ils se retirent d'un clic."}</p>
        {error && <p role="alert" className="mt-1 font-semibold">{error}</p>}
      </div>
      {on && <button type="button" disabled={busy} onClick={() => set(false)} className="min-h-11 rounded-full bg-[#a3321f] px-5 font-semibold text-white disabled:opacity-60">Retirer les prix d&apos;essai</button>}
      {canAdd && <button type="button" disabled={busy} onClick={() => set(true)} className="min-h-11 rounded-full border border-spruce/20 bg-white px-5 font-semibold text-spruce disabled:opacity-60">{on ? "Compléter" : "Mettre des prix d'essai"}</button>}
    </section>
  );
}
