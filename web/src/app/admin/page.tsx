"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Skeleton, nf0 } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { Commerce } from "@/components/admin/Commerce";
import { Retention } from "@/components/admin/Retention";
import { adminApi, type AdminDashboard, type AdminFunnel } from "@/lib/api";

const money = new Intl.NumberFormat("fr-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });

/** Business at a glance: revenue, Premium members, sign-ups, activity, AI usage. Counts only, no personal data. */
export default function AdminHome() {
  const { me } = useMe();
  const router = useRouter();
  const [d, setD] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isAdmin = me.roles.includes("admin");
  useEffect(() => {
    if (!isAdmin) { router.replace("/admin/plans"); return; }
    adminApi.dashboard().then(setD).catch(() => setError("Impossible de charger le tableau de bord."));
  }, [isAdmin, router]);

  return (
    <>
      <PageHead title="Tableau de bord" sub="Les chiffres de l'app, mis à jour à chaque visite." />
      {error && <ErrorNote>{error}</ErrorNote>}
      {!d ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[128px] !rounded-[24px]" />)}</div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Kpi label="Revenus mensuels (MRR)" value={money.format(d.premium.mrr)} sub={`${d.premium.active} abonnement${d.premium.active > 1 ? "s" : ""} payant${d.premium.active > 1 ? "s" : ""}`} tone="dark" />
            <Kpi label="Membres Premium" value={nf0.format(d.premium.active + d.premium.trialing)} sub={d.premium.trialing ? `dont ${d.premium.trialing} en essai` : `sur ${nf0.format(d.users.total)} comptes`} />
            <Kpi label="Inscriptions (30 jours)" value={nf0.format(d.users.last30)} sub={`${nf0.format(d.users.last7)} cette semaine · ${nf0.format(d.users.total)} au total${d.testers ? ` · ${nf0.format(d.testers)} testeur${d.testers > 1 ? "s" : ""} non compté${d.testers > 1 ? "s" : ""}` : ""}`} />
            <Kpi label="Membres actifs (7 jours)" value={nf0.format(d.active.week)} sub={`${nf0.format(d.active.day)} aujourd'hui · ${nf0.format(d.active.month)} sur 30 jours`} />
          </div>

          <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-lg font-bold">Inscriptions par jour</h2>
              <span className="text-sm text-spruce/55">30 derniers jours</span>
            </div>
            <Bars data={d.signups} />
          </section>

          <MemberFunnel />
          <Retention />

          <Commerce />

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
              <h2 className="font-display text-lg font-bold">Forfaits actifs</h2>
              <dl className="mt-3 divide-y divide-spruce/[0.07] text-[15px]">
                <Row k="Mensuel (9,99 $)" v={d.premium.monthly} />
                <Row k="6 mois (49,99 $)" v={d.premium.sixMonths} />
                <Row k="Annuel (79,99 $)" v={d.premium.yearly} />
                {d.premium.other > 0 && <Row k="Autre prix" v={d.premium.other} />}
              </dl>
            </section>
            <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
              <h2 className="font-display text-lg font-bold">À surveiller</h2>
              <dl className="mt-3 divide-y divide-spruce/[0.07] text-[15px]">
                <Row k="Paiement en retard" v={d.premium.pastDue} warn />
                <Row k="Se désabonnent à la fin de la période" v={d.premium.canceling} warn />
                <Row k="Désabonnés (30 jours)" v={d.premium.canceled30} warn />
                <Row k="Erreurs à régler" v={d.openErrors ?? 0} warn />
              </dl>
              {(d.openErrors ?? 0) > 0 && <Link href="/admin/erreurs" className="mt-1 inline-flex min-h-10 items-center text-sm font-semibold text-leaf hover:underline">Voir les erreurs</Link>}
              <p className="mt-3 text-[13px] text-spruce/55">Remboursements, factures et codes promo : dans le tableau de bord Stripe.</p>
            </section>
            <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
              <h2 className="font-display text-lg font-bold">IA (Premium)</h2>
              <dl className="mt-3 divide-y divide-spruce/[0.07] text-[15px]">
                <Row k="Photos de repas" v={d.ai.photosToday} extra={`${nf0.format(d.ai.photos30)} / 30 j`} />
                <Row k="Repas en une phrase" v={d.ai.sentencesToday} extra={`${nf0.format(d.ai.sentences30)} / 30 j`} />
                <Row k="Idées de recettes" v={d.ai.recipesToday} extra={`${nf0.format(d.ai.recipes30)} / 30 j`} />
              </dl>
              <p className="mt-3 text-[13px] text-spruce/55">Aujourd&apos;hui (24 h), puis sur 30 jours. Coût estimé sur 30 jours : <b className="text-spruce">{d.ai.cost30Usd.toLocaleString("fr-CA", { style: "currency", currency: "USD" })} US</b>.</p>
            </section>
          </div>

          <Link href="/admin/demandes" className="flex items-center gap-4 rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] hover:ring-leaf/30">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#eef5fb] text-[#1d4f7a]"><Ico d={ICONS.pro} size={22} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{nf0.format(d.pros)} professionnel{d.pros > 1 ? "s" : ""}</span>
              <span className="block text-sm text-spruce/60">{d.pendingProRequests ? `${d.pendingProRequests} demande${d.pendingProRequests > 1 ? "s" : ""} d'accès en attente` : "Aucune demande en attente"}</span>
            </span>
            {d.pendingProRequests > 0 && <span className="rounded-full bg-citrus px-2.5 py-1 text-[12px] font-bold text-[#3a2204]">{d.pendingProRequests}</span>}
            <Ico d={ICONS.chevR} size={17} className="shrink-0 text-spruce/35" />
          </Link>
        </div>
      )}
    </>
  );
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "dark" }) {
  return (
    <section className={`rounded-[22px] p-4 sm:p-5 ${tone === "dark" ? "bg-spruce text-white" : "bg-white ring-1 ring-spruce/[0.05]"}`}>
      <h2 className={`text-[12.5px] font-semibold leading-snug sm:text-[13px] ${tone === "dark" ? "text-[#c9e3b8]" : "text-spruce/60"}`}>{label}</h2>
      <p className="mt-1 font-display text-[1.6rem] font-bold leading-tight tabular-nums sm:text-[2.1rem]">{value}</p>
      <p className={`mt-1 text-[13px] ${tone === "dark" ? "text-white/70" : "text-spruce/55"}`}>{sub}</p>
    </section>
  );
}

