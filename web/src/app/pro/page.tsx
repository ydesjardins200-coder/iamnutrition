"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Card, ErrorNote, ICONS, Ico, PageHead, Sheet, Spinner, nf1 } from "@/components/app/ui";
import { ClientForm } from "@/components/pro/ClientForm";
import { proApi, type ClientSummary, type Goal } from "@/lib/api";
import { dayOf, fromISO, shortDate, todayISO } from "@/lib/day";
import { kgToLb } from "@/lib/format";
import { GOAL_LABEL } from "@/lib/labels";


const GOAL_CHIP: Record<Goal, string> = { Lose: "bg-[#fbe3d9] text-[#8a3a26]", Maintain: "bg-sprout-2 text-leaf-dark", Gain: "bg-[#efe3f3] text-[#5e3f68]" };

export default function ClientsPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [list, setList] = useState<ClientSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<"all" | "linked" | "follow">("all");

  useEffect(() => {
    const t = setTimeout(() => proApi.clients(q.trim()).then(setList).catch(() => setError("Impossible de charger tes clients.")), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q]);

  const today = todayISO();
  const daysSince = (iso: string) => Math.round((fromISO(today).getTime() - fromISO(iso.length > 10 ? dayOf(iso) : iso).getTime()) / 86_400_000);
  // Silence only means something for a journal the client shares.
  const quiet = (c: ClientSummary) => c.sharesJournal && (!c.lastLoggedOn || daysSince(c.lastLoggedOn) >= 3);
  // The first review comes a month after the file was opened, not the day it is.
  const reviewDue = (c: ClientSummary) => { const from = c.lastReview ?? c.createdAt; return !from || daysSince(from) >= 30; };
  const follow = (c: ClientSummary) => quiet(c) || reviewDue(c) || !!c.tooHard;
  const shown = !list ? null : filter === "follow" ? list.filter(follow) : filter === "linked" ? list.filter((c) => c.linked) : list;
  const journal = (c: ClientSummary) => {
    if (!c.sharesJournal) return null;
    if (!c.lastLoggedOn) return "Journal : rien encore";
    const d = daysSince(c.lastLoggedOn);
    return d <= 0 ? "Journal : aujourd'hui" : d === 1 ? "Journal : hier" : `Journal : il y a ${d} j`;
  };

  return (
    <>
      <PageHead title="Clients" sub={list ? `${list.length} dossier${list.length > 1 ? "s" : ""}` : undefined}
        action={<button type="button" onClick={() => setCreating(true)} className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Nouveau client</button>} />

      {list && list.length > 0 && !q && (
        <div className="mb-5 grid grid-cols-3 gap-3" role="group" aria-label="Filtrer les dossiers">
          {([["all", "Dossiers", list.length, "bg-white", "text-spruce"], ["linked", "Liés à l'app", list.filter((c) => c.linked).length, "bg-sprout-2", "text-leaf-dark"], ["follow", "À relancer", list.filter(follow).length, "bg-[#fcefd6]", "text-[#8a5410]"]] as const).map(([k, label, n, bg, ink]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)}
              className={`app-press rounded-[22px] border p-4 text-left transition-shadow ${bg} ${filter === k ? "border-spruce/30 shadow-[0_0_0_2px_rgba(18,55,42,.18)]" : "border-spruce/[0.06]"}`}>
              <span className={`block font-display text-[2rem] font-bold leading-none tabular-nums ${ink}`}>{n}</span>
              <span className="mt-1 block text-sm text-spruce/70">{label}</span>
            </button>
          ))}
        </div>
      )}

      <label className="relative mb-4 block max-w-md">
        <span className="sr-only">Rechercher un client</span>
        <Ico d={ICONS.search} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/45" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher par nom…" className="h-12 w-full rounded-2xl border border-spruce/15 bg-white pl-12 pr-4 outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
      </label>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!shown ? <Spinner /> : shown.length === 0 ? (
        <Card className="text-center">
          <p className="font-display text-xl font-bold">{q ? "Aucun client trouvé" : filter === "follow" ? "Personne à relancer" : filter === "linked" ? "Aucun client lié à l'app" : "Aucun dossier pour l'instant"}</p>
          {!q && filter === "all" && <p className="mt-2 text-spruce/70">Crée ton premier dossier client : ses cibles sont calculées tout de suite.</p>}
          {filter === "linked" && <p className="mt-2 text-spruce/70">Dans un dossier, « Inviter le client » lui permet de lier son compte : il reçoit tes plans et choisit ce qu&apos;il partage.</p>}
        </Card>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-spruce/[0.07]">
            {shown.map((c) => (
              <li key={c.id}>
                <Link href={`/pro/clients/${c.id}${c.tooHard ? "?onglet=seances" : ""}`} className="flex min-h-[72px] items-center gap-4 px-5 py-3 hover:bg-sprout/25">
                  <span aria-hidden className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sprout font-display font-bold text-[#235c26]">
                    {(c.firstName[0] ?? "") + (c.lastName?.[0] ?? "")}
                    {follow(c) && <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-[#e9a23b]" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold">{c.firstName} {c.lastName}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-bold ${GOAL_CHIP[c.goal]}`}>{GOAL_LABEL[c.goal]}</span>
                      {c.linked && <span className="inline-flex items-center gap-1 rounded-full bg-sprout-2 px-2 py-0.5 text-[11.5px] font-bold text-leaf-dark"><Ico d={ICONS.check} size={12} />App</span>}
                    </div>
                    <div className="truncate text-sm text-spruce/60">
                      {c.age} ans · {nf1.format(kgToLb(c.weightKg))} lb{journal(c) ? <> · <span className={quiet(c) ? "font-semibold text-[#8a5410]" : ""}>{journal(c)}</span></> : null}
                    </div>
                    {c.tooHard && <div className="truncate text-sm font-semibold text-[#8a5410]">Trop dur deux fois : {c.tooHard}</div>}
                    {reviewDue(c) && <div className="text-sm font-semibold text-[#8a5410] sm:hidden">Révision à faire</div>}
                  </div>
                  <div className="hidden text-right text-xs text-spruce/55 sm:block">
                    <div>Modifié le {shortDate(dayOf(c.updatedAt))}</div>
                    <div className={reviewDue(c) ? "font-semibold text-[#8a5410]" : ""}>{c.lastReview ? `Révision : ${shortDate(dayOf(c.lastReview))}` : "Aucune révision"}</div>
                  </div>
                  <Ico d={ICONS.chevR} className="text-spruce/35" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Sheet open={creating} onClose={() => setCreating(false)} title="Nouveau client">
        <ClientForm submitLabel="Créer le dossier" onSubmit={async (c) => { const created = await proApi.createClient(c); router.push(`/pro/clients/${created.id}`); }} />
      </Sheet>
    </>
  );
}
