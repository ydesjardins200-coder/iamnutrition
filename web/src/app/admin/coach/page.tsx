"use client";

import { useEffect, useState } from "react";
import { ErrorNote, ICONS, Ico, PageHead, Skeleton } from "@/components/app/ui";
import { contentApi, type CoachTip } from "@/lib/api";

/** The coach's weekly tip, one text per situation. The app picks the situation from the member's week. */
export default function CoachAdmin() {
  const [list, setList] = useState<CoachTip[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => contentApi.coach().then(setList).catch(() => setError("Impossible de charger les conseils."));
  useEffect(() => { load(); }, []);
  return (
    <>
      <PageHead title="Conseils du coach" sub="Le conseil de la semaine sur l'écran Aujourd'hui. L'app choisit la situation selon la semaine du membre ; tu écris le texte." />
      {error && <ErrorNote>{error}</ErrorNote>}
      <p className="mb-4 flex items-start gap-2 rounded-2xl bg-white/80 p-4 text-sm text-spruce/70 ring-1 ring-spruce/[0.05]">
        <Ico d={ICONS.shield} size={17} className="mt-0.5 shrink-0 text-leaf-dark" />
        Un conseil reste simple et positif : pas de diagnostic ni de recommandation médicale. 300 caractères au plus.
      </p>
      {!list ? <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[150px] !rounded-[22px]" />)}</div> : (
        <ul className="space-y-3">{list.map((t) => <TipRow key={t.key} t={t} onSaved={load} onError={setError} />)}</ul>
      )}
    </>
  );
}

function TipRow({ t, onSaved, onError }: { t: CoachTip; onSaved: () => void; onError: (e: string) => void }) {
  const [text, setText] = useState(t.text);
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  async function save(value: string) {
    setState("busy");
    try { await contentApi.saveCoach(t.key, value); setState("saved"); onSaved(); }
    catch (e) { onError(e instanceof Error ? e.message : "L'enregistrement n'a pas fonctionné."); setState("idle"); }
  }
  return (
    <li className="rounded-[22px] bg-white p-5 ring-1 ring-spruce/[0.05]">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-bold">{t.label}</h2>
        {t.custom && <span className="rounded-full bg-[#efe6f2] px-2 py-0.5 text-[11px] font-bold text-[#5a3b65]">Texte de l&apos;équipe</span>}
        {state === "saved" && <span role="status" className="text-[12px] font-semibold text-leaf">Enregistré</span>}
      </div>
      <label className="sr-only" htmlFor={`tip-${t.key}`}>Conseil : {t.label}</label>
      <textarea id={`tip-${t.key}`} value={text} maxLength={300} rows={2} onChange={(e) => { setText(e.target.value); setState("idle"); }}
        className="mt-2 w-full rounded-xl border border-spruce/15 bg-white p-3 text-[15px] leading-relaxed outline-none focus:border-leaf" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" disabled={state === "busy" || text.trim() === t.text} onClick={() => save(text)} className="btn-primary min-h-10 !px-4 disabled:opacity-40">Enregistrer</button>
        {t.custom && <button type="button" disabled={state === "busy"} onClick={() => { setText(t.defaultText); save(""); }} className="min-h-10 rounded-full px-3 text-sm font-semibold text-spruce/60 hover:bg-spruce/5">Revenir au texte d&apos;origine</button>}
        <span className="ml-auto text-[12px] tabular-nums text-spruce/45">{text.length} / 300</span>
      </div>
    </li>
  );
}
