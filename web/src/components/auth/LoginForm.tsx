"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { keepNext, takeNext } from "@/lib/carry";
import { track } from "@/lib/measure";
import { SOCIAL } from "@/lib/social";
import { ChosenPlan, chosenPlan } from "./ChosenPlan";
import { SocialButtons } from "./SocialButtons";

/** Only accepts an internal path (avoids open redirects). */
export function safeNext(v: string | null): string | null {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : null;
}

/**
 * Login: same flow as before (ASP.NET Identity, httpOnly cookie via /api/auth/login?useCookies=true).
 * Neutral error (does not reveal whether an account exists), no double submit,
 * fields kept on error, return to `suivant` (validated), redirect if already logged in.
 */
export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("suivant")) ?? "/app";
  const plan = chosenPlan(next);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errId = useId();
  const emailRef = useRef<HTMLInputElement>(null);

  // Already logged in (valid session): straight to the destination.
  useEffect(() => {
    let alive = true;
    api.me().then(() => { if (alive) router.replace(next); }).catch(() => {});
    return () => { alive = false; };
  }, [next, router]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!e.currentTarget.checkValidity()) { e.currentTarget.reportValidity(); return; }
    setBusy(true); setError(null);
    try {
      await api.login(email.trim(), password);
      track("login", { method: "email" });
      takeNext(); // logged in the usual way: no destination left waiting for a password reset
      router.replace(next);
      router.refresh();
    } catch (err) {
      const s = err instanceof ApiError ? err.status : 0;
      setError(s === 401 || s === 400
        ? "Connexion impossible. Vérifie ton courriel et ton mot de passe, puis réessaie."
        : s === 429 ? "Trop de tentatives. Patiente quelques minutes, puis réessaie."
        : "Le service n'est pas disponible pour le moment. Réessaie dans quelques instants.");
      setBusy(false);
      emailRef.current?.focus();
    }
  }

  const input = "h-[52px] w-full rounded-[14px] border bg-white pl-11 pr-4 text-base text-spruce outline-none transition placeholder:text-spruce/40 focus:border-leaf focus:ring-4 focus:ring-leaf/15";
  const border = error ? "border-[#b23a2b]/50" : "border-[#d9e4dc]";

  return (
    <div className="auth-in">
      <h1 className="font-display text-[2.6rem] font-bold leading-[1.04] tracking-[-0.03em] text-spruce sm:text-[3.2rem]">Heureux de te retrouver.</h1>
      <p className="mt-3 text-[17px] text-spruce/70">{plan ? "Connecte-toi pour continuer vers le paiement." : "Connecte-toi pour reprendre là où tu en étais."}</p>
      {plan && <ChosenPlan plan={plan} step="Étape 1 de 2 : ta connexion. Le paiement sécurisé vient juste après." />}

      <SocialButtons next={next} onward />
      <form onSubmit={submit} className={SOCIAL.length ? "mt-5" : plan ? "mt-6" : "mt-9"} aria-describedby={error ? errId : undefined}>
        <label htmlFor="email" className="mb-2 block text-sm font-bold text-spruce">Adresse courriel</label>
        <div className="relative">
          <Icon d="M3 5h18v14H3zM3 6l9 7 9-7" />
          <input ref={emailRef} id="email" name="email" type="email" autoComplete="email" inputMode="email" required placeholder="ton@courriel.com"
            value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} className={`${input} ${border}`} />
        </div>

        <label htmlFor="password" className="mb-2 mt-5 block text-sm font-bold text-spruce">Mot de passe</label>
        <div className="relative">
          <Icon d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" />
          <input id="password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error} className={`${input} ${border} !pr-14`} />
          <button type="button" onClick={() => setVisible((v) => !v)} aria-pressed={visible} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-spruce/60 transition hover:bg-sprout/40 hover:text-spruce focus-visible:outline-2 focus-visible:outline-leaf">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{visible && <path d="M3 3l18 18" />}
            </svg>
          </button>
        </div>
        <Link href="/mot-de-passe-oublie" onClick={() => { if (next !== "/app") keepNext(next); }} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-[#216b38] underline underline-offset-2 hover:text-spruce">Mot de passe oublié?</Link>

        {error && <p id={errId} role="alert" className="mt-2 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}

        <button type="submit" disabled={busy} aria-busy={busy}
          className="mt-5 flex min-h-[54px] w-full items-center justify-center gap-2 home-sheen rounded-full bg-leaf-dark text-[15px] font-bold text-white transition hover:bg-spruce disabled:cursor-wait disabled:opacity-70 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-leaf">
          {busy ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none" aria-hidden />Connexion en cours…</> : <>Se connecter <Arrow /></>}
        </button>
      </form>

      <p className="mt-7 text-center text-sm text-spruce/70">
        Pas encore de compte?{" "}
        <Link href={next !== "/app" ? `/inscription?suivant=${encodeURIComponent(next)}` : "/inscription"} className="inline-flex min-h-11 items-center gap-1 font-bold text-[#17683a] hover:text-spruce">Créer mon compte <Arrow small /></Link>
      </p>
    </div>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/50"><path d={d} /></svg>
);
const Arrow = ({ small = false }: { small?: boolean }) => (
  <svg width={small ? 14 : 18} height={small ? 14 : 18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
