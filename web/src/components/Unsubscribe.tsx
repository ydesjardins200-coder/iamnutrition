"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

/**
 * Stops the reminder emails (a payment or an order left unfinished) with the link of one of them. A button, not the
 * opening of the page: mail scanners open links, and must not unsubscribe anyone. Account emails are not concerned.
 */
export function Unsubscribe() {
  const token = useSearchParams().get("jeton");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const title = "font-display text-[1.9rem] font-bold leading-[1.1] sm:text-[2.3rem]";
  const cta = "mt-7 inline-flex min-h-[52px] items-center justify-center rounded-full bg-leaf-dark px-7 text-base font-semibold text-white transition hover:bg-spruce disabled:opacity-60";

  if (!token) return (
    <>
      <h1 className={title}>Ce lien est incomplet</h1>
      <p className="mt-3 text-lg text-[#33503f]">Ouvre le lien « Ne plus recevoir ces rappels » au bas d&apos;un de nos courriels, ou change ce réglage dans ton compte.</p>
      <Link href="/app/compte" className={cta}>Ouvrir mon compte</Link>
    </>
  );
  if (state === "done") return (
    <>
      <h1 className={title}>C&apos;est fait</h1>
      <p role="status" className="mt-3 text-lg text-[#33503f]">Tu ne recevras plus de rappels par courriel. Les courriels de ton compte (mot de passe, reçus) continuent. Tu peux changer d&apos;idée dans ton compte.</p>
      <Link href="/" className={cta}>Retour à l&apos;accueil</Link>
    </>
  );

  async function stop() {
    setState("busy");
    try { await api.unsubscribeReminders(token!); setState("done"); }
    catch { setState("error"); }
  }
  return (
    <>
      <h1 className={title}>Ne plus recevoir de rappels?</h1>
      <p className="mt-3 text-lg text-[#33503f]">Ce sont les courriels qui te rappellent un paiement ou une commande laissés en route. Les courriels de ton compte (mot de passe, reçus) ne changent pas.</p>
      {state === "error" && <p role="alert" className="mt-4 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">Ça n&apos;a pas fonctionné. Réessaie dans un instant.</p>}
      <button type="button" onClick={stop} disabled={state === "busy"} className={cta}>{state === "busy" ? "Un instant…" : "Arrêter les rappels"}</button>
    </>
  );
}
