"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorNote, ICONS, PageHead, Spinner, nf0 } from "@/components/app/ui";
import { adminApi, type ErrorReport } from "@/lib/api";

const when = (s: string) => new Date(s).toLocaleString("fr-CA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
type View = "open" | "resolved";

/** What broke on the site or in the API. One line per distinct error; nothing says who it happened to (Law 25). */
export default function ErrorsPage() {
  const [list, setList] = useState<ErrorReport[] | null>(null);
  const [view, setView] = useState<View>("open");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => adminApi.errors().then((l) => { setList(l); setError(null); }).catch(() => setError("Impossible de charger les erreurs.")), []);
  useEffect(() => { load(); }, [load]);

  async function resolve(e: ErrorReport, resolved: boolean) {
    setBusy(e.id);
    try { await adminApi.resolveError(e.id, resolved); await load(); }
    catch { setError("Le changement n'a pas été enregistré. Réessaie."); }
    finally { setBusy(null); }
  }

  const open = list?.filter((e) => !e.resolvedAt) ?? [], resolved = list?.filter((e) => e.resolvedAt) ?? [];
  const shown = view === "open" ? open : resolved;
  return (
    <>
      <PageHead title="Erreurs" sub="Ce qui a brisé sur le site ou dans l'API. Rien n'indique chez qui; une erreur s'efface 90 jours après sa dernière apparition." />
      {error && <ErrorNote>{error}</ErrorNote>}
      {!list ? (!error && <Spinner />) : (
        <>
          <div role="group" aria-label="Afficher" className="mb-4 inline-flex rounded-full bg-spruce/[0.06] p-1">
            {([["open", `À régler (${nf0.format(open.length)})`], ["resolved", `Réglées (${nf0.format(resolved.length)})`]] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                className={`min-h-10 rounded-full px-4 text-sm font-semibold ${view === v ? "bg-white text-spruce shadow-sm" : "text-spruce/65 hover:text-spruce"}`}>{label}</button>
            ))}
          </div>
          {shown.length === 0 ? (
            <EmptyState icon={ICONS.check} title={view === "open" ? "Aucune erreur à régler" : "Aucune erreur réglée"}>
              {view === "open" ? "Si une page brise chez un membre, elle apparaîtra ici." : "Les erreurs marquées comme réglées se retrouvent ici."}
            </EmptyState>
          ) : (
            <ul className="space-y-3">
              {shown.map((e) => (
                <li key={e.id} className="rounded-[20px] bg-white p-4 ring-1 ring-spruce/[0.05] sm:p-5">
                  <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-bold">
                    <span className={`rounded-full px-2.5 py-1 ${e.source === "api" ? "bg-[#eef5fb] text-[#1d4f7a]" : "bg-sprout-2 text-leaf-dark"}`}>{e.source === "api" ? "API" : "Site"}</span>
                    {e.reopened && <span className="rounded-full bg-[#fbeceb] px-2.5 py-1 text-[#8a2a20]">Revenue après correction</span>}
                    <span className="ml-auto tabular-nums text-spruce/70">{nf0.format(e.count)} fois</span>
                  </div>
                  <h2 className="mt-2.5 break-words text-[15px] font-bold leading-snug">{e.kind}{e.message && <span className="font-medium"> : {e.message}</span>}</h2>
                  <p className="mt-1 break-all font-mono text-[13px] text-spruce/75">{e.location}</p>
                  <p className="mt-2 text-[13px] text-spruce/60">
                    Dernière fois : {when(e.lastAt)}{e.count > 1 && <> · première : {when(e.firstAt)}</>}{e.browser && <> · {e.browser}</>}{e.version && <> · version {e.version}</>}
                  </p>
                  {e.frames.length > 0 && (
                    <details className="mt-2">
                      <summary className="inline-flex min-h-10 cursor-pointer items-center text-[13px] font-semibold text-leaf-dark">Où dans le code</summary>
                      <ol className="space-y-0.5 break-all rounded-xl bg-spruce/[0.04] px-3 py-2 font-mono text-[12.5px]">{e.frames.map((f, i) => <li key={i}>{f}</li>)}</ol>
                    </details>
                  )}
                  <button type="button" disabled={busy === e.id} onClick={() => resolve(e, !e.resolvedAt)} className="btn-ghost mt-3 min-h-11 !px-5 disabled:opacity-60">
                    {e.resolvedAt ? "Remettre à régler" : "Marquer comme réglée"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
