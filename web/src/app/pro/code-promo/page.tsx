"use client";

import { useEffect, useState } from "react";
import { Card, CardTitle, ErrorNote, ICONS, Ico, PageHead, Spinner, Toast } from "@/components/app/ui";
import { ApiError } from "@/lib/api";
import { cleanCode, referralApi, type ProPromo } from "@/lib/referrals";
import { formatMoney } from "@/lib/shop";

const pct = (n: number) => `${new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 2 }).format(n)} %`;

/** The pro's promo code: share it, see how many members came through it and the commission it earned. */
export default function ProPromoPage() {
  const [p, setP] = useState<ProPromo | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  useEffect(() => { referralApi.pro().then((x) => { setP(x); setDraft(x.code); }).catch(() => setError("Impossible de charger ton code.")); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2500); return () => clearTimeout(t); }, [toast]);

  async function copy(text: string, what: string) {
    try { await navigator.clipboard.writeText(text); setToast(`${what} copié`); } catch { setToast("Copie impossible sur cet appareil"); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    try { const x = await referralApi.setCode(draft); setP(x); setDraft(x.code); setEditing(false); setToast("Code enregistré"); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Impossible d'enregistrer ce code."); }
  }

  return (
    <>
      <PageHead title="Mon code promo" sub={p?.noCommission ? "Donne ton code ou ton lien à tes clients. Ton compte est réglé « sans ristourne »." : "Donne ton code ou ton lien à tes clients. Quand ils s'inscrivent avec, ou acceptent ton invitation, tu reçois une ristourne sur ce qu'ils paient. Un abonnement Premium déjà en cours ne compte pas."} />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {!p ? (!error && <Spinner />) : (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <Card>
            <CardTitle icon={ICONS.sparkle} title="Ton code" sub={p.isActive ? undefined : "Ce code est arrêté : il n'accepte plus de nouveaux membres. Écris-nous pour le réactiver."} />
            {editing ? (
              <form onSubmit={save} className="mt-4">
                <label htmlFor="code" className="mb-1.5 block text-sm font-bold">Nouveau code</label>
                <input id="code" value={draft} onChange={(e) => setDraft(cleanCode(e.target.value))} autoCapitalize="characters" autoComplete="off" spellCheck={false} minLength={4} maxLength={20} required
                  className="h-12 w-full rounded-xl border border-spruce/15 bg-white px-4 font-display text-xl font-bold tracking-[0.08em] outline-none focus:border-leaf" />
                <p className="mt-1.5 text-[13px] text-spruce/60">De 4 à 20 lettres ou chiffres. Les membres déjà inscrits avec l&apos;ancien code restent à toi.</p>
                <div className="mt-3 flex gap-2">
                  <button type="submit" className="btn-primary min-h-11 !px-5">Enregistrer</button>
                  <button type="button" onClick={() => { setEditing(false); setDraft(p.code); setError(null); }} className="btn-ghost min-h-11 !px-5">Annuler</button>
                </div>
              </form>
            ) : (
              <>
                <p className="mt-4 select-all break-all rounded-2xl bg-sprout/60 px-4 py-4 text-center font-display text-3xl font-extrabold tracking-[0.1em]">{p.code}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => copy(p.code, "Code")} className="btn-primary min-h-11 flex-1 !px-4"><Ico d={ICONS.copy} size={18} />Copier le code</button>
                  <button type="button" onClick={() => setEditing(true)} className="btn-ghost min-h-11 !px-4">Changer</button>
                </div>
                <p className="mt-5 text-sm font-bold">Ton lien d&apos;inscription</p>
                <p className="mt-1 break-all rounded-xl bg-spruce/[0.05] px-3 py-2.5 text-[13.5px] text-spruce/80">{p.link}</p>
                <button type="button" onClick={() => copy(p.link, "Lien")} className="btn-ghost mt-2 min-h-11 w-full"><Ico d={ICONS.copy} size={18} />Copier le lien</button>
              </>
            )}
          </Card>

          <Card>
            <CardTitle icon={ICONS.pro} title="Ce que ton code a apporté" />
            <dl className="mt-4 grid grid-cols-2 gap-3">
              <Stat label="Membres inscrits" value={String(p.members)} />
              <Stat label={p.earned.owedCents < 0 ? "À déduire du prochain versement" : "Ristourne à recevoir"} value={formatMoney(Math.abs(p.earned.owedCents))} strong />
              <Stat label="Sur les abonnements" value={formatMoney(p.earned.subscriptionCents)} />
              <Stat label="Sur la boutique" value={formatMoney(p.earned.shopCents)} />
              <Stat label="Déjà versée" value={formatMoney(p.earned.paidCents)} />
            </dl>
            <p className="mt-4 text-[13px] text-spruce/60">
              {p.noCommission ? <>Aucune ristourne n&apos;est calculée pour toi, par exemple parce que ton ordre professionnel l&apos;interdit. Écris-nous si ce n&apos;est pas ton cas.</>
                : p.subscriptionRatePct > 0 || p.shopRatePct > 0
                ? <>Taux en vigueur : {pct(p.subscriptionRatePct)} sur les abonnements, {pct(p.shopRatePct)} sur la boutique, avant taxes et livraison. Si un membre est remboursé, la ristourne de ce paiement est retirée en proportion.</>
                : <>Les taux de ristourne seront annoncés bientôt. Les inscriptions avec ton code comptent déjà.</>}
            </p>
            <p className="mt-2 flex items-start gap-2 text-[13px] text-spruce/60"><Ico d={ICONS.shield} size={16} className="mt-0.5 shrink-0" />Par respect de la vie privée, tu vois des totaux seulement. Pour suivre un client, invite-le depuis son dossier : il doit donner son consentement.</p>
          </Card>
        </div>
      )}
      {toast && <Toast>{toast}</Toast>}
    </>
  );
}

function Stat({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`rounded-2xl p-3.5 ${strong ? "bg-sprout/60" : "bg-spruce/[0.04]"}`}>
      <dt className="text-[12.5px] font-semibold text-spruce/60">{label}</dt>
      <dd className="mt-0.5 font-display text-xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}
