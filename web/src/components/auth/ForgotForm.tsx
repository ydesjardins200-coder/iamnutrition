"use client";

import Link from "next/link";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";

/** Asks for a reset link. Same message whether the account exists or not. */
export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) { e.currentTarget.reportValidity(); return; }
    setState("busy"); setError(null);
    try { await api.forgotPassword(email.trim()); setState("sent"); }
    catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? "Trop de demandes. Patiente quelques minutes, puis réessaie." : "Le service n'est pas disponible pour le moment. Réessaie dans quelques instants.");
      setState("idle");
    }
  }

  if (state === "sent") return (
    <div className="auth-in" role="status">
      <h1 className="font-display text-[2.4rem] font-bold leading-[1.05] tracking-[-0.03em] text-spruce sm:text-[2.9rem]">Vérifie tes courriels.</h1>
      <p className="mt-4 text-[17px] text-spruce/75">Si un compte existe pour <strong>{email.trim()}</strong>, tu vas recevoir un lien pour choisir un nouveau mot de passe. Il est valide pendant 2 heures.</p>
      <p className="mt-3 text-sm text-spruce/60">Rien reçu après quelques minutes? Regarde dans tes courriels indésirables, ou recommence.</p>
      <div className="mt-8 flex flex-col gap-3">
        <Link href="/connexion" className="flex min-h-[54px] items-center justify-center rounded-full bg-leaf-dark font-bold text-white transition hover:bg-spruce">Retour à la connexion</Link>
        <button type="button" onClick={() => setState("idle")} className="flex min-h-[54px] items-center justify-center rounded-full border border-[#c9d6c2] font-bold text-spruce transition hover:border-leaf">Recommencer</button>
      </div>
    </div>
  );

  return (
    <div className="auth-in">
      <h1 className="font-display text-[2.4rem] font-bold leading-[1.05] tracking-[-0.03em] text-spruce sm:text-[2.9rem]">Mot de passe oublié?</h1>
      <p className="mt-3 text-[17px] text-spruce/70">Entre l&apos;adresse courriel de ton compte : on t&apos;envoie un lien pour en choisir un nouveau.</p>
      <form onSubmit={submit} className="mt-8">
        <label htmlFor="email" className="mb-2 block text-sm font-bold text-spruce">Adresse courriel</label>
        <input id="email" type="email" autoComplete="email" inputMode="email" required placeholder="ton@courriel.com" value={email} onChange={(e) => setEmail(e.target.value)}
          className="h-[52px] w-full rounded-[14px] border border-[#d9e4dc] bg-white px-4 text-base text-spruce outline-none transition placeholder:text-spruce/40 focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
        {error && <p role="alert" className="mt-4 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
        <button type="submit" disabled={state === "busy"} className="mt-6 flex min-h-[54px] w-full items-center justify-center home-sheen rounded-full bg-leaf-dark text-[15px] font-bold text-white transition hover:bg-spruce disabled:opacity-70">
          {state === "busy" ? "Envoi…" : "M'envoyer le lien"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-spruce/70"><Link href="/connexion" className="inline-flex min-h-11 items-center font-bold text-[#17683a] hover:text-spruce">Retour à la connexion</Link></p>
    </div>
  );
}
