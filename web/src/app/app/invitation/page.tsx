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
  /** Two separate choices, never ticked in advance (Law 25). Sharing nothing is allowed: the plans still arrive. */
  const [journal, setJournal] = useState(false);
  const [sessions, setSessions] = useState(false);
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
        ? `Les plans et recommandations de ${info.proName} apparaissent dans l'app. Ce que tu partages se change en tout temps dans Compte.`
        : "Rien n'a été partagé."}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {done === "accepted" && !me.hasProfile && <Link href="/app/profil" className="btn-primary min-h-11 !px-6">Compléter mon profil</Link>}
        <Link href="/app" className="btn-ghost min-h-11 border-spruce/15 bg-white !px-6">Mon espace</Link>
      </div>
    </Card>
  );

  async function act(kind: "accept" | "decline") {
    setBusy(true); setError(null);
    try {
      if (kind === "accept") await linkApi.accept(code, { shareJournal: journal, shareSessions: sessions }); else await linkApi.decline(code);
      setDone(kind === "accept" ? "accepted" : "declined");
      router.replace("/app/invitation?code=" + encodeURIComponent(code), { scroll: false });
    } catch (e) { setError(e instanceof Error ? e.message : "L'opération n'a pas fonctionné."); setBusy(false); }
  }

  return (
    <Card className="mx-auto max-w-2xl">
      <p className="text-sm font-semibold uppercase tracking-[0.12em] text-leaf">Invitation</p>
      <h1 className="mt-2 font-display text-[1.9rem] font-extrabold leading-tight">{info.proName} t&apos;invite à lier ton compte</h1>
      <p className="mt-2 text-spruce/70">Dossier : <b className="text-spruce">{info.fileName}</b><br />Vérifie que c&apos;est bien toi avant d&apos;accepter.</p>
      <p className="mt-4 rounded-2xl bg-sprout/50 px-4 py-3"><b>Tu reçois dans l&apos;app :</b> {info.nutrition && info.training ? "tes plans de repas, tes entraînements" : info.training ? "tes entraînements" : "tes plans de repas"} et ses recommandations.</p>
      <fieldset className="mt-5">
        <legend className="font-display text-xl font-bold">Choisis ce que tu partages</legend>
        <div className="mt-3 grid gap-2.5">
          {info.training && <Choice on={sessions} set={setSessions} title="Mes séances" text="Tes exercices faits, tes charges, tes progrès et ce que tu en dis" />}
          {info.nutrition && <Choice on={journal} set={setJournal} title="Mon journal et mes pesées" text="Tes repas notés, ton eau, tes habitudes et ton poids" />}
        </div>
      </fieldset>
      <p role="status" className="mt-4 font-semibold">
        {journal && sessions ? `${info.proName} verra tes séances, ton journal et tes pesées.` : sessions ? `${info.proName} verra tes séances, pas ton journal.` : journal ? `${info.proName} verra ton journal et tes pesées${info.training ? ", pas tes séances" : ""}.` : "Tu reçois ses plans, sans rien partager."}
      </p>
      <p className="mt-1 text-sm text-spruce/70">En cochant, tu consens à ce partage pour ton suivi. Tu changes d&apos;idée quand tu veux (Compte &gt; Professionnels liés) : l&apos;accès s&apos;arrête tout de suite. <Link href="/confidentialite" className="underline">Politique de confidentialité</Link></p>
      {info.commission && <p className="mt-4 rounded-2xl bg-[#fcefd6]/70 px-4 py-3 text-sm">{info.proName} peut recevoir une ristourne {info.commission.subscription && info.commission.shop ? "si tu t'abonnes à Premium ou si tu achètes à la boutique" : info.commission.subscription ? "si tu t'abonnes à Premium" : "si tu achètes à la boutique"}. Ça ne change pas ton prix.</p>}
      {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => act("accept")} className="btn-primary min-h-12 !px-6 disabled:opacity-50">Accepter et lier mon compte</button>
        <button type="button" disabled={busy} onClick={() => act("decline")} className="min-h-12 rounded-full px-6 font-semibold text-spruce/70 hover:bg-spruce/5">Refuser</button>
      </div>
      <p className="mt-4 text-xs text-spruce/50">Invitation valide jusqu&apos;au {new Date(info.expiresAt).toLocaleDateString("fr-CA", { dateStyle: "long" })}.</p>
    </Card>
  );
}

function Choice({ on, set, title, text }: { on: boolean; set: (v: boolean) => void; title: string; text: string }) {
  return (
    <label className={`flex cursor-pointer items-start gap-3.5 rounded-2xl border-2 bg-white p-4 transition-colors ${on ? "border-leaf" : "border-spruce/10"}`}>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 accent-[#3e8e41]" />
      <span><b className="block">{title}</b><span className="text-sm text-spruce/70">{text}</span></span>
    </label>
  );
}

export default function InvitationPage() {
  return <Suspense fallback={<Spinner />}><Invitation /></Suspense>;
}
