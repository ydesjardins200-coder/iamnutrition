"use client";

import { useState } from "react";
import { ExercisePicker } from "@/components/training/ExercisePicker";
import { ApiError, type Client } from "@/lib/api";
import { WATCH_TITLE, adjustments } from "@/lib/followUp";
import { DAY_LONG, MAX_WORDS, doseText, loadText, proTrainingApi, type ExerciseInfo, type WatchRow } from "@/lib/training";
import { Card, ErrorNote, ICONS, Ico } from "../app/ui";

/** What deserves a look in the client's sessions. Each one: the changes proposed, and the pro who decides. */
export function WatchList({ client, rows, onDone }: { client: Client; rows: WatchRow[]; onDone: () => void }) {
  const [said, setSaid] = useState<string | null>(null);
  if (rows.length === 0 && !said) return null;
  return (
    <section aria-labelledby="regarder" className="flex flex-col gap-3">
      <h2 id="regarder" className="font-display text-xl font-bold">À regarder</h2>
      {said && <p role="status" className="rounded-2xl bg-sprout-2 px-4 py-3 text-sm font-semibold">{said}</p>}
      {rows.map((w) => <Watch key={`${w.planId}-${w.exerciseId}`} client={client} w={w} onDone={(text) => { setSaid(text); onDone(); }} />)}
    </section>
  );
}

function Watch({ client, w, onDone }: { client: Client; w: WatchRow; onDone: (said: string) => void }) {
  const unit = client.unitSystem, name = client.firstName;
  const options = adjustments(w, unit);
  const [picked, setPicked] = useState<string | null>(null);
  const [other, setOther] = useState<ExerciseInfo | null>(null);
  const [picking, setPicking] = useState(false);
  const [word, setWord] = useState(w.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(changing: boolean) {
    setBusy(true); setError(null);
    const change = picked === "swap" ? { replaceWithId: other!.id } : options.find((o) => o.id === picked)?.change;
    try {
      await proTrainingApi(client.id).adjust(w.planId, changing ? { exerciseId: w.exerciseId, itemIds: w.itemIds, ...change, note: word } : { exerciseId: w.exerciseId });
      onDone(changing ? `C'est changé. ${name} le verra à sa prochaine séance.` : `${w.name} : laissé tel quel.`);
    } catch (e) { setError(e instanceof ApiError ? e.message : "Impossible d'enregistrer. Réessaie."); setBusy(false); }
  }
  const choice = (on: boolean) => `min-h-16 flex-1 basis-44 rounded-2xl border-2 px-4 py-2.5 text-left ${on ? "border-[#1d4f7a] bg-[#e3f0fa]" : "border-spruce/10 bg-white hover:border-[#1d4f7a]/40"}`;
  const pick = (id: string) => { setPicked(id); setWord(id === "swap" ? "" : w.note ?? ""); };
  return (
    <Card>
      <h3 className="font-display text-lg font-bold leading-snug">{w.name}{"\u00a0"}: {WATCH_TITLE[w.kind]}</h3>
      <p className="mt-0.5 text-sm text-spruce/70">{doseText(w.measure, w.sets, w.amount)}{w.weightKg ? ` à ${loadText(w.weightKg, unit)}` : ""} · {w.days.map((d) => DAY_LONG[d].toLowerCase()).join(", ")}</p>
      {w.said && <p className="mt-2 text-sm [overflow-wrap:anywhere]"><b>{name}</b> : « {w.said} »</p>}
      <div role="group" aria-label={`Ce que tu changes : ${w.name}`} className="mt-4 flex flex-wrap gap-2">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={picked === o.id} onClick={() => pick(o.id)} className={choice(picked === o.id)}>
            <span className="block font-bold">{o.title}</span><span className="text-sm text-spruce/65">{o.sub}</span>
          </button>
        ))}
        <button type="button" aria-pressed={picked === "swap"} onClick={() => setPicking(true)} className={choice(picked === "swap")}>
          <span className="block font-bold">Remplacer l&apos;exercice</span><span className="text-sm text-spruce/65">{picked === "swap" && other ? `Par : ${other.name}` : "Tu choisis lequel"}</span>
        </button>
      </div>
      {picked && (
        <label className="mt-4 block text-sm font-bold">Un mot pour {name}
          <input value={word} maxLength={MAX_WORDS} onChange={(e) => setWord(e.target.value)} placeholder="Ex. coudes plus près du corps" className="mt-1 block h-12 w-full rounded-xl border border-spruce/15 bg-white px-3 text-base font-normal outline-none focus:border-leaf" />
          <span className="mt-1 block font-normal text-spruce/65">Affiché sous l&apos;exercice, dans sa séance.</span>
        </label>
      )}
      {error && <div className="mt-3"><ErrorNote>{error}</ErrorNote></div>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" disabled={busy || !picked} onClick={() => send(true)} className="btn-primary min-h-11 !px-5 disabled:opacity-50">Changer et prévenir {name}</button>
        <button type="button" disabled={busy} onClick={() => send(false)} className="btn-ghost min-h-11 border-spruce/15 bg-white !px-5"><Ico d={ICONS.check} size={18} />C&apos;est vu, ne rien changer</button>
      </div>
      <ExercisePicker open={picking} title={`Remplacer ${w.name}`} onClose={() => setPicking(false)} onPick={(e) => { setPicking(false); setOther(e); pick("swap"); }} />
    </Card>
  );
}
