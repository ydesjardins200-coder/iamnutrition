import type { Metadata } from "next";
import { Suspense } from "react";
import { Faq } from "@/components/Faq";
import { IconCheck } from "@/components/Icons";
import { PageHeader } from "@/components/PageHeader";
import { PlanCards } from "@/components/PlanCards";
import { CancelNotice } from "./CancelNotice";
import { FAQ, FREE_FEATURES, PREMIUM_FEATURES } from "@/lib/content";

export const metadata: Metadata = {
  title: "Tarifs",
  description: "Gratuit pour commencer. Premium à 9,99 $ par mois, 49,99 $ pour 6 mois ou 79,99 $ pour 12 mois.",
};

export default function PricingPage() {
  return (
    <>
      <PageHeader title="Gratuit pour commencer. Premium quand tu es prêt." lead="Un seul abonnement Premium, trois durées. Annulable en tout temps.">
        <Suspense><CancelNotice /></Suspense>
      </PageHeader>

      <section className="container-site"><PlanCards /></section>

      <section className="container-site mt-20">
        <h2 className="text-3xl font-bold">Ce que chaque formule comprend</h2>
        <div className="mt-8 overflow-hidden rounded-[28px] border border-line bg-surface">
          <table className="w-full text-left text-sm sm:text-base">
            <caption className="sr-only">Comparaison gratuit et Premium</caption>
            <thead>
              <tr className="border-b border-line font-display text-lg">
                <th scope="col" className="p-3 font-bold sm:p-5">Fonction</th>
                <th scope="col" className="w-20 p-3 text-center font-bold sm:w-28 sm:p-5">Gratuit</th>
                <th scope="col" className="w-24 bg-sprout-2 p-3 text-center font-bold sm:w-28 sm:p-5">Premium</th>
              </tr>
            </thead>
            <tbody>
              {[...FREE_FEATURES.map((f) => [f, true] as const), ...PREMIUM_FEATURES.map((f) => [f, false] as const)].map(([f, free]) => (
                <tr key={f} className="border-b border-line last:border-0">
                  <th scope="row" className="p-3 text-[0.95rem] font-normal sm:p-5">{f}</th>
                  <td className="p-3 text-center sm:p-5">{free ? <IconCheck className="inline text-leaf" /> : <span className="text-muted" aria-label="Non inclus">–</span>}</td>
                  <td className="bg-sprout-2 p-3 text-center sm:p-5"><IconCheck className="inline text-leaf" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-sm text-muted">Prix en dollars canadiens. TPS et TVQ en sus. Le renouvellement est automatique à la fin de chaque période.</p>
      </section>

      <section className="container-site mt-20 grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <h2 className="text-3xl font-bold">Questions sur l&apos;abonnement</h2>
        <Faq items={FAQ.filter((f) => /gratuit|annuler|données/i.test(f.q))} />
      </section>
    </>
  );
}
