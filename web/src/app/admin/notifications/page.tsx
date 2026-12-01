"use client";

import { useCallback, useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Skeleton, nf0 } from "@/components/app/ui";
import { broadcastApi, type BroadcastDraft, type BroadcastState } from "@/lib/api";

const PAGES: [string, string][] = [
  ["/app", "Aujourd'hui"], ["/app/journal", "Journal"], ["/app/recettes", "Recettes"], ["/app/plans", "Plans"],
  ["/app/progres", "Progrès"], ["/app/entrainement", "Entraînement"], ["/app/produits", "Produits"], ["/app/abonnement", "Abonnement"],
];
const AUDIENCES: [BroadcastDraft["audience"], string][] = [["all", "Tous les membres"], ["premium", "Premium"], ["free", "Gratuits"]];
const input = "mt-1.5 block w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf";
const when = (iso: string) => new Date(iso).toLocaleString("fr-CA", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** One notification to everyone (or Premium / free members). Only members who turned notifications on receive it. */
export default function AdminBroadcast() {
  const [state, setState] = useState<BroadcastState | null>(null);
  const [d, setD] = useState<BroadcastDraft>({ title: "", body: "", url: "/app", audience: "all" });
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => broadcastApi.state().then(setState).catch(() => setError("Impossible de charger la page.")), []);
  useEffect(() => { load(); }, [load]);
  const set = (patch: Partial<BroadcastDraft>) => { setD((x) => ({ ...x, ...patch })); setStep("idle"); setNote(null); };

  if (!state) return <><PageHead title="Notifications" />{error ? <ErrorNote>{error}</ErrorNote> : <Skeleton className="h-[360px] !rounded-[24px]" />}</>;
  const reach = state.reach[d.audience];
  const left = Math.max(0, state.maxPerDay - state.sentLast24h);
  const ready = d.title.trim().length >= 3 && d.body.trim().length >= 5 && state.configured;

  async function run(kind: "test" | "send") {
    setStep("busy"); setError(null); setNote(null);
    try {
      const r = kind === "test" ? await broadcastApi.test(d) : await broadcastApi.send(d);
      setNote(kind === "test"
        ? (r.devices > 0 ? `Test envoyé sur ${r.devices} de tes appareils.` : "Aucun de tes appareils n'a les notifications activées : active-les dans l'app (Compte › Notifications).")
        : `Envoyée : ${nf0.format(r.members)} membre${r.members > 1 ? "s" : ""} rejoint${r.members > 1 ? "s" : ""} sur ${nf0.format(r.devices)} appareil${r.devices > 1 ? "s" : ""}.`);
      if (kind === "send") { setD({ title: "", body: "", url: "/app", audience: d.audience }); await load(); }
    } catch (e) { setError(e instanceof Error ? e.message : "L'envoi n'a pas fonctionné."); }
    finally { setStep("idle"); }
  }

  return (
    <>
      <PageHead title="Notifications" sub="Une notification sur le téléphone des membres. Seuls ceux qui ont activé les notifications et gardé « Nouvelles » la reçoivent." />
      {!state.configured && <div className="mb-4"><ErrorNote>Les notifications ne sont pas encore configurées (clés Push sur Railway) : voir docs/todo-mise-en-ligne.md, section Notifications.</ErrorNote></div>}
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <section className="space-y-4 rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05] sm:p-6">
          <label className="block text-sm font-bold" htmlFor="b-title">Titre <span className="float-right font-normal tabular-nums text-spruce/55">{d.title.length} / 50</span>
            <input id="b-title" value={d.title} maxLength={50} onChange={(e) => set({ title: e.target.value })} placeholder="10 nouvelles recettes" className={`${input} h-11`} /></label>
          <label className="block text-sm font-bold" htmlFor="b-body">Texte <span className="float-right font-normal tabular-nums text-spruce/55">{d.body.length} / 140</span>
            <textarea id="b-body" value={d.body} maxLength={140} rows={3} onChange={(e) => set({ body: e.target.value })} placeholder="Pâté chinois allégé, bol poulet et riz, smoothie protéiné… Viens voir." className={`${input} p-3 leading-relaxed`} /></label>
          <label className="block text-sm font-bold" htmlFor="b-url">Page ouverte au toucher
            <select id="b-url" value={d.url} onChange={(e) => set({ url: e.target.value })} className={`${input} h-11`}>
              {PAGES.map(([u, l]) => <option key={u} value={u}>{l}</option>)}
            </select></label>
          <fieldset>
            <legend className="text-sm font-bold">À qui</legend>
            <div role="radiogroup" aria-label="À qui" className="mt-1.5 flex flex-wrap gap-1.5">
              {AUDIENCES.map(([a, l]) => (
                <button key={a} type="button" role="radio" aria-checked={d.audience === a} onClick={() => set({ audience: a })}
                  className={`min-h-10 rounded-full px-4 text-sm font-semibold ${d.audience === a ? "bg-spruce text-white" : "border border-spruce/12 bg-white"}`}>
                  {l} <span className={d.audience === a ? "text-white/70" : "text-spruce/55"}>· {nf0.format(state.reach[a])}</span>
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[13px] text-spruce/60">Le nombre compte les membres joignables : notifications activées et « Nouvelles » gardées.</p>
          </fieldset>

          <div className="flex flex-wrap items-center gap-2 border-t border-spruce/[0.07] pt-4">
            <button type="button" disabled={!ready || step === "busy"} onClick={() => run("test")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4 disabled:opacity-40">M&apos;envoyer un test</button>
            {step === "confirm" ? (
              <span role="group" aria-label="Confirmer l'envoi" className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">Envoyer pour de bon à {nf0.format(reach)} membre{reach > 1 ? "s" : ""} ?</span>
                <button type="button" onClick={() => run("send")} className="btn-primary min-h-11 !px-5">Oui, envoyer</button>
                <button type="button" onClick={() => setStep("idle")} className="min-h-11 rounded-full px-3 font-semibold text-spruce/70 hover:bg-spruce/5">Annuler</button>
              </span>
            ) : (
              <button type="button" disabled={!ready || step === "busy" || left === 0 || reach === 0} onClick={() => setStep("confirm")} className="btn-primary min-h-11 !px-5 disabled:opacity-40">
                {step === "busy" ? "Envoi…" : `Envoyer à ${nf0.format(reach)} membre${reach > 1 ? "s" : ""}`}
              </button>
            )}
            <span className="ml-auto text-[13px] text-spruce/60">{left > 0 ? `Encore ${left} envoi${left > 1 ? "s" : ""} possible${left > 1 ? "s" : ""} d'ici 24 h` : "Limite de 3 envois par 24 h atteinte"}</span>
          </div>
          {note && <p role="status" className="rounded-xl bg-sprout px-3 py-2 text-sm font-semibold text-spruce">{note}</p>}
        </section>

        <div className="space-y-4">
          <section aria-label="Aperçu" className="rounded-[24px] bg-[#0f2a20] p-5 text-white">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/55">Aperçu sur le téléphone</p>
            <div className="mt-3 flex gap-3 rounded-2xl bg-white/12 p-3 backdrop-blur">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#b6e59e] font-display text-sm font-extrabold text-spruce">iAM</span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-bold">{d.title || "Titre de la notification"}</span>
                <span className="block text-[14px] leading-snug text-white/80">{d.body || "Le texte apparaît ici, sur une ou deux lignes."}</span>
              </span>
            </div>
          </section>
          <section className="rounded-[24px] bg-white p-5 ring-1 ring-spruce/[0.05]">
            <h2 className="font-display text-lg font-bold">Derniers envois</h2>
            {state.history.length === 0 ? <p className="mt-2 text-sm text-spruce/60">Aucun envoi pour l&apos;instant.</p> : (
              <ul className="mt-2 divide-y divide-spruce/[0.07]">
                {state.history.map((h) => (
                  <li key={h.at} className="py-2.5">
                    <p className="font-semibold">{h.title}</p>
                    {h.details && <p className="text-[13px] text-spruce/70">{h.details}</p>}
                    <p className="text-[12px] text-spruce/55">{when(h.at)} · {h.actorEmail}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="flex items-start gap-2 px-1 text-[13px] text-spruce/60"><Ico d={ICONS.shield} size={15} className="mt-0.5 shrink-0" />Rien de personnel ni sur la santé dans une notification : elle s&apos;affiche sur l&apos;écran verrouillé.</p>
        </div>
      </div>
    </>
  );
}
