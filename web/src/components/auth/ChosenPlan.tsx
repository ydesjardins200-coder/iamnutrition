import Link from "next/link";
import { PLANS } from "@/lib/format";

type Chosen = (typeof PLANS)[number];

/**
 * The Premium plan a visitor picked before being asked to sign up or log in: it travels in the return address
 * (suivant=/app/abonnement/paiement?forfait=…), so the account page can say what comes next and lead to the payment.
 */
export function chosenPlan(next: string): Chosen | null {
  const [path, query = ""] = next.split("?");
  if (path !== "/app/abonnement/paiement") return null;
  const id = new URLSearchParams(query).get("forfait");
  return PLANS.find((p) => p.id === id) ?? null;
}

/** The reminder of that choice, on top of the form: what was picked, its price, and that the payment is the next step. */
export function ChosenPlan({ plan, step }: { plan: Chosen; step: string }) {
  return (
    <section aria-label="Ton choix" className="mt-6 rounded-[18px] border border-[#c9d6c2] bg-sprout-2 p-4">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-spruce text-[#d6ebc4]">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m12 3 2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5Z" /></svg>
        </span>
        <p className="min-w-0 flex-1">
          <span className="block font-display text-[1.05rem] font-bold leading-tight text-spruce">Premium · {plan.label}</span>
          <span className="block text-sm text-[#33503f]">{plan.price}{plan.months > 1 && `, soit ${plan.perMonth}`} · taxes en sus</span>
        </p>
        <Link href={`/tarifs?forfait=${plan.id}#forfaits`} className="inline-flex min-h-11 items-center text-sm font-bold text-[#17683a] hover:text-spruce">Changer</Link>
      </div>
      <p className="mt-3 border-t border-[#c9d6c2] pt-3 text-sm text-[#33503f]">{step}</p>
    </section>
  );
}
