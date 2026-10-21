"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("suivant")) ?? (mode === "register" ? "/app/profil" : "/app");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      if (mode === "register") await api.register(email, password);
      await api.login(email, password);
      router.replace(next);
      router.refresh();
    } catch (err) {
      const status = (err as { status?: number }).status;
      setError(mode === "login" && status === 401 ? "Courriel ou mot de passe invalide." : err instanceof Error ? err.message : "Erreur");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card mx-auto mt-14 flex w-full max-w-md flex-col gap-4">
      <h1 className="text-2xl font-bold">{mode === "login" ? "Connexion" : "Créer un compte"}</h1>
      <label className="field"><span>Courriel</span>
        <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="field"><span>Mot de passe</span>
        <input className="input" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8}
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {mode === "register" && <small className="text-muted">8 caractères minimum, avec au moins un chiffre.</small>}
      </label>
      {error && <div className="error">{error}</div>}
      <button className="btn-primary" disabled={busy}>{busy ? "Un instant…" : mode === "login" ? "Se connecter" : "Créer mon compte"}</button>
      <p className="text-center text-sm text-muted">
        {mode === "login"
          ? <>Pas de compte? <Link className="font-semibold text-brand" href="/inscription">Inscris-toi</Link></>
          : <>Déjà inscrit? <Link className="font-semibold text-brand" href="/connexion">Connecte-toi</Link></>}
      </p>
    </form>
  );
}

/** Only accepts an internal path (avoids open redirects). */
function safeNext(v: string | null): string | null {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : null;
}
