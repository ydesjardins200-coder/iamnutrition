"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Card, ErrorNote, ICONS, Ico, PageHead, Sheet, Spinner, nf1 } from "@/components/app/ui";
import { ClientForm } from "@/components/pro/ClientForm";
import { proApi, type ClientSummary } from "@/lib/api";
import { shortDate } from "@/lib/day";
import { kgToLb } from "@/lib/format";
import { GOAL_LABEL } from "@/lib/labels";


export default function ClientsPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [list, setList] = useState<ClientSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => proApi.clients(q.trim()).then(setList).catch(() => setError("Impossible de charger tes clients.")), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <>
      <PageHead title="Clients" sub={list ? `${list.length} dossier${list.length > 1 ? "s" : ""}` : undefined}
        action={<button type="button" onClick={() => setCreating(true)} className="btn-primary min-h-11 !px-5"><Ico d={ICONS.plus} size={18} />Nouveau client</button>} />
      <label className="relative mb-4 block max-w-md">
        <span className="sr-only">Rechercher un client</span>
        <Ico d={ICONS.search} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-spruce/45" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher par nom…" className="h-12 w-full rounded-2xl border border-spruce/15 bg-white pl-12 pr-4 outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
      </label>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!list ? <Spinner /> : list.length === 0 ? (
        <Card className="text-center">
          <p className="font-display text-xl font-bold">{q ? "Aucun client trouvé" : "Aucun dossier pour l'instant"}</p>
          {!q && <p className="mt-2 text-spruce/70">Crée ton premier dossier client : ses cibles sont calculées tout de suite.</p>}
        </Card>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-spruce/[0.07]">
            {list.map((c) => (
              <li key={c.id}>
                <Link href={`/pro/clients/${c.id}`} className="flex min-h-16 items-center gap-4 px-5 py-3 hover:bg-sprout/25">
                  <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sprout font-display font-bold text-[#235c26]">{(c.firstName[0] ?? "") + (c.lastName?.[0] ?? "")}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{c.firstName} {c.lastName}</div>
                    <div className="truncate text-sm text-spruce/60">{c.age} ans · {GOAL_LABEL[c.goal]} · {nf1.format(kgToLb(c.weightKg))} lb</div>
                  </div>
                  <div className="hidden text-right text-xs text-spruce/55 sm:block">
                    <div>Modifié le {shortDate(c.updatedAt.slice(0, 10))}</div>
                    <div>{c.lastReview ? `Révision : ${shortDate(c.lastReview.slice(0, 10))}` : "Aucune révision"}</div>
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
