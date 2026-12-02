"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AccessChip, ago } from "@/components/admin/AccessChip";
import { MemberBilling } from "@/components/admin/MemberBilling";
import { ErrorNote, ICONS, Ico, Spinner, nf0 } from "@/components/app/ui";
import { adminApi, type MemberDetail } from "@/lib/api";

const PLAN: Record<string, string> = { monthly: "Mensuel", six_months: "6 mois", yearly: "Annuel" };
const STATUS: Record<string, string> = { active: "Actif", trialing: "En essai", past_due: "Paiement en retard", canceled: "Annulé", incomplete: "Incomplet", unpaid: "Impayé", none: "Aucun" };
const ACTION: Record<string, string> = {
  "premium.offer": "Premium offert", "premium.revoke": "Premium offert retiré", "member.password-reset": "Lien de mot de passe envoyé",
  "role.add": "Accès donné", "role.remove": "Accès retiré",
  "tester.create": "Compte testeur créé", "tester.mark": "Marqué comme testeur", "tester.unmark": "Étiquette testeur retirée",
  "billing.refund": "Remboursement", "billing.cancel": "Abonnement annulé", "billing.resume": "Annulation retirée",
};
const date = (s: string | null) => (s ? new Date(s).toLocaleDateString("fr-CA", { day: "numeric", month: "long", year: "numeric" }) : "—");
const plusDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString("en-CA"); };

