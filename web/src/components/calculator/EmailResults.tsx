"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { CalcInput } from "@/lib/calc";
import { track } from "@/lib/measure";

/**
 * "Send me my results": one email with the targets, for a visitor not ready to sign up. Offered only when the API
 * can send emails. The API computes the results again from the answers, sends one email and keeps nothing.
 * Shown on the dark card that closes the calculator's summary.
 */
export function EmailResults({ answers }: { answers: CalcInput }) {
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(""); // honeypot: people never see it
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  useEffect(() => { api.calcEmailAvailable().then((r) => setAvailable(r.available)).catch(() => {}); }, []);
  if (!available) return null;

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state === "busy") return;
    if (!e.currentTarget.checkValidity()) { e.currentTarget.reportValidity(); return; }
    if (!consent) { setError("Coche la case pour qu'on puisse t'écrire."); return; }
    setState("busy"); setError(null);
    try {
      await api.calcEmail(email.trim(), answers as unknown as Record<string, unknown>, website);
      setState("sent");
      track("calculator_email"); // the fact only
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? "Trop de demandes. Réessaie dans quelques minutes." : err instanceof ApiError && err.status < 500 ? err.message : "Le courriel n'a pas pu être envoyé. Réessaie dans un instant.");
      setState("idle");
    }
  }

  if (state === "sent") return <p role="status" className="mt-4 rounded-2xl bg-white/10 px-4 py-3 text-[15px] font-semibold">Ton bilan est en route vers {email.trim()}.</p>;
  if (!open) return <p className="mt-3"><button type="button" onClick={() => setOpen(true)} className="min-h-11 text-[15px] font-semibold text-sprout underline underline-offset-2 hover:text-white">Ou reçois ton bilan par courriel</button></p>;

  return (
    <form onSubmit={send} noValidate={false} className="mt-4 max-w-md rounded-2xl bg-white/[0.08] p-4">
      <label htmlFor={`${id}-courriel`} className="text-sm font-semibold">Ton courriel</label>
      <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
        <input id={`${id}-courriel`} type="email" required autoComplete="email" inputMode="email" placeholder="ton@courriel.com" value={email} onChange={(e) => setEmail(e.target.value)}
          className="min-h-12 w-full min-w-0 flex-1 rounded-xl border border-white/25 bg-white px-4 text-base text-spruce outline-none placeholder:text-spruce/45 focus:ring-4 focus:ring-[#9fdc76]/40" />
        <button type="submit" disabled={state === "busy"} className="min-h-12 shrink-0 rounded-full bg-[#9fdc76] px-5 text-[15px] font-bold text-spruce transition hover:bg-[#b6e59e] disabled:opacity-60">{state === "busy" ? "Envoi…" : "Envoyer"}</button>
      </div>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden value={website} onChange={(e) => setWebsite(e.target.value)} className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      <label className="mt-3 flex items-start gap-2.5 text-[13.5px] leading-snug text-sprout/90">
        <input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); setError(null); }} className="mt-0.5 h-5 w-5 shrink-0 accent-[#9fdc76]" />
        <span>J&apos;accepte de recevoir mon bilan à cette adresse. Un seul courriel : l&apos;adresse et mes réponses ne sont pas gardées. <Link href="/confidentialite" className="underline">Confidentialité</Link></span>
      </label>
      {error && <p role="alert" className="mt-2 rounded-xl bg-[#fbeceb] px-3 py-2 text-sm text-[#8a2a20]">{error}</p>}
    </form>
  );
}
