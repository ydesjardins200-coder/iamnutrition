"use client";

import Link from "next/link";
import { useState } from "react";
import { Arrow } from "../marketing/Blocks";

/** Pro portal access request. POST /api/pro/access-requests (rate-limited, honeypot, consent required). */
const TYPES = [
  ["nutritionniste", "Nutritionniste ou diététiste"],
  ["kinesiologue", "Kinésiologue"],
  ["entraineur", "Entraîneur ou entraîneuse"],
  ["naturopathe", "Naturopathe"],
  ["autre", "Autre pratique"],
] as const;

type Errors = Partial<Record<"name" | "email" | "practiceType" | "consent" | "form", string>>;

export function ProAccessForm() {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [errors, setErrors] = useState<Errors>({});

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      name: String(f.get("name") ?? ""),
      email: String(f.get("email") ?? ""),
      practiceType: String(f.get("practiceType") ?? ""),
      consent: f.get("consent") === "on",
      website: String(f.get("website") ?? ""),
    };
    const local: Errors = {};
    if (body.name.trim().length < 2) local.name = "Indique ton nom.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) local.email = "Indique un courriel valide.";
    if (!body.practiceType) local.practiceType = "Choisis ton type de pratique.";
    if (!body.consent) local.consent = "Ton consentement est requis pour qu'on te contacte.";
    setErrors(local);
    if (Object.keys(local).length) {
      const first = (["name", "email", "practiceType", "consent"] as const).find((k) => local[k]);
      (e.currentTarget.elements.namedItem(first!) as HTMLElement | null)?.focus();
      return;
    }
    setState("busy");
    try {
      const r = await fetch("/api/pro/access-requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (r.status === 202) { setState("done"); return; }
      if (r.status === 400) {
        const p = await r.json().catch(() => null);
        const out: Errors = {};
        for (const [k, v] of Object.entries((p?.errors ?? {}) as Record<string, string[]>)) out[k as keyof Errors] = v[0];
        setErrors(Object.keys(out).length ? out : { form: "Vérifie les champs du formulaire." });
      } else if (r.status === 429) setErrors({ form: "Trop de tentatives. Réessaie dans quelques minutes." });
      else setErrors({ form: "L'envoi n'a pas fonctionné. Réessaie plus tard." });
    } catch {
      setErrors({ form: "L'envoi n'a pas fonctionné. Vérifie ta connexion et réessaie." });
    }
    setState("idle");
  }

  if (state === "done") {
    return (
      <div role="status" className="fx-rise rounded-[22px] bg-white/90 p-7 text-center text-spruce ring-1 ring-spruce/10">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-sprout text-leaf"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12 5 5L20 7" /></svg></span>
        <p className="mt-4 font-display text-2xl font-bold">Merci, c&apos;est noté.</p>
        <p className="mt-2 text-spruce/75">On vérifie ta demande et on t&apos;écrit dès que ton accès est activé.</p>
      </div>
    );
  }

  const field = "mt-1.5 block min-h-12 w-full rounded-2xl border bg-white px-4 text-base text-spruce outline-none transition focus:border-leaf focus:ring-2 focus:ring-leaf/30";
  const err = (k: keyof Errors) => errors[k] && <p id={`pa-${k}-err`} className="mt-1.5 text-sm font-medium text-[#b42318]">{errors[k]}</p>;
  const aria = (k: keyof Errors) => ({ "aria-invalid": errors[k] ? true : undefined, "aria-describedby": errors[k] ? `pa-${k}-err` : undefined });

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 text-left sm:grid-cols-2">
      <label className="block text-sm font-semibold text-spruce">Nom
        <input name="name" autoComplete="name" maxLength={100} className={`${field} ${errors.name ? "border-[#b42318]" : "border-spruce/15"}`} {...aria("name")} />
        {err("name")}
      </label>
      <label className="block text-sm font-semibold text-spruce">Courriel professionnel
        <input name="email" type="email" autoComplete="email" maxLength={256} className={`${field} ${errors.email ? "border-[#b42318]" : "border-spruce/15"}`} {...aria("email")} />
        {err("email")}
      </label>
      <label className="block text-sm font-semibold text-spruce sm:col-span-2">Type de pratique
        <select name="practiceType" defaultValue="" className={`${field} ${errors.practiceType ? "border-[#b42318]" : "border-spruce/15"}`} {...aria("practiceType")}>
          <option value="" disabled>Choisis</option>
          {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {err("practiceType")}
      </label>
      {/* Honeypot: hidden from people and screen readers. */}
      <div aria-hidden className="absolute left-[-9999px] h-px w-px overflow-hidden">
        <label>Site web<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="sm:col-span-2">
        <label className="flex items-start gap-3 text-sm text-spruce/85">
          <input name="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#3e8e41]" {...aria("consent")} />
          <span>J&apos;accepte qu&apos;I AM NUTRITION utilise ces renseignements pour me contacter au sujet du portail pro. Voir la <Link href="/confidentialite" className="underline">politique de confidentialité</Link>.</span>
        </label>
        {err("consent")}
      </div>
      {errors.form && <p role="alert" className="text-sm font-medium text-[#b42318] sm:col-span-2">{errors.form}</p>}
      <div className="sm:col-span-2">
        <button type="submit" disabled={state === "busy"} className="btn-primary min-h-12 w-full !px-6 text-base disabled:opacity-60 sm:w-auto">
          {state === "busy" ? "Envoi…" : <>Demander un accès pro <Arrow /></>}
        </button>
      </div>
    </form>
  );
}
