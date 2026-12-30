"use client";

import { useEffect, useState } from "react";
import { Card, ErrorNote, PageHead, Spinner } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { proApi, type AccessRequest } from "@/lib/api";
import { dayOf, shortDate } from "@/lib/day";

const TYPES: Record<string, string> = { nutritionniste: "Nutritionniste ou diététiste", kinesiologue: "Kinésiologue", entraineur: "Entraîneur", naturopathe: "Naturopathe", autre: "Autre" };

/** Admin: pro access requests, with the button that grants the role. */
export default function RequestsPage() {
  const { me } = useMe();
  const [list, setList] = useState<AccessRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => proApi.accessRequests().then(setList).catch(() => setError("Impossible de charger les demandes."));
  useEffect(() => { if (me.roles.includes("admin")) load(); }, [me.roles]);

  if (!me.roles.includes("admin")) return <ErrorNote>Réservé à l&apos;administrateur.</ErrorNote>;
  return (
    <>
      <PageHead title="Demandes d'accès" sub="Formulaire de la page Professionnels" />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {!list ? <Spinner /> : list.length === 0 ? <Card><p className="text-spruce/70">Aucune demande pour l&apos;instant.</p></Card> : (
        <Card className="!p-0">
          <ul className="divide-y divide-spruce/[0.07]">
            {list.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{r.name}</div>
                  <div className="truncate text-sm text-spruce/60">{r.email} · {TYPES[r.practiceType] ?? r.practiceType} · {shortDate(dayOf(r.createdAt))}</div>
                </div>
                {r.grantedAt ? <span className="rounded-full bg-sprout px-3 py-1 text-sm font-semibold text-[#235c26]">Accès accordé</span>
                  : r.hasAccount && !r.emailConfirmed ? <span className="text-sm text-spruce/55">Courriel pas encore confirmé</span>
                  : r.hasAccount ? (
                    <button type="button" disabled={busy === r.id} onClick={async () => { setBusy(r.id); setError(null); try { await proApi.grant(r.id); await load(); } catch (e) { setError(e instanceof Error ? e.message : "Erreur"); } finally { setBusy(null); } }}
                      className="btn-primary min-h-11 !px-5">{busy === r.id ? "…" : "Accorder l'accès pro"}</button>
                  ) : <span className="text-sm text-spruce/55">Pas encore de compte</span>}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="mt-4 text-sm text-spruce/60">Pour accorder l&apos;accès, la personne doit d&apos;abord créer un compte avec le même courriel. Un courriel lui confirme l&apos;activation.</p>
    </>
  );
}
