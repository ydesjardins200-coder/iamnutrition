"use client";

import { useCheckout } from "@/lib/useCheckout";
import Link from "next/link";
import { FREE_FEATURES, PREMIUM_LIST } from "@/lib/content";
import { PLANS } from "@/lib/format";
import { IconCheck } from "./Icons";

/** Short list, identical on the 3 paid cards: what is available today (lib/content.ts), the rest is listed below as upcoming. */
const PAID_SHORT = ["Tout le plan Gratuit", ...PREMIUM_LIST.filter((p) => !p.soon).map((p) => p.label)];

/** The 3 Premium plans. "Choisir" opens Stripe Checkout (or sign-up if not logged in). */
export function PlanCards({ withFree = false, glass = false }: { withFree?: boolean; glass?: boolean }) {
  const { busy, error, choose } = useCheckout();

  return (
    <div>
      <div className={`grid gap-4 ${withFree ? "sm:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
        {withFree && (
          <div className={`flex flex-col gap-4 rounded-[26px] p-6 ${glass ? "plan-glass plan-lift" : "border border-line bg-surface"}`}>
            <span className="font-display text-lg font-bold">Gratuit</span>
            {glass && <div className="-mt-2 font-display text-4xl font-extrabold tracking-tight">0 $</div>}
            <ul className="flex flex-col gap-2 text-sm">
              {FREE_FEATURES.map((f) => <li key={f} className="flex gap-2"><IconCheck className="mt-0.5 shrink-0 text-leaf" />{f}</li>)}
            </ul>
            <Link href="/inscription" className="btn-primary mt-auto min-h-11 whitespace-nowrap">{glass ? "Commencer gratuitement" : "Commencer"}</Link>
          </div>
        )}
        {PLANS.map((p) => {
          const best = Boolean(p.badge);
          return (
            <div key={p.id} className={`relative flex flex-col gap-5 ${glass ? "rounded-[26px]" : "rounded-3xl"} p-6 ${best
              ? `bg-spruce text-white ${glass ? "plan-best plan-lift" : ""}`
              : glass ? "plan-glass plan-lift" : "border border-line bg-surface"}`}>
              <div className="flex items-center justify-between">
                <span className={`font-display text-lg font-bold ${best ? "text-[#d6ebc4]" : ""}`}>{p.label}</span>
                {best && <span className="rounded-full bg-citrus px-2.5 py-0.5 text-xs font-bold text-spruce">{p.badge}</span>}
              </div>
              <div>
                <div className={`font-display font-extrabold tracking-tight ${withFree ? "text-4xl" : "text-5xl"}`}>{p.price}</div>
                <div className={`mt-1 text-sm ${best ? "text-[#c9e3b8]" : glass ? "text-spruce/70" : "text-muted"}`}>soit {p.perMonth}, taxes en sus</div>
              </div>
              {glass && (
                <ul className="flex flex-col gap-2 text-sm">
                  {PAID_SHORT.map((f) => (
                    <li key={f} className="flex gap-2"><IconCheck className={`mt-0.5 shrink-0 ${best ? "text-[#9fdc76]" : "text-leaf"}`} /><span className={best ? "text-white/90" : ""}>{f}</span></li>
                  ))}
                </ul>
              )}
              <button className={`${best ? "btn-light" : glass ? "btn-ghost border-white bg-white/85 shadow-sm" : "btn-ghost"} mt-auto min-h-12`} disabled={busy !== null} onClick={() => choose(p.id)}>
                {busy === p.id ? "Ouverture du paiement…" : `Choisir ${p.label}`}
              </button>
            </div>
          );
        })}
      </div>
      {error && <div className="error mx-auto mt-5 max-w-lg text-center" role="alert">{error}</div>}
    </div>
  );
}
