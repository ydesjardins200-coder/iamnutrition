"use client";

import { useCallback, useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Sheet, Spinner, nf0 } from "@/components/app/ui";
import { useMe } from "@/components/MeProvider";
import { ApiError, contentApi } from "@/lib/api";
import { AUDIENCE_LABEL, SLOT_LABEL, STATUS_LABEL, adAdminApi, type AdEdit, type AdminAd, type AdStatus } from "@/lib/ads";
import { compressImage } from "@/lib/compressImage";

const TONE: Record<AdStatus, string> = {
  Draft: "bg-spruce/[0.07] text-spruce/70", Pending: "bg-[#fcefd6] text-[#8a5410]", Approved: "bg-sprout text-[#235c26]",
  Rejected: "bg-[#fbeceb] text-[#8a2a20]", Paused: "bg-[#e3f0fa] text-[#1d4f7a]",
};
const EMPTY: AdEdit = { kind: "Internal", advertiserName: null, title: "", body: "", ctaLabel: "En savoir plus", url: "/app", imageUrl: null, slot: "Today", audience: "All", startsOn: null, endsOn: null, priority: 5 };

/** Admin › Publicités: tips and sponsored ads for the 2 spaces of the app. Nothing is shown before an admin approves it. */
export default function AdsPage() {
  const { me } = useMe();
  const isAdmin = me.roles.includes("admin");
  const [list, setList] = useState<AdminAd[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id?: string; value: AdEdit } | null>(null);
  const [refusing, setRefusing] = useState<AdminAd | null>(null);
  const load = useCallback(() => adAdminApi.list().then(setList).catch(() => setError("Impossible de charger les publicités.")), []);
  useEffect(() => { load(); }, [load]);
  if (!isAdmin && !me.roles.includes("content")) return <ErrorNote>Réservé à l&apos;équipe.</ErrorNote>;

  async function act(p: Promise<unknown>) {
    setError(null);
    try { await p; await load(); } catch (e) { setError(e instanceof ApiError ? e.message : "Action impossible."); }
  }

  const pending = list?.filter((a) => a.status === "Pending") ?? [];
  return (
    <>
      <PageHead title="Publicités" sub="2 espaces dans l'app : Aujourd'hui et le Journal. Une publicité s'affiche seulement une fois approuvée."
        action={<button type="button" onClick={() => setEditing({ value: EMPTY })} className="btn-primary min-h-11"><Ico d={ICONS.plus} size={18} />Nouvelle publicité</button>} />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      {isAdmin && pending.length > 0 && <p className="mb-4 rounded-2xl bg-[#fcefd6] px-4 py-3 text-sm font-semibold text-[#5c3a0a]">{pending.length} publicité{pending.length > 1 ? "s" : ""} en attente de ton approbation.</p>}
      {!list ? <Spinner /> : list.length === 0 ? (
        <p className="rounded-2xl bg-white px-4 py-6 text-center text-spruce/60 ring-1 ring-spruce/[0.06]">Aucune publicité pour l&apos;instant.</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.map((a) => (
            <li key={a.id} className="flex flex-col gap-3 rounded-[22px] bg-white p-4 ring-1 ring-spruce/[0.06]">
              <div className="flex items-start gap-3">
                {a.imageUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={a.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
                  : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-sprout-2 text-leaf-dark"><Ico d={a.kind === "Sponsored" ? ICONS.sparkle : ICONS.bulb} size={22} /></span>}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-spruce/55">{a.kind === "Sponsored" ? `Commandité · ${a.advertiserName}` : "Conseil"} · {SLOT_LABEL[a.slot]}</p>
                  <p className="font-semibold leading-snug">{a.title}</p>
                  {a.body && <p className="text-[13px] text-spruce/65">{a.body}</p>}
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${TONE[a.status]}`}>{a.live ? "En diffusion" : STATUS_LABEL[a.status]}</span>
              </div>
              {a.status === "Rejected" && a.rejectReason && <p className="rounded-xl bg-[#fbeceb] px-3 py-2 text-[13px] text-[#8a2a20]">Refusée : {a.rejectReason}</p>}
              <p className="text-[12.5px] text-spruce/60">
                {AUDIENCE_LABEL[a.audience]} · {a.startsOn ?? "dès l'approbation"} → {a.endsOn ?? "sans fin"} · priorité {a.priority}<br />
                {nf0.format(a.impressions)} affichage{a.impressions > 1 ? "s" : ""} · {nf0.format(a.clicks)} clic{a.clicks > 1 ? "s" : ""}{a.impressions > 0 ? ` (${(a.clicks / a.impressions * 100).toLocaleString("fr-CA", { maximumFractionDigits: 1 })} %)` : ""}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setEditing({ id: a.id, value: { kind: a.kind, advertiserName: a.advertiserName, title: a.title, body: a.body, ctaLabel: a.ctaLabel, url: a.url, imageUrl: a.imageUrl, slot: a.slot, audience: a.audience, startsOn: a.startsOn, endsOn: a.endsOn, priority: a.priority } })}
                  className="btn-ghost min-h-10 !px-3.5 text-sm">Modifier</button>
                {(a.status === "Draft" || a.status === "Rejected" || a.status === "Paused") && <button type="button" onClick={() => act(adAdminApi.submit(a.id))} className="btn-ghost min-h-10 !px-3.5 text-sm">Envoyer en approbation</button>}
                {isAdmin && a.status === "Pending" && <>
                  <button type="button" onClick={() => act(adAdminApi.review(a.id, true))} className="btn-primary min-h-10 !px-3.5 text-sm">Approuver</button>
                  <button type="button" onClick={() => setRefusing(a)} className="btn-ghost min-h-10 !px-3.5 text-sm !text-[#a3321f]">Refuser</button>
                </>}
                {a.status === "Approved" && <button type="button" onClick={() => act(adAdminApi.pause(a.id))} className="btn-ghost min-h-10 !px-3.5 text-sm">Mettre en pause</button>}
                <button type="button" onClick={() => confirm(`Supprimer « ${a.title} »?`) && act(adAdminApi.remove(a.id))} className="min-h-10 rounded-full px-3 text-sm font-semibold text-[#a3321f] hover:bg-[#fbeceb]">Supprimer</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? "Modifier la publicité" : "Nouvelle publicité"}>
        {editing && <AdForm initial={editing.value} approvedNote={!!editing.id} onSave={async (v) => {
          if (editing.id) await adAdminApi.update(editing.id, v); else await adAdminApi.create(v);
          setEditing(null); await load();
        }} />}
      </Sheet>
      <Sheet open={!!refusing} onClose={() => setRefusing(null)} title="Refuser la publicité">
        {refusing && <RefuseForm onRefuse={async (reason) => { await act(adAdminApi.review(refusing.id, false, reason)); setRefusing(null); }} />}
      </Sheet>
    </>
  );
}

function AdForm({ initial, approvedNote, onSave }: { initial: AdEdit; approvedNote: boolean; onSave: (v: AdEdit) => Promise<void> }) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState(false);
  const set = <K extends keyof AdEdit>(k: K, value: AdEdit[K]) => setV((x) => ({ ...x, [k]: value }));
  async function onFile(f: File | undefined) {
    if (!f) return;
    setUpload(true);
    try { const { url } = await contentApi.uploadImage(await compressImage(f)); set("imageUrl", url); } catch { setError("Le téléversement n'a pas fonctionné."); }
    setUpload(false);
  }
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError(null);
      try { await onSave(v); } catch (x) { setError(x instanceof ApiError ? x.message : "Erreur"); setBusy(false); }
    }}>
      {approvedNote && <p className="rounded-xl bg-[#e3f0fa] px-3 py-2 text-[13px] text-[#143a5c]">Une modification retire la publicité de la diffusion jusqu&apos;à la prochaine approbation.</p>}
      <div role="radiogroup" aria-label="Type" className="grid grid-cols-2 gap-2">
        {(["Internal", "Sponsored"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={v.kind === k} onClick={() => set("kind", k)}
            className={`min-h-12 rounded-2xl text-sm font-semibold ${v.kind === k ? "bg-spruce text-white" : "bg-white ring-1 ring-spruce/15"}`}>{k === "Internal" ? "Conseil (interne)" : "Commandité (annonceur)"}</button>
        ))}
      </div>
      {v.kind === "Sponsored" && <label className="field"><span>Annonceur</span><input required maxLength={100} value={v.advertiserName ?? ""} onChange={(e) => set("advertiserName", e.target.value)} className="input" /></label>}
      <label className="field"><span>Titre</span><input required minLength={3} maxLength={80} value={v.title} onChange={(e) => set("title", e.target.value)} className="input" /></label>
      <label className="field"><span>Texte (facultatif)</span><textarea rows={2} maxLength={200} value={v.body} onChange={(e) => set("body", e.target.value)} className="input" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="field"><span>Bouton</span><input maxLength={30} value={v.ctaLabel} onChange={(e) => set("ctaLabel", e.target.value)} className="input" /></label>
        <label className="field"><span>Priorité (1 à 10)</span><input type="number" min={1} max={10} value={v.priority} onChange={(e) => set("priority", Number(e.target.value))} className="input" /></label>
      </div>
      <label className="field"><span>Lien (/app/… ou https://…)</span><input required maxLength={500} value={v.url} onChange={(e) => set("url", e.target.value)} className="input" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="field"><span>Espace</span><select value={v.slot} onChange={(e) => set("slot", e.target.value as AdEdit["slot"])} className="input">{(["Today", "Journal", "Both"] as const).map((s) => <option key={s} value={s}>{SLOT_LABEL[s]}</option>)}</select></label>
        <label className="field"><span>Public</span><select value={v.audience} onChange={(e) => set("audience", e.target.value as AdEdit["audience"])} className="input">{(["All", "FreeOnly"] as const).map((s) => <option key={s} value={s}>{AUDIENCE_LABEL[s]}</option>)}</select></label>
        <label className="field"><span>Début (facultatif)</span><input type="date" value={v.startsOn ?? ""} onChange={(e) => set("startsOn", e.target.value || null)} className="input" /></label>
        <label className="field"><span>Fin (facultatif)</span><input type="date" value={v.endsOn ?? ""} onChange={(e) => set("endsOn", e.target.value || null)} className="input" /></label>
      </div>
      <div className="flex items-center gap-3">
        {v.imageUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={v.imageUrl} alt="" className="h-16 w-16 rounded-xl object-cover" />
          : <span className="grid h-16 w-16 place-items-center rounded-xl bg-spruce/[0.05] text-[11px] text-spruce/50">Aucune image</span>}
        <label className={`btn-ghost min-h-10 cursor-pointer !px-4 text-sm ${upload ? "pointer-events-none opacity-50" : ""}`}>{upload ? "Envoi…" : "Image"}<input type="file" accept="image/*" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} /></label>
        {v.imageUrl && <button type="button" onClick={() => set("imageUrl", null)} className="text-sm font-semibold text-[#a3321f]">Retirer</button>}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button type="submit" disabled={busy} className="btn-primary min-h-12 w-full">Enregistrer (brouillon)</button>
    </form>
  );
}

function RefuseForm({ onRefuse }: { onRefuse: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); onRefuse(reason.trim()); }}>
      <label className="field"><span>Motif (visible par l&apos;équipe)</span><textarea data-autofocus required rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="input" placeholder="Ex. allégation santé non permise, image floue…" /></label>
      <button type="submit" disabled={!reason.trim()} className="btn-primary min-h-12 w-full">Refuser</button>
    </form>
  );
}
