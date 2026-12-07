"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError } from "@/lib/api";
import { markMember } from "@/lib/carry";
import { track } from "@/lib/measure";
import { pendingCode, referralApi } from "@/lib/referrals";
import { SOCIAL, SocialCancelled, socialCode, warm, type SocialProvider } from "@/lib/social";

const NAME: Record<SocialProvider, string> = { google: "Google", apple: "Apple" };

/**
 * "Continuer avec Google / Apple", above the email form of the sign-up and login pages. Renders nothing when no
 * provider is configured. next: where to go once in; a brand-new account goes to its first profile instead, unless
 * it was on its way somewhere (a payment).
 */
export function SocialButtons({ next, onward }: { next: string; onward: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (SOCIAL.length === 0) return null;

  async function go(provider: SocialProvider) {
    if (busy) return;
    setBusy(provider); setError(null);
    try {
      const code = await socialCode(provider);
      const { created } = await api.externalSignIn(provider, code);
      markMember(true);
      track(created ? "sign_up" : "login", { method: provider });
      // A pro's promo code kept from the link that brought this visitor: same as with the email form, never blocking.
      const promo = created ? pendingCode.get() : null;
      if (promo && promo.length >= 4) await referralApi.apply(promo).then(() => pendingCode.clear()).catch(() => {});
      router.replace(created && !onward ? "/app/profil" : next);
      router.refresh();
    } catch (e) {
      if (!(e instanceof SocialCancelled)) {
        setError(e instanceof ApiError && e.status === 429 ? "Trop de tentatives. Patiente quelques minutes, puis réessaie."
          : e instanceof ApiError && e.status < 500 && e.status !== 404 ? e.message
          : `La connexion avec ${NAME[provider]} n'a pas fonctionné. Réessaie, ou utilise ton courriel.`);
      }
      setBusy(null);
    }
  }

  return (
    <div className="mt-7">
      <div className="flex flex-col gap-2.5">
        {SOCIAL.map((p) => (
          <button key={p} type="button" disabled={busy !== null} aria-busy={busy === p}
            onPointerEnter={() => { warm(p).catch(() => {}); }} onFocus={() => { warm(p).catch(() => {}); }} onClick={() => go(p)}
            className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold transition disabled:cursor-wait disabled:opacity-70 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-leaf ${
              p === "apple" ? "bg-[#0f1512] text-white hover:bg-black" : "border border-[#b9c7b3] bg-white text-spruce hover:border-leaf"}`}>
            {busy === p ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current motion-reduce:animate-none" aria-hidden />Un instant…</> : `Continuer avec ${NAME[p]}`}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
      <div aria-hidden className="mt-5 flex items-center gap-3.5 text-[13.5px] text-spruce/60"><span className="h-px flex-1 bg-[#d9e4dc]" />ou avec ton courriel<span className="h-px flex-1 bg-[#d9e4dc]" /></div>
    </div>
  );
}
