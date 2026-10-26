"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, ErrorNote, PageHead } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { InstallCard } from "@/components/app/InstallCard";
import { NotificationsCard } from "@/components/app/Notifications";
import { useEffect } from "react";
import { api, ApiError, linkApi, photoApi, type MyPro, type PhotoStatus } from "@/lib/api";

const field = "mt-1.5 block h-12 w-full rounded-2xl border border-spruce/15 bg-white px-4 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15";

export default function AccountPage() {
  const { me } = useMe();
  return (
    <>
      <PageHead title="Compte" sub={me.email} />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <PasswordCard />
        <div className="space-y-4">
          {!me.emailConfirmed && <ConfirmCard />}
          <InstallCard />
          <NotificationsCard />
          <ProsCard />
          {me.premium && <PhotoConsentCard />}
          <ExportCard />
          <DeleteCard />
        </div>
      </div>
    </>
  );
}

function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await api.changePassword(current, next);
      setCurrent(""); setNext("");
      setMsg({ ok: true, text: "Mot de passe modifié." });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "La modification n'a pas fonctionné." });
    } finally { setBusy(false); }
  }

  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Mot de passe</h2>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <label className="block text-sm font-bold">Mot de passe actuel
          <input className={field} type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="block text-sm font-bold">Nouveau mot de passe
          <input className={field} type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
          <span className="mt-1 block text-xs font-normal text-spruce/55">8 caractères minimum, avec un chiffre et une lettre minuscule.</span>
        </label>
        {msg && (msg.ok ? <p role="status" className="rounded-xl bg-sprout px-3 py-2 text-sm font-semibold text-[#235c26]">{msg.text}</p> : <ErrorNote>{msg.text}</ErrorNote>)}
        <button className="btn-primary min-h-12 !px-6" disabled={busy}>{busy ? "Modification…" : "Modifier le mot de passe"}</button>
      </form>
    </Card>
  );
}

function ExportCard() {
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Tes données</h2>
      <p className="mt-1 text-sm text-spruce/70">Télécharge une copie de ton profil, de ton journal, de tes pesées et de tes habitudes (format JSON).</p>
      {/* Plain link: the browser downloads the file with the session cookie. */}
      <a href="/api/account/export" download className="btn-ghost mt-4 min-h-11 border-spruce/15 bg-white !px-5">Télécharger mes données</a>
    </Card>
  );
}

function DeleteCard() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api.deleteAccount(password);
      router.replace("/?compte=supprime");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? err.message : err instanceof Error ? err.message : "La suppression n'a pas fonctionné.");
      setBusy(false);
    }
  }

  return (
    <Card className="border-[#f1d3cf]">
      <h2 className="font-display text-lg font-bold text-[#8a2a20]">Supprimer mon compte</h2>
      <p className="mt-1 text-sm text-spruce/70">Ton compte et toutes tes données (profil, journal, pesées, habitudes) sont effacés définitivement. Si tu as un abonnement actif, annule-le d&apos;abord.</p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-4 min-h-11 rounded-full px-5 text-sm font-semibold text-[#a3321f] ring-1 ring-[#e7b4ac] hover:bg-[#fbeceb]">Supprimer mon compte…</button>
      ) : (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label className="block text-sm font-bold">Confirme avec ton mot de passe
            <input className={field} type="password" autoComplete="current-password" required autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} className="min-h-11 rounded-full bg-[#a3321f] px-5 text-sm font-semibold text-white hover:bg-[#8a2a20] disabled:opacity-60">{busy ? "Suppression…" : "Supprimer définitivement"}</button>
            <button type="button" onClick={() => { setOpen(false); setPassword(""); setError(null); }} className="min-h-11 rounded-full px-5 text-sm font-semibold text-spruce/70 hover:bg-spruce/5">Annuler</button>
          </div>
        </form>
      )}
    </Card>
  );
}

/** Linked professionals (consent) with immediate withdrawal. */
/** Email not confirmed yet: resend the link. */
function ConfirmCard() {
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Confirme ton courriel</h2>
      <p className="mt-1 text-sm text-spruce/70">Clique le lien reçu à l&apos;inscription. Ça protège ton compte et c&apos;est requis pour un accès professionnel.</p>
      <button type="button" disabled={state === "busy" || state === "sent"} onClick={async () => { setState("busy"); try { await api.resendConfirmation(); setState("sent"); } catch { setState("error"); } }}
        className="btn-ghost mt-3 min-h-11 border-spruce/15 bg-white !px-5">{state === "sent" ? "Courriel envoyé" : state === "busy" ? "…" : "Renvoyer le courriel"}</button>
      {state === "error" && <p className="mt-2 text-sm text-[#8a2a20]">Réessaie dans quelques minutes.</p>}
    </Card>
  );
}

/** Meal photo consent (Law 25): shown once the member has given it, so it can be withdrawn. */
function PhotoConsentCard() {
  const [s, setS] = useState<PhotoStatus | null>(null);
  useEffect(() => { photoApi.status().then(setS).catch(() => {}); }, []);
  if (!s?.enabled || !s.consented) return null;
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Photos de repas</h2>
      <p className="mt-1 text-sm text-spruce/70">Tu as accepté que tes photos de repas soient analysées par notre fournisseur (Anthropic, aux États-Unis). Elles ne sont jamais conservées.</p>
      <button type="button" onClick={async () => { await photoApi.consent(false).catch(() => {}); setS({ ...s, consented: false }); }}
        className="mt-3 min-h-10 rounded-full px-4 text-sm font-semibold text-[#a3321f] ring-1 ring-[#e7b4ac]">Retirer mon consentement</button>
    </Card>
  );
}

function ProsCard() {
  const [pros, setPros] = useState<MyPro[] | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => { linkApi.pros().then(setPros).catch(() => setPros([])); }, []);
  if (!pros || pros.length === 0) return null;
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">Professionnels liés</h2>
      <p className="mt-1 text-sm text-spruce/70">Ils voient ton journal, tes pesées et tes habitudes. Tu peux retirer ton consentement en tout temps : l&apos;accès est coupé tout de suite.</p>
      <ul className="mt-3 divide-y divide-spruce/[0.07]">
        {pros.map((p) => (
          <li key={p.linkId} className="flex flex-wrap items-center gap-3 py-3">
            <div className="flex-1"><div className="font-semibold">{p.proName}</div><div className="text-xs text-spruce/55">Depuis le {new Date(p.since).toLocaleDateString("fr-CA", { dateStyle: "long" })}</div></div>
            <button type="button" onClick={async () => { if (armed !== p.linkId) { setArmed(p.linkId); return; } await linkApi.revoke(p.linkId).catch(() => {}); setPros((l) => (l ?? []).filter((x) => x.linkId !== p.linkId)); }}
              className={`min-h-10 rounded-full px-4 text-sm font-semibold ${armed === p.linkId ? "bg-[#a3321f] text-white" : "text-[#a3321f] ring-1 ring-[#e7b4ac]"}`}>{armed === p.linkId ? "Confirmer le retrait" : "Retirer mon consentement"}</button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
