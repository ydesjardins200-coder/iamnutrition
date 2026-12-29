"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { calculatorAnswers, looksLikeMember } from "@/lib/carry";
import { track } from "@/lib/measure";
import { SOCIAL } from "@/lib/social";
import { cleanCode, pendingCode, referralApi } from "@/lib/referrals";
import { ChosenPlan, chosenPlan } from "./ChosenPlan";
import { SocialButtons } from "./SocialButtons";
import { safeNext } from "./LoginForm";

/**
 * Sign-up (ASP.NET Identity /api/auth/register, then cookie login).
 * Password rules mirror the API: 8 characters, one digit, one lowercase letter.
 */
export const RULES: [string, (p: string) => boolean][] = [
  ["8 caractères minimum", (p) => p.length >= 8],
  ["Au moins un chiffre", (p) => /\d/.test(p)],
  ["Au moins une lettre minuscule", (p) => /[a-zà-ÿ]/.test(p)],
];

export function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("suivant")) ?? "/app/profil";
  // Came from "Choisir 12 mois": the page says so, and the payment follows the sign-up.
  const plan = chosenPlan(next);
  const [fromCalc, setFromCalc] = useState(false);
  useEffect(() => setFromCalc(calculatorAnswers() !== null), []);
  // Already logged in (a "Commencer gratuitement" button touched by a member): to their space, or on to the payment.
  useEffect(() => {
    if (!looksLikeMember()) return;
    let alive = true;
    api.me().then(() => { if (alive) router.replace(next === "/app/profil" ? "/app" : next); }).catch(() => {});
    return () => { alive = false; };
  }, [router, next]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errId = useId(), rulesId = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const ok = RULES.every(([, t]) => t(password));
  // A pro's promo code: from the affiliate link (?code=), or typed here. Optional.
  const [code, setCode] = useState("");
  const [codeOpen, setCodeOpen] = useState(false);
  const [codePro, setCodePro] = useState<string | null | undefined>(undefined); // undefined = not checked, null = unknown
  useEffect(() => {
    const c = cleanCode(params.get("code") ?? pendingCode.get() ?? "");
    if (c.length >= 4) { setCode(c); setCodeOpen(true); }
  }, [params]);
  useEffect(() => {
    setCodePro(undefined);
    if (code.length < 4) return;
    let on = true;
    const t = setTimeout(() => referralApi.check(code).then((r) => { if (on) { setCodePro(r.proName); pendingCode.set(code); } }).catch(() => { if (on) setCodePro(null); }), 350);
    return () => { on = false; clearTimeout(t); };
  }, [code]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setTouched(true);
    if (!e.currentTarget.checkValidity() || !ok) { if (!ok) setError("Ton mot de passe ne respecte pas encore les critères."); else e.currentTarget.reportValidity(); return; }
    setBusy(true); setError(null);
    try {
      await api.register(email.trim(), password);
      await api.login(email.trim(), password);
      track("sign_up", { method: "email", avec_forfait: plan !== null, depuis_calculateur: fromCalc });
      // The code never blocks the sign-up: if it is refused, it can be entered again in Compte.
      if (code.length >= 4) await referralApi.apply(code).then(() => pendingCode.clear()).catch(() => {});
      router.replace(next);
      router.refresh();
    } catch (err) {
      const s = err instanceof ApiError ? err.status : 0;
      setError(s === 400
        ? "Impossible de créer un compte avec ce courriel. Si tu as déjà un compte, connecte-toi."
        : s === 429 ? "Trop de tentatives. Patiente quelques minutes, puis réessaie."
        : "Le service n'est pas disponible pour le moment. Réessaie dans quelques instants.");
      setBusy(false);
      emailRef.current?.focus();
    }
  }

  const input = "h-[52px] w-full rounded-[14px] border bg-white pl-11 pr-4 text-base text-spruce outline-none transition placeholder:text-spruce/40 focus:border-leaf focus:ring-4 focus:ring-leaf/15 border-[#d9e4dc]";

  return (
    <div className="auth-in">
      <h1 className="font-display text-[2.6rem] font-bold leading-[1.04] tracking-[-0.03em] text-spruce sm:text-[3.2rem]">Crée ton <em>compte.</em></h1>
      <p className="mt-3 text-[17px] text-spruce/70">{plan ? "Aucun débit à cette étape. Tu confirmeras ton paiement ensuite." : fromCalc ? "Gratuit, sans carte. Tes réponses du calculateur te suivent. Rien à retaper." : "Gratuit, sans carte. Commence par calculer tes besoins ou noter ton premier repas."}</p>
      {plan && <ChosenPlan plan={plan} step="Étape 1 de 2 · Compte → Paiement sécurisé" />}

      <SocialButtons next={next} onward={plan !== null} />
      <form onSubmit={submit} noValidate className={SOCIAL.length ? "mt-5" : plan ? "mt-6" : "mt-9"} aria-describedby={error ? errId : undefined}>
        <label htmlFor="email" className="mb-2 block text-sm font-bold text-spruce">Adresse courriel</label>
        <div className="relative">
          <Icon d="M3 5h18v14H3zM3 6l9 7 9-7" />
          <input ref={emailRef} id="email" name="email" type="email" autoComplete="email" inputMode="email" required placeholder="ton@courriel.com"
            value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        </div>

        <label htmlFor="password" className="mb-2 mt-5 block text-sm font-bold text-spruce">Mot de passe</label>
        <div className="relative">
          <Icon d="M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4" />
          <input id="password" name="password" type={visible ? "text" : "password"} autoComplete="new-password" required aria-describedby={rulesId}
            aria-invalid={touched && !ok ? true : undefined} value={password} onChange={(e) => setPassword(e.target.value)} className={`${input} !pr-14`} />
          <button type="button" onClick={() => setVisible((v) => !v)} aria-pressed={visible} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-xl text-spruce/60 transition hover:bg-sprout/40 hover:text-spruce focus-visible:outline-2 focus-visible:outline-leaf">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{visible && <path d="M3 3l18 18" />}
            </svg>
          </button>
        </div>
        <ul id={rulesId} className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {RULES.map(([label, test]) => {
            const pass = test(password);
            return (
              <li key={label} className={`flex items-center gap-2 transition-colors ${pass ? "text-[#216b38]" : touched ? "text-[#8a2a20]" : "text-spruce/60"}`}>
                <span aria-hidden className={`grid h-4 w-4 place-items-center rounded-full ${pass ? "bg-leaf text-white" : "border border-current"}`}>
                  {pass && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>}
                </span>
                {label}<span className="sr-only">{pass ? " : respecté" : " : pas encore"}</span>
              </li>
            );
          })}
        </ul>

        {codeOpen ? (
          <div className="mt-5">
            <label htmlFor="promo" className="mb-2 block text-sm font-bold text-spruce">Code promo de ton professionnel <span className="font-medium text-spruce/55">(optionnel)</span></label>
            <input id="promo" name="promo" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} value={code} onChange={(e) => setCode(cleanCode(e.target.value))}
              aria-describedby="promo-etat" className={`${input} !pl-4 font-semibold tracking-[0.06em]`} />
            <p id="promo-etat" aria-live="polite" className={`mt-2 min-h-5 text-sm ${codePro ? "text-[#216b38]" : codePro === null ? "text-[#8a2a20]" : "text-spruce/60"}`}>
              {code.length < 4 ? "" : codePro ? `Code de ${codePro}` : codePro === null ? "Ce code n'existe pas. Tu peux créer ton compte sans code." : "Vérification…"}
            </p>
          </div>
        ) : (
          <button type="button" onClick={() => setCodeOpen(true)} className="mt-4 inline-flex min-h-11 items-center text-sm font-bold text-[#17683a] hover:text-spruce">J&apos;ai un code promo</button>
        )}

        {error && <p id={errId} role="alert" className="mt-4 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}

        <button type="submit" disabled={busy} aria-busy={busy}
          className="mt-6 flex min-h-[54px] w-full items-center justify-center gap-2 home-sheen rounded-full bg-leaf-dark text-[15px] font-bold text-white transition hover:bg-spruce disabled:cursor-wait disabled:opacity-70 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-leaf">
          {busy ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none" aria-hidden />Création en cours…</> : <>{plan ? "Créer mon compte et continuer" : "Créer mon compte"} <Arrow /></>}
        </button>
        <p className="mt-4 text-center text-xs leading-relaxed text-spruce/60">
          En créant un compte, tu acceptes les <Link href="/conditions" className="underline">conditions d&apos;utilisation</Link> et la <Link href="/confidentialite" className="underline">politique de confidentialité</Link>.
        </p>
      </form>

      <p className="mt-6 text-center text-sm text-spruce/70">
        Déjà inscrit?{" "}
        <Link href={next !== "/app/profil" ? `/connexion?suivant=${encodeURIComponent(next)}` : "/connexion"} className="inline-flex min-h-11 items-center gap-1 font-bold text-[#17683a] hover:text-spruce">Me connecter <Arrow small /></Link>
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
