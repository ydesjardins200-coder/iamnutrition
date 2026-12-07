"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { takeNext } from "@/lib/carry";
import { safeNext } from "./LoginForm";
import { RULES } from "./RegisterForm";

/** New password from the emailed link (?courriel=…&code=…), then automatic sign-in. */
export function ResetForm() {
  const router = useRouter();
  const params = useSearchParams();
  const email = params.get("courriel") ?? "";
  const code = params.get("code") ?? "";
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rulesId = useId();
  const ok = RULES.every(([, t]) => t(password));

  if (!email || !code) return (
    <div className="auth-in">
      <h1 className="font-display text-[2.4rem] font-bold leading-[1.05] text-spruce">Lien incomplet</h1>
      <p className="mt-4 text-[17px] text-spruce/75">Ouvre le lien reçu par courriel en entier, ou demande un nouveau lien.</p>
      <Link href="/mot-de-passe-oublie" className="mt-8 flex min-h-[54px] items-center justify-center rounded-full bg-leaf-dark font-bold text-white transition hover:bg-spruce">Demander un nouveau lien</Link>
    </div>
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!ok || busy) return;
    setBusy(true); setError(null);
    try {
      await api.resetPassword(email, code, password);
      await api.login(email, password).catch(() => {});
      // Back to what was under way when the password was forgotten (a payment, the checkout), else the app.
      router.replace(safeNext(takeNext()) ?? "/app");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 429 ? "Trop de tentatives. Patiente quelques minutes." : err instanceof Error ? err.message : "La modification n'a pas fonctionné.");
      setBusy(false);
    }
  }

  return (
    <div className="auth-in">
      <h1 className="font-display text-[2.4rem] font-bold leading-[1.05] tracking-[-0.03em] text-spruce sm:text-[2.9rem]">Nouveau mot de passe</h1>
      <p className="mt-3 text-[17px] text-spruce/70">Pour le compte <strong>{email}</strong>.</p>
      <form onSubmit={submit} noValidate className="mt-8">
        <label htmlFor="password" className="mb-2 block text-sm font-bold text-spruce">Nouveau mot de passe</label>
        <div className="relative">
          <input id="password" type={visible ? "text" : "password"} autoComplete="new-password" required autoFocus aria-describedby={rulesId} aria-invalid={touched && !ok ? true : undefined}
            value={password} onChange={(e) => setPassword(e.target.value)}
            className="h-[52px] w-full rounded-[14px] border border-[#d9e4dc] bg-white px-4 pr-14 text-base text-spruce outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
          <button type="button" onClick={() => setVisible((v) => !v)} aria-pressed={visible} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-spruce/60 hover:bg-sprout/40">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{visible && <path d="M3 3l18 18" />}</svg>
          </button>
        </div>
        <ul id={rulesId} className="mt-3 grid gap-1.5 text-sm">
          {RULES.map(([label, test]) => {
            const pass = test(password);
            return <li key={label} className={pass ? "text-[#216b38]" : touched ? "text-[#8a2a20]" : "text-spruce/60"}>{pass ? "✓" : "○"} {label}<span className="sr-only">{pass ? " : respecté" : " : pas encore"}</span></li>;
          })}
        </ul>
        {error && (
          <div role="alert" className="mt-4 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">
            {error} {/expiré|invalide/i.test(error) && <Link href="/mot-de-passe-oublie" className="font-semibold underline">Demander un nouveau lien</Link>}
          </div>
        )}
        <button type="submit" disabled={busy} className="mt-6 flex min-h-[54px] w-full items-center justify-center home-sheen rounded-full bg-leaf-dark text-[15px] font-bold text-white transition hover:bg-spruce disabled:opacity-70">
          {busy ? "Enregistrement…" : "Enregistrer et me connecter"}
        </button>
      </form>
    </div>
  );
}