function Row({ k, v, extra, warn }: { k: string; v: number; extra?: string; warn?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5">
      <dt className="text-spruce/75">{k}</dt>
      <dd className="flex items-baseline gap-2 tabular-nums">
        {extra && <span className="text-[13px] text-spruce/45">{extra}</span>}
        <b className={warn && v > 0 ? "text-[#a3321f]" : ""}>{nf0.format(v)}</b>
      </dd>
    </div>
  );
}

/** 30 daily bars, one scale; the highest day is labelled. */
function Bars({ data }: { data: { date: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((x) => x.count));
  const W = 600, H = 140, gap = 4, bw = (W - gap * (data.length - 1)) / data.length;
  const fmt = (s: string) => new Date(`${s}T12:00:00`).toLocaleDateString("fr-CA", { day: "numeric", month: "short" });
  const peak = data.reduce((a, b) => (b.count > a.count ? b : a), data[0]);
  return (
    <figure className="mt-4">
      <svg viewBox={`0 0 ${W} ${H + 22}`} className="block w-full" role="img" aria-label={`Inscriptions des 30 derniers jours, maximum ${peak.count} le ${fmt(peak.date)}`}>
        <line x1="0" x2={W} y1={H} y2={H} stroke="currentColor" className="text-spruce/15" />
        {data.map((x, i) => {
          const h = (x.count / max) * (H - 18);
          return (
            <g key={x.date}>
              <rect x={i * (bw + gap)} y={H - h} width={bw} height={Math.max(h, x.count ? 2 : 0)} rx="3" fill="#3e8e41" opacity={x === peak ? 1 : 0.55}><title>{`${fmt(x.date)} : ${x.count}`}</title></rect>
              {x === peak && x.count > 0 && <text x={i * (bw + gap) + bw / 2} y={H - h - 5} textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">{x.count}</text>}
            </g>
          );
        })}
        <text x="0" y={H + 16} fontSize="11" fill="currentColor" opacity=".55">{fmt(data[0].date)}</text>
        <text x={W} y={H + 16} fontSize="11" fill="currentColor" opacity=".55" textAnchor="end">{fmt(data[data.length - 1].date)}</text>
      </svg>
    </figure>
  );
}

const PERIODS = [7, 30, 90] as const;
const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);

/**
 * Where new members stop, for the accounts created in a period: one row per step, each compared with the
 * accounts created (a meter list: one hue, the figure in text). Counts only: no name, no health data.
 * The last line is apart, because only accounts of 14 days or more can have come back in a second week.
 */
function MemberFunnel() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [f, setF] = useState<AdminFunnel | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stale = false;
    setFailed(false);
    adminApi.funnel(days).then((x) => { if (!stale) setF(x); }).catch(() => { if (!stale) setFailed(true); });
    return () => { stale = true; };
  }, [days]);
  const steps: [string, number, string?][] = f ? [
    ["Comptes créés", f.signedUp],
    ["Profil complété", f.profile, "Les 5 étapes du premier profil, jusqu'aux cibles."],
    ["Premier aliment noté", f.firstFood],
    ["Actif un deuxième jour", f.secondDay, "Un aliment noté ou un exercice fait, deux jours différents."],
    ["Paiement Premium ouvert", f.checkout, "La page de paiement de Premium, ouverte au moins une fois."],
    ["Devenus Premium", f.premium],
  ] : [];
  return (
    <section aria-labelledby="parcours" className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="parcours" className="font-display text-lg font-bold">Parcours des nouveaux membres</h2>
          <p className="text-sm text-spruce/60">Où s&apos;arrêtent les comptes créés sur la période. Testeurs, équipe et pros non comptés.</p>
        </div>
        <div role="group" aria-label="Période" className="flex rounded-full bg-spruce/[0.05] p-1">
          {PERIODS.map((p) => (
            <button key={p} type="button" aria-pressed={days === p} onClick={() => setDays(p)}
              className={`min-h-9 rounded-full px-3.5 text-sm font-semibold ${days === p ? "bg-white text-spruce shadow-sm" : "text-spruce/60 hover:text-spruce"}`}>{p} jours</button>
          ))}
        </div>
      </div>
      {failed ? <p role="alert" className="mt-4 text-sm text-[#a3321f]">Impossible de charger le parcours.</p>
        : !f ? <Skeleton className="mt-4 h-[236px] !rounded-2xl" />
        : f.signedUp === 0 ? <p className="mt-4 text-sm text-spruce/65">Aucun compte créé sur les {f.days} derniers jours.</p>
        : (
          <>
            <ol className="mt-4 space-y-3">
              {steps.map(([label, n, hint], i) => (
                <li key={label} title={`${label} : ${nf0.format(n)} sur ${nf0.format(f.signedUp)} comptes (${pct(n, f.signedUp)} %)`}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4 gap-y-1.5 sm:grid-cols-[220px_minmax(0,1fr)_auto] sm:items-center">
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold">{label}</span>
                    {hint && <span className="block text-[12.5px] leading-snug text-spruce/55">{hint}</span>}
                  </span>
                  <span className="order-3 col-span-2 block h-2.5 overflow-hidden rounded-r-[4px] bg-spruce/[0.07] sm:order-none sm:col-span-1" aria-hidden>
                    <span className="block h-full rounded-r-[4px] bg-leaf" style={{ width: `${n > 0 ? Math.max(pct(n, f.signedUp), 1) : 0}%` }} />
                  </span>
                  <span className="whitespace-nowrap text-right tabular-nums">
                    <b className="text-[15px]">{nf0.format(n)}</b>
                    <span className="ml-2 inline-block w-11 text-[13px] text-spruce/55">{i === 0 ? "" : `${pct(n, f.signedUp)} %`}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-4 border-t border-spruce/[0.07] pt-3 text-sm text-spruce/75"><b className="text-spruce">Caisse de la boutique ouverte :</b> {nf0.format(f.shopCheckout ?? 0)} ({pct(f.shopCheckout ?? 0, f.signedUp)} %).</p>
            <p className="mt-1.5 text-sm text-spruce/75">
              <b className="text-spruce">De retour en 2e semaine :</b>{" "}
              {f.mature > 0
                ? <>{nf0.format(f.matureBack)} sur {nf0.format(f.mature)} ({pct(f.matureBack, f.mature)} %), parmi les comptes d&apos;au moins 14 jours.</>
                : "pas encore mesurable. Il faut des comptes d'au moins 14 jours sur la période."}
            </p>
          </>
        )}
    </section>
  );
}
