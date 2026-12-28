"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, ErrorNote, ICONS, Ico, PageHead, Skeleton } from "@/components/app/ui";
import { testimonialsApi, type AdminTestimonial, type TestimonialEdit } from "@/lib/api";

const input = "mt-1.5 block w-full rounded-xl border border-spruce/15 bg-white px-3 text-base outline-none focus:border-leaf";
const NEW: TestimonialEdit = { name: "", detail: null, text: "", consent: false, isPublished: false };
const message = (e: unknown) => (e instanceof Error ? e.message : "L'enregistrement n'a pas fonctionné.");

/** Testimonials of the home page. The section stays hidden while none is published. */
export default function TestimonialsAdmin() {
  const [list, setList] = useState<AdminTestimonial[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => testimonialsApi.all().then(setList).catch(() => setError("Impossible de charger les témoignages.")), []);
  useEffect(() => { load(); }, [load]);

  async function move(i: number, by: number) {
    const ids = list!.map((t) => t.id);
    [ids[i], ids[i + by]] = [ids[i + by], ids[i]];
    try { await testimonialsApi.order(ids); await load(); } catch { setError("L'ordre n'a pas été enregistré."); }
  }
  const shown = list?.filter((t) => t.isPublished).length ?? 0;
  return (
    <>
      <PageHead title="Témoignages" sub="Ce que de vraies personnes ont dit du service, sur la page d'accueil du site." />
      {error && <div className="mb-4"><ErrorNote>{error}</ErrorNote></div>}
      <p className="mb-4 flex items-start gap-2 rounded-2xl bg-white/80 p-4 text-sm text-spruce/70 ring-1 ring-spruce/[0.05]">
        <Ico d={ICONS.shield} size={17} className="mt-0.5 shrink-0 text-leaf-dark" />
        <span>Seulement des témoignages réels, avec l&apos;accord écrit de la personne. Pas de promesse de santé ni de maladie guérie. Si quelqu&apos;un retire son accord, supprime son témoignage.</span>
      </p>
      {!list ? (!error && <Skeleton className="h-[240px] !rounded-[24px]" />) : (
        <section aria-label="Liste des témoignages" className="rounded-[24px] bg-white ring-1 ring-spruce/[0.05]">
          <p role="status" className="px-5 pt-4 text-sm font-semibold text-spruce/70 sm:px-6">
            {shown === 0 ? "Aucun témoignage publié : la section n'apparaît pas sur le site." : `${shown} témoignage${shown > 1 ? "s" : ""} sur la page d'accueil${shown > 12 ? " (les 12 premiers)" : ""}.`}
          </p>
          {list.length === 0 && open !== "+" && <EmptyState icon={ICONS.note} title="Aucun témoignage pour l'instant" className="py-8" />}
          <ul className="mt-2 divide-y divide-spruce/[0.07]">
            {list.map((t, i) => (
              <li key={t.id} className="px-5 py-4 sm:px-6">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1 basis-48">
                    <div className="truncate font-semibold">{t.name} <span className={`ml-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${t.isPublished ? "bg-sprout text-spruce" : "bg-spruce/10 text-spruce/70"}`}>{t.isPublished ? "Publié" : "Brouillon"}</span></div>
                    <p className="line-clamp-2 break-words text-[13px] text-spruce/70">{t.text}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" aria-label={`Monter ${t.name}`} disabled={i === 0} onClick={() => move(i, -1)} className="grid h-11 w-11 place-items-center rounded-full text-spruce/70 hover:bg-spruce/5 disabled:opacity-25"><Ico d="m6 15 6-6 6 6" size={18} /></button>
                    <button type="button" aria-label={`Descendre ${t.name}`} disabled={i === list.length - 1} onClick={() => move(i, 1)} className="grid h-11 w-11 place-items-center rounded-full text-spruce/70 hover:bg-spruce/5 disabled:opacity-25"><Ico d="m6 9 6 6 6-6" size={18} /></button>
                    <button type="button" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)} className="min-h-11 rounded-full border border-spruce/12 px-4 text-sm font-semibold">{open === t.id ? "Fermer" : "Modifier"}</button>
                  </div>
                </div>
                {open === t.id && <TestimonialForm initial={t} label="Enregistrer" onSave={async (e) => { await testimonialsApi.save(t.id, e); await load(); setOpen(null); }}
                  onDelete={async () => { await testimonialsApi.remove(t.id); await load(); setOpen(null); }} />}
              </li>
            ))}
          </ul>
          <div className="border-t border-spruce/[0.07] px-5 py-4 sm:px-6">
            {open === "+" ? <TestimonialForm initial={NEW} label="Ajouter le témoignage" onSave={async (e) => { await testimonialsApi.create(e); await load(); setOpen(null); }} />
              : <button type="button" onClick={() => setOpen("+")} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-4"><Ico d={ICONS.plus} size={17} />Ajouter un témoignage</button>}
          </div>
        </section>
      )}
    </>
  );
}

