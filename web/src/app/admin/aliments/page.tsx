"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ago } from "@/components/admin/AccessChip";
import { FoodTile } from "@/components/app/FoodVisual";
import { ErrorNote, ICONS, Ico, PageHead, Skeleton, nf0 } from "@/components/app/ui";
import { contentApi, type ContentFood, type SearchMiss } from "@/lib/api";
import { unitOf } from "@/lib/format";

const SOURCES = [["", "Tous"], ["dom-excel", "Liste de Dom"], ["usda", "Restos et gâteries"], ["iam", "Ajoutés par l'équipe"]] as const;
const SOURCE_LABEL: Record<string, string> = { "dom-excel": "Dom", usda: "Restos", iam: "Équipe" };

/** The shared food list: search, fix a value or a photo, turn a food off; and what members searched without finding. */
export default function FoodsAdmin() {
  const [tab, setTab] = useState<"list" | "misses">("list");
  return (
    <>
      <PageHead title="Aliments" sub="La liste que les membres voient. Chaque modification est inscrite au journal des actions."
        action={<Link href="/admin/aliments/nouveau" className="btn-primary min-h-11 !px-4"><Ico d={ICONS.plus} size={17} />Ajouter un aliment</Link>} />
      <div role="tablist" aria-label="Vue" className="mb-4 inline-grid grid-cols-2 gap-1 rounded-2xl bg-white/80 p-1 ring-1 ring-spruce/[0.05]">
        {([["list", "Liste"], ["misses", "Recherches sans résultat"]] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`min-h-10 rounded-xl px-4 text-sm font-semibold ${tab === k ? "bg-spruce text-white" : "text-spruce/65"}`}>{l}</button>
        ))}
      </div>
      {tab === "list" ? <List /> : <Misses />}
    </>
  );
}

function List() {
  const [q, setQ] = useState("");
  const [source, setSource] = useState("");
  const [inactive, setInactive] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: ContentFood[]; total: number; pageSize: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => contentApi.foods(q.trim(), source, inactive, page).then(setData).catch(() => setError("Impossible de charger les aliments.")), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, source, inactive, page]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative block min-w-0 flex-1 lg:max-w-md" htmlFor="food-search">
          <span className="sr-only">Rechercher un aliment</span>
          <Ico d={ICONS.search} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/45" />
          <input id="food-search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Poulet, riz brun…" autoComplete="off"
            className="h-12 w-full rounded-2xl border border-spruce/15 bg-white pl-12 pr-4 text-base outline-none focus:border-leaf" />
        </label>
        <div role="group" aria-label="Filtrer" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0">
          {SOURCES.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={source === k && !inactive} onClick={() => { setSource(k); setInactive(false); setPage(1); }}
              className={`app-press h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${source === k && !inactive ? "bg-spruce text-white" : "border border-spruce/12 bg-white"}`}>{l}</button>
          ))}
          <button type="button" aria-pressed={inactive} onClick={() => { setInactive(!inactive); setPage(1); }}
            className={`app-press h-10 shrink-0 rounded-full px-4 text-sm font-semibold ${inactive ? "bg-spruce text-white" : "border border-spruce/12 bg-white"}`}>Désactivés</button>
        </div>
      </div>
      {!data ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[64px] !rounded-2xl" />)}</div> : (
        <>
          <p className="mb-2 text-sm text-spruce/55">{nf0.format(data.total)} aliment{data.total > 1 ? "s" : ""}</p>
          <ul className="overflow-hidden rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
            {data.items.map((f) => (
              <li key={f.id} className="border-b border-spruce/[0.06] last:border-0">
                <Link href={`/admin/aliments/${f.id}`} className={`flex min-h-[64px] items-center gap-3 px-4 py-2.5 hover:bg-sprout/25 ${f.isActive ? "" : "opacity-55"}`}>
                  <FoodTile group={f.group} image={f.imageUrl} size={42} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{f.name}</span>
                    <span className="block truncate text-[13px] tabular-nums text-spruce/55">{nf0.format(f.portion)} {unitOf(f)} · {nf0.format(f.kcal)} kcal · P {nf0.format(f.proteinG)} · G {nf0.format(f.carbG)} · L {nf0.format(f.fatG)}</span>
                  </span>
                  <span className="hidden shrink-0 text-[12px] font-semibold text-spruce/45 sm:block">{SOURCE_LABEL[f.source] ?? f.source}</span>
                  {!f.isActive && <span className="shrink-0 rounded-full bg-spruce/[0.07] px-2 py-0.5 text-[11px] font-bold text-spruce/60">Désactivé</span>}
                  {f.editedAt && f.isActive && <span className="shrink-0 rounded-full bg-[#efe6f2] px-2 py-0.5 text-[11px] font-bold text-[#5a3b65]">Modifié</span>}
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <div className="mt-4 flex items-center justify-center gap-3 text-sm">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn-ghost min-h-10 border-spruce/15 bg-white disabled:opacity-40">Précédent</button>
              <span className="tabular-nums text-spruce/60">Page {page} sur {pages}</span>
              <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)} className="btn-ghost min-h-10 border-spruce/15 bg-white disabled:opacity-40">Suivant</button>
            </div>
          )}
        </>
      )}
    </>
  );
}

function Misses() {
  const [list, setList] = useState<SearchMiss[] | null>(null);
  useEffect(() => { contentApi.misses().then(setList).catch(() => setList([])); }, []);
  if (!list) return <Skeleton className="h-[200px] !rounded-[24px]" />;
  if (list.length === 0) return <p className="rounded-2xl bg-white px-4 py-5 text-spruce/65">Aucune recherche sans résultat pour l&apos;instant.</p>;
  return (
    <>
      <p className="mb-3 text-sm text-spruce/60">Ce que les membres ont cherché sans rien trouver, du plus fréquent au moins fréquent. On ne garde que le mot cherché, jamais qui l&apos;a cherché.</p>
      <ul className="overflow-hidden rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
        {list.map((m) => (
          <li key={m.term} className="flex flex-wrap items-center gap-3 border-b border-spruce/[0.06] px-4 py-3 last:border-0">
            <span className="min-w-0 flex-1"><b>« {m.term} »</b> <span className="text-[13px] text-spruce/55">· {m.count} fois · {ago(m.lastAt)}</span></span>
            <Link href={`/admin/aliments/nouveau?nom=${encodeURIComponent(m.term)}`} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-sprout px-3 text-[13px] font-bold text-leaf-dark"><Ico d={ICONS.plus} size={14} />Ajouter</Link>
            <button type="button" onClick={async () => { await contentApi.dismissMiss(m.term).catch(() => {}); setList(list.filter((x) => x.term !== m.term)); }}
              className="min-h-9 rounded-full px-3 text-[13px] font-semibold text-spruce/55 hover:bg-spruce/5">Ignorer</button>
          </li>
        ))}
      </ul>
    </>
  );
}