/** One member: access, Stripe subscription, Premium offered, activity (counts only), account actions. */
export default function MemberPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [d, setD] = useState<MemberDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => adminApi.member(id).then(setD).catch(() => setError("Membre introuvable.")), [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 3500); return () => clearTimeout(t); }, [toast]);

  async function act(key: string, f: () => Promise<unknown>, done: string) {
    setBusy(key); setError(null);
    try { await f(); setToast(done); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : "L'action n'a pas fonctionné."); }
    finally { setBusy(null); }
  }

  if (error && !d) return <><Back /><ErrorNote>{error}</ErrorNote></>;
  if (!d) return <Spinner />;
  const m = d.member, s = d.subscription, a = d.activity;
  return (
    <>
      <Back />
      <header className="mb-6 flex flex-wrap items-center gap-4">
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-spruce text-xl font-bold uppercase text-white">{(m.firstName ?? m.email)[0]}</span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[1.8rem] font-bold leading-tight">{m.firstName ?? m.email}</h1>
          <p className="truncate text-sm text-spruce/60">{m.email} · inscrit le {date(m.createdAt)}{!m.emailConfirmed && " · courriel non confirmé"}</p>
        </div>
        <AccessChip access={m.access} />
      </header>
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {toast && <p role="status" className="mb-4 rounded-xl bg-sprout px-4 py-3 text-sm font-semibold text-[#235c26]">{toast}</p>}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
          <h2 className="font-display text-lg font-bold">Abonnement Stripe</h2>
          {!s ? <p className="mt-2 text-sm text-spruce/65">Aucun abonnement : ce membre n&apos;a jamais payé.</p> : (
            <>
              <dl className="mt-3 divide-y divide-spruce/[0.07] text-[15px]">
                <Row k="Statut" v={STATUS[s.status] ?? s.status} />
                <Row k="Forfait" v={s.plan ? PLAN[s.plan] : "Autre prix"} />
                <Row k={s.cancelAtPeriodEnd ? "Se termine le" : "Prochain renouvellement"} v={date(s.currentPeriodEnd)} />
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                {s.stripeUrl && <a href={s.stripeUrl} target="_blank" rel="noopener" className="btn-primary min-h-11 !px-4"><Ico d="M7 17 17 7M8 7h9v9" size={17} />Ouvrir dans Stripe</a>}
                <button type="button" disabled={busy !== null} onClick={() => act("sync", () => adminApi.stripeSync(id), "Abonnement mis à jour depuis Stripe.")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.redo} size={16} />{busy === "sync" ? "…" : "Actualiser"}</button>
              </div>
              <p className="mt-3 text-[13px] text-spruce/55">Paiements, remboursement et annulation : section Facturation, plus bas.</p>
            </>
          )}
        </section>

        <Offer d={d} busy={busy} onSave={(until, note) => act("offer", () => adminApi.offer(id, until, note), "Premium offert.")} onRevoke={() => act("revoke", () => adminApi.revokeOffer(id), "Premium offert retiré.")} />

        <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
          <h2 className="font-display text-lg font-bold">Activité</h2>
          <dl className="mt-3 divide-y divide-spruce/[0.07] text-[15px]">
            <Row k="Dernière activité" v={ago(a.lastActiveAt)} />
            <Row k="Jours notés (30 derniers jours)" v={`${a.daysLogged30} / 30`} />
            <Row k="Aliments notés (30 jours)" v={nf0.format(a.entries30)} />
            <Row k="Pesées" v={nf0.format(a.weighIns)} />
            <Row k="Profil complété" v={a.hasProfile ? "Oui" : "Non"} />
            <Row k="Plan dans son journal" v={a.followsPlan ? "Oui" : "Non"} />
          </dl>
          <p className="mt-3 text-[13px] text-spruce/55">Le contenu du journal, le poids et la santé du membre ne sont pas visibles ici (Loi 25).</p>
        </section>

        <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
          <h2 className="font-display text-lg font-bold">Compte</h2>
          <p className="mt-2 text-sm text-spruce/65">Accès : {m.roles.length ? m.roles.map((r) => ({ admin: "Admin", content: "Contenu", pro: "Pro" })[r]).join(", ") : "membre"}. <Link href="/admin/equipe" className="font-semibold text-leaf underline">Gérer les accès</Link></p>
          <button type="button" disabled={busy !== null} onClick={() => act("reset", () => adminApi.passwordReset(id), `Lien envoyé à ${m.email}.`)}
            className="btn-ghost mt-4 min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.mail} size={17} />{busy === "reset" ? "…" : "Envoyer un lien pour changer le mot de passe"}</button>
          <div className="mt-4 border-t border-spruce/[0.07] pt-4">
            <p className="text-sm"><b>{m.isTester ? "Compte testeur." : "Compte de membre."}</b> <span className="text-spruce/65">Un compte testeur porte une étiquette et ne compte pas dans le tableau de bord. Rien d&apos;autre ne change pour la personne.</span></p>
            <button type="button" disabled={busy !== null} onClick={() => act("tester", () => adminApi.markTester(id, !m.isTester), m.isTester ? "Étiquette testeur retirée." : "Marqué comme compte testeur.")}
              className="btn-ghost mt-3 min-h-11 border-spruce/15 bg-white !px-4">{busy === "tester" ? "…" : m.isTester ? "Retirer l'étiquette testeur" : "Marquer comme compte testeur"}</button>
          </div>
          <Delete email={m.email} busy={busy !== null} onDelete={async () => { setBusy("delete"); setError(null); try { await adminApi.deleteMember(id); router.replace("/admin/membres"); } catch (e) { setError(e instanceof Error ? e.message : "La suppression n'a pas fonctionné."); setBusy(null); } }} />
        </section>
      </div>

      <MemberBilling memberId={id} subscription={s ? { status: s.status, cancelAtPeriodEnd: s.cancelAtPeriodEnd } : null} onChanged={load} />

      {d.history.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 font-display text-lg font-bold">Historique admin</h2>
          <ul className="space-y-2">
            {d.history.map((h, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-3 rounded-2xl bg-white px-4 py-3 text-[15px] ring-1 ring-spruce/[0.05]">
                <span className="text-[13px] tabular-nums text-spruce/50">{new Date(h.at).toLocaleString("fr-CA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                <span><b>{ACTION[h.action] ?? h.action}</b>{h.details && <span className="text-spruce/60"> · {({ admin: "Admin", content: "Contenu", pro: "Pro" } as Record<string, string>)[h.details] ?? h.details}</span>} <span className="text-spruce/50">par {h.actorEmail}</span></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function Back() {
  return <Link href="/admin/membres" className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Membres</Link>;
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex items-baseline justify-between gap-3 py-2.5"><dt className="text-spruce/70">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>;
}

/** Premium offered: until a date, with a short note (why). */
function Offer({ d, busy, onSave, onRevoke }: { d: MemberDetail; busy: string | null; onSave: (until: string, note: string) => void; onRevoke: () => void }) {
  const active = d.offeredPremiumUntil && new Date(d.offeredPremiumUntil) > new Date();
  const [until, setUntil] = useState(plusDays(30));
  const [note, setNote] = useState("");
  return (
    <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
      <h2 className="font-display text-lg font-bold">Premium offert</h2>
      {active ? (
        <div className="mt-3 rounded-2xl bg-[#efe6f2]/70 p-4">
          <p className="font-bold">Jusqu&apos;au {date(d.offeredPremiumUntil)}</p>
          {d.offeredPremiumNote && <p className="text-sm text-spruce/70">{d.offeredPremiumNote}</p>}
          <button type="button" disabled={busy !== null} onClick={onRevoke} className="mt-3 min-h-10 rounded-full px-3 text-sm font-semibold text-[#a3321f] hover:bg-white">{busy === "revoke" ? "…" : "Retirer"}</button>
        </div>
      ) : <p className="mt-2 text-sm text-spruce/65">Pour un testeur, un partenaire ou un geste commercial. Sans Stripe, sans carte.</p>}
      <form className="mt-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); onSave(until, note); }}>
        <div className="flex flex-wrap gap-2">
          {([[30, "1 mois"], [90, "3 mois"], [365, "1 an"]] as const).map(([n, l]) => (
            <button key={n} type="button" onClick={() => setUntil(plusDays(n))} aria-pressed={until === plusDays(n)}
              className={`h-9 rounded-full px-3.5 text-sm font-semibold ${until === plusDays(n) ? "bg-spruce text-white" : "border border-spruce/12 bg-white"}`}>{l}</button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-[170px_1fr]">
          <label className="text-sm font-bold" htmlFor="offer-until">Jusqu&apos;au
            <input id="offer-until" type="date" value={until} min={plusDays(1)} max={plusDays(730)} onChange={(e) => setUntil(e.target.value)} className="mt-1.5 block h-11 w-full rounded-xl border border-spruce/15 bg-white px-3" />
          </label>
          <label className="text-sm font-bold" htmlFor="offer-note">Raison (facultatif)
            <input id="offer-note" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Testeur, partenaire…" className="mt-1.5 block h-11 w-full rounded-xl border border-spruce/15 bg-white px-3" />
          </label>
        </div>
        <button type="submit" disabled={busy !== null} className="btn-primary min-h-11 w-fit !px-5">{busy === "offer" ? "…" : active ? "Changer la date" : "Offrir Premium"}</button>
      </form>
    </section>
  );
}

/** Two steps: type the email to confirm. */
function Delete({ email, busy, onDelete }: { email: string; busy: boolean; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="mt-3 block min-h-10 text-sm font-semibold text-[#a3321f]">Supprimer ce compte</button>;
  return (
    <div className="mt-4 rounded-2xl border border-[#e7b4ac] bg-[#fbeceb]/60 p-4">
      <p className="text-sm text-[#8a2a20]">Suppression définitive du compte et de toutes ses données. Pour confirmer, écris le courriel du membre.</p>
      <label className="sr-only" htmlFor="delete-confirm">Courriel du membre</label>
      <input id="delete-confirm" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={email} className="mt-2 block h-11 w-full rounded-xl border border-[#e7b4ac] bg-white px-3" />
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy || typed.trim().toLowerCase() !== email.toLowerCase()} onClick={onDelete} className="min-h-11 rounded-full bg-[#a3321f] px-4 text-sm font-bold text-white disabled:opacity-40">Supprimer définitivement</button>
        <button type="button" onClick={() => { setOpen(false); setTyped(""); }} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4">Annuler</button>
      </div>
    </div>
  );
}
