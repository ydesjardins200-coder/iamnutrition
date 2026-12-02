"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AccessChip, ago } from "@/components/admin/AccessChip";
import { TesterAccounts } from "@/components/admin/TesterAccounts";
import { ErrorNote, ICONS, Ico, PageHead, Sheet, Skeleton, nf0 } from "@/components/app/ui";
import { adminApi, type MemberRow } from "@/lib/api";

const FILTERS = [["", "Tous"], ["premium", "Premium"], ["offered", "Premium offert"], ["free", "Gratuits"], ["past_due", "Paiement en retard"], ["testers", "Testeurs"]] as const;

/** Members: search by email or first name, filter by access. */
export default function MembersPage() {
  const [q, setQ] = useState("");
  const [access, setAccess] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: MemberRow[]; total: number; pageSize: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [testers, setTesters] = useState(false);
  const load = useCallback(() => adminApi.members(q.trim(), access, page).then(setData).catch(() => setError("Impossible de charger les membres.")), [q, access, page]);
  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageHead title="Membres" sub={data ? `${nf0.format(data.total)} compte${data.total > 1 ? "s" : ""}` : "Tous les comptes de l'app."}
        action={<button type="button" onClick={() => setTesters(true)} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.plus} size={17} />Comptes testeurs</button>} />
      <Sheet open={testers} onClose={() => setTesters(false)} title="Comptes testeurs">
        {testers && <TesterAccounts onChanged={load} />}
      </Sheet>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative block min-w-0 flex-1 sm:max-w-md" htmlFor="member-search">
          <span className="sr-only">Rechercher un membre</span>
          <Ico d={ICONS.search} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/45" />
          <input id="member-search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Courriel ou prénom" autoComplete="off"
            className="h-12 w-full rounded-2xl border border-spruce/15 bg-white pl-12 pr-4 text-base outline-none focus:border-leaf" />
        </label>
        <div role="group" aria-label="Filtrer" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {FILTERS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={access === k} onClick={() => { setAccess(k); setPage(1); }}
              className={`app-press h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${access === k ? "bg-spruce text-white" : "border border-spruce/12 bg-white"}`}>{l}</button>
          ))}
        </div>
      </div>
      {!data ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[68px] !rounded-2xl" />)}</div> : data.items.length === 0 ? (
        <p className="rounded-2xl bg-white px-4 py-5 text-spruce/65">Aucun membre ne correspond.</p>
      ) : (
        <ul className="overflow-hidden rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
          {data.items.map((m) => (
            <li key={m.id} className="border-b border-spruce/[0.06] last:border-0">
              <Link href={`/admin/membres/${m.id}`} className="flex min-h-[68px] items-center gap-3 px-4 py-3 hover:bg-sprout/25">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sprout-2 text-sm font-bold uppercase text-leaf-dark">{(m.firstName ?? m.email)[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{m.firstName ?? m.email}</span>
                  <span className="block truncate text-[13px] text-spruce/55">{m.isTester && <span className="mr-1.5 rounded-full bg-[#e7e0f3] px-2 py-0.5 text-[11px] font-bold text-[#4a2f7a]">Testeur</span>}{m.firstName ? `${m.email} · ` : ""}actif {ago(m.lastActiveAt)}{!m.emailConfirmed && " · non confirmé"}</span>
                </span>
                <AccessChip access={m.access} />
                <Ico d={ICONS.chevR} size={16} className="hidden shrink-0 text-spruce/35 sm:block" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn-ghost min-h-10 border-spruce/15 bg-white disabled:opacity-40">Précédent</button>
          <span className="tabular-nums text-spruce/60">Page {page} sur {pages}</span>
          <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="btn-ghost min-h-10 border-spruce/15 bg-white disabled:opacity-40">Suivant</button>
        </div>
      )}
    </>
  );
}
