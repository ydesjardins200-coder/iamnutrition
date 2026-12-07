"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/** Link from the welcome email (?userId=…&code=…): confirms the address with the API. */
export function ConfirmEmail() {
  const params = useSearchParams();
  const userId = params.get("userId") ?? "";
  const code = params.get("code") ?? "";
  const [state, setState] = useState<"busy" | "ok" | "error">(userId && code ? "busy" : "error");

  useEffect(() => {
    if (!userId || !code) return;
    fetch(`/api/auth/confirmEmail?userId=${encodeURIComponent(userId)}&code=${encodeURIComponent(code)}`, { credentials: "same-origin" })
      .then((r) => setState(r.ok ? "ok" : "error"))
      .catch(() => setState("error"));
  }, [userId, code]);

  return (
    <div className="auth-in" role="status" aria-live="polite">
      {state === "busy" && <h1 className="font-display text-[2.4rem] font-bold leading-[1.05] text-spruce">Confirmation…</h1>}
      {state === "ok" && <>
        <h1 className="font-display text-[2.4rem] font-bold leading-[1.05] text-spruce">Courriel confirmé</h1>
        <p className="mt-4 text-[17px] text-spruce/75">Merci! Ton adresse est confirmée.</p>
        <Link href="/app" className="mt-8 flex min-h-[54px] items-center justify-center rounded-full bg-leaf-dark font-bold text-white transition hover:bg-spruce">Aller à mon espace</Link>
      </>}
      {state === "error" && <>
        <h1 className="font-display text-[2.4rem] font-bold leading-[1.05] text-spruce">Lien invalide ou expiré</h1>
        <p className="mt-4 text-[17px] text-spruce/75">Connecte-toi, puis demande un nouveau lien dans Compte.</p>
        <Link href="/app/compte" className="mt-8 flex min-h-[54px] items-center justify-center rounded-full bg-leaf-dark font-bold text-white transition hover:bg-spruce">Aller à Compte</Link>
      </>}
    </div>
  );
}