function TestimonialForm({ initial, label, onSave, onDelete }: { initial: TestimonialEdit; label: string; onSave: (e: TestimonialEdit) => Promise<void>; onDelete?: () => Promise<void> }) {
  const [f, setF] = useState<TestimonialEdit>({ name: initial.name, detail: initial.detail, text: initial.text, consent: initial.consent, isPublished: initial.isPublished });
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(work: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await work(); } catch (e) { setError(message(e)); setBusy(false); }
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => onSave({ ...f, name: f.name.trim(), detail: f.detail?.trim() || null, text: f.text.trim() })); }} className="mt-3 space-y-3 rounded-2xl bg-spruce/[0.03] p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold">Nom affiché<input value={f.name} maxLength={60} required placeholder="Prénom et initiale" onChange={(e) => setF({ ...f, name: e.target.value })} className={`${input} h-11`} /></label>
        <label className="text-sm font-bold">Précision <span className="font-normal text-spruce/60">(facultatif)</span><input value={f.detail ?? ""} maxLength={80} placeholder="Membre depuis 3 mois" onChange={(e) => setF({ ...f, detail: e.target.value })} className={`${input} h-11`} /></label>
      </div>
      <label className="block text-sm font-bold">Témoignage<textarea value={f.text} rows={4} maxLength={500} required onChange={(e) => setF({ ...f, text: e.target.value })} className={`${input} py-2.5 font-normal leading-relaxed`} /></label>
      <p className="text-right text-[12px] tabular-nums text-spruce/60">{f.text.length} / 500</p>
      <label className="flex cursor-pointer items-start gap-3 text-sm font-semibold">
        <input type="checkbox" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked, isPublished: e.target.checked && f.isPublished })} className="mt-0.5 h-5 w-5 shrink-0 accent-[#3e8e41]" />
        J&apos;ai l&apos;accord écrit de cette personne pour publier son nom et ses mots
      </label>
      <label className={`flex items-start gap-3 text-sm font-semibold ${f.consent ? "cursor-pointer" : "opacity-50"}`}>
        <input type="checkbox" checked={f.isPublished} disabled={!f.consent} onChange={(e) => setF({ ...f, isPublished: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-[#3e8e41]" />
        Publier sur la page d&apos;accueil
      </label>
      {error && <p role="alert" className="rounded-xl bg-[#fbeae6] px-3 py-2 text-[13px] text-[#7a2415]">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy} className="btn-primary min-h-11 !px-5 disabled:opacity-50">{label}</button>
        {onDelete && (sure
          ? <button type="button" disabled={busy} onClick={() => run(onDelete)} className="min-h-11 rounded-full bg-[#a3321f] px-4 text-sm font-semibold text-white">Oui, supprimer pour de bon</button>
          : <button type="button" onClick={() => setSure(true)} className="min-h-11 rounded-full px-3 text-sm font-semibold text-[#a3321f]">Supprimer</button>)}
      </div>
    </form>
  );
}
