"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError, type Plan } from "@/lib/api";
import Link from "next/link";
import { FREE_FEATURES } from "@/lib/content";
import { PLANS } from "@/lib/format";
import { IconCheck } from "./Icons";

/** The 3 Premium plans. "Choisir" opens Stripe Checkout (or sign-up if not logged in). */
export function PlanCards({ withFree = false, glass = false }: { withFree?: boolean; glass?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(plan: Plan) {
    setBusy(plan); setError(null);
    try {
      window.location.href = (await api.checkout(plan)).url;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { router.push(`/inscription?suivant=${encodeURIComponent("/tarifs")}`); return; }
      if (err instanceof ApiError && err.status === 409) { router.push("/app/abonnement"); return; }
      setError(err instanceof ApiError && err.status >= 500
        ? "Le paiement n'est pas disponible pour le moment. Réessaie dans quelques minutes."
        : err instanceof Error ? err.message : "Le paiement n'est pas disponible pour le moment.");
      setBusy(null);
    }
  }

  return (
    <div>
      <div className={`grid gap-4 ${withFree ? "sm:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
        {withFree && (
          <div className={`flex flex-col gap-4 rounded-3xl p-6 ${glass ? "plan-lift border border-white bg-white/90 shadow-[0_24px_50px_-30px_rgba(18,55,42,.45)] backdrop-blur-md" : "border border-line bg-surface"}`}>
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
            <div key={p.id} className={`relative flex flex-col gap-5 rounded-3xl p-6 ${best
              ? `bg-spruce text-white ${glass ? "plan-lift shadow-[0_30px_60px_-28px_rgba(18,55,42,.7)] ring-1 ring-leaf/40 xl:-translate-y-2" : ""}`
              : glass ? "plan-lift border border-white/80 bg-white/55 shadow-[0_24px_50px_-32px_rgba(18,55,42,.4)] backdrop-blur-md" : "border border-line bg-surface"}`}>
              <div className="flex items-center justify-between">
                <span className={`font-display text-lg font-bold ${best ? "text-sprout" : ""}`}>{p.label}</span>
                {best && <span className="rounded-full bg-citrus px-2.5 py-0.5 text-xs font-bold text-spruce">{p.badge}</span>}
              </div>
              <div>
                <div className={`font-display font-extrabold tracking-tight ${withFree ? "text-4xl" : "text-5xl"}`}>{p.price}</div>
                <div className={`mt-1 text-sm ${best ? "text-sprout/80" : "text-muted"}`}>soit {p.perMonth}, taxes en sus</div>
              </div>
              <button className={`${best ? "btn-light" : glass ? "btn-ghost bg-white/70" : "btn-ghost"} mt-auto min-h-11`} disabled={busy !== null} onClick={() => choose(p.id)}>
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
