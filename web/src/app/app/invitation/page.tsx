"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Card, ErrorNote, ICONS, Ico, Spinner } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { linkApi, type InvitationInfo } from "@/lib/api";

/** Invitation from a pro: explicit consent (Law 25) before anything is shared. */
function Invitation() {
  const params = useSearchParams();
  const router = useRouter();
  const { me } = useMe();
  const code = params.get("code") ?? "";
  const [info, setInfo] = useState<InvitationInfo | null | undefined>(undefined);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<"accepted" | "declined" | null>(null);

  // A link cut short has no code: nothing to ask the server.
  useEffect(() => { if (!code) { setInfo(null); return; } linkApi.invitation(code).then(setInfo).catch(() => setInfo(null)); }, [code]);

  if (info === undefined) return <Spinner />;
  if (info === null) return (
    <Card className="mx-auto max-w-xl text-center">
      <h1 className="font-display text-2xl font-bold">Invitation expirée ou déjà utilisée</h1>
      <p className="mt-2 text-spruce/70">Demande à ton professionnel de t&apos;envoyer une nouvelle invitation.</p>
      <Link href="/app" className="btn-primary mt-5 min-h-11 !px-6">Mon espace</Link>
    </Card>
  );
  if (done) return (
    <Card className="mx-auto max-w-xl text-center" >
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-sprout text-leaf"><Ico d={ICONS.check} size={26} /></span>
      <h1 className="mt-4 font-display text-2xl font-bold">{done === "accepted" ? "Ton compte est lié" : "Invitation refusée"}</h1>
      <p className="mt-2 text-spruce/70">{done === "accepted"
        ? `Les plans et recommandations de ${info.proName} apparaissent dans l'app. Tu peux retirer ton consentement en tout temps dans Compte.`
        : "Rien n'a été partagé."}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {done === "accepted" && !me.hasProfile && <Link href="/app/profil" className="btn-primary min-h-11 !px-6">Compléter mon profil</Link>}
        <Link href={done === "accepted" ? "/app/plans" : "/app"} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-6">{done === "accepted" ? "Voir mes plans" : "Mon espace"}</Link>
      </div>
    </Card>
  );

  async function act(kind: "accept" | "decline") {
    setBusy(true); setError(null);
    try {
      if (kind === "accept") await linkApi.accept(code); else await linkApi.decline(code);
      setDone(kind === "accept" ? "accepted" : "declined");
      router.replace("/app/invitation?code=" + encodeURIComponent(code), { scroll: false });
    } catch (e) { setError(e instanceof Error ? e.message : "L'opération n'a pas fonctionné."); setBusy(false); }
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <p className="text-sm font-semibold uppercase tracking-[0.12em] text-leaf">Invitation</p>
      <h1 className="mt-2 font-display text-[1.9rem] font-extrabold leading-tight">{info.proName} t&apos;invite à lier ton compte</h1>
      <p className="mt-2 text-spruce/70">Dossier : <b className="text-spruce">{info.fileName}</b>. Vérifie que c&apos;est bien toi avant d&apos;accepter.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl bg-sprout/50 p-4">
          <h2 className="font-bold">Tu verras dans l&apos;app</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-spruce/80">
            <li>Les plans de repas préparés pour toi</li><li>Les suppléments recommandés</li><li>Les notes de ton plan</li>
          </ul>
        </div>
        <div className="rounded-2xl bg-[#fcefd6]/70 p-4">
          <h2 className="font-bold">{info.proName} verra</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-spruce/80">
            <li>Ton journal alimentaire</li><li>Tes pesées</li><li>Ton eau et tes habitudes</li>
          </ul>
        </div>
      </div>
      <label className="mt-5 flex items-start gap-3 text-sm">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#3e8e41]" />
        <span>Je consens à partager mon journal, mes pesées et mes habitudes avec {info.proName} pour le suivi de mon alimentation. Je peux retirer ce consentement en tout temps (Compte &gt; Professionnels liés). <Link href="/confidentialite" className="underline">Politique de confidentialité</Link></span>
      </label>
      {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" disabled={!consent || busy} onClick={() => act("accept")} className="btn-primary min-h-12 !px-6 disabled:opacity-50">Accepter et lier mon compte</button>
        <button type="button" disabled={busy} onClick={() => act("decline")} className="min-h-12 rounded-full px-6 font-semibold text-spruce/70 hover:bg-spruce/5">Refuser</button>
      </div>
      <p className="mt-4 text-xs text-spruce/50">Invitation valide jusqu&apos;au {new Date(info.expiresAt).toLocaleDateString("fr-CA", { dateStyle: "long" })}.</p>
    </Card>
  );
}

export default function InvitationPage() {
  return <Suspense fallback={<Spinner />}><Invitation /></Suspense>;
}
