"use client";

import { useState } from "react";
import type { QuestionnaireTemplate } from "@/lib/api";
import { ErrorNote } from "../app/ui";

/** Renders an Excel questionnaire: text questions, then the "cups per day" drinks grid. */
export function QuestionnaireForm({ template, initial, onSave, submitLabel }: {
  template: QuestionnaireTemplate; initial?: Record<string, string>; onSave: (answers: Record<string, string>) => Promise<void>; submitLabel: string;
}) {
  const [a, setA] = useState<Record<string, string>>(initial ?? {});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (id: string, v: string) => setA((x) => ({ ...x, [id]: v }));
  const cups = template.questions.filter((q) => q.type === "cups");
  const firstCup = template.questions.findIndex((q) => q.type === "cups");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try { await onSave(a); setMsg({ ok: true, text: "Enregistré." }); }
    catch (err) { setMsg({ ok: false, text: err instanceof Error ? err.message : "L'enregistrement n'a pas fonctionné." }); }
    finally { setBusy(false); }
  }

  const input = "mt-1.5 block w-full rounded-2xl border border-spruce/15 bg-white px-4 py-3 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15";
  return (
    <form onSubmit={submit} className="space-y-4">
      {template.questions.map((q, i) => {
        if (q.type === "cups") {
          if (i !== firstCup) return null;
          return (
            <fieldset key="cups" className="min-w-0">
              <legend className="text-sm font-bold">Quel type et quelle quantité de liquide bois-tu en moyenne par jour? (en tasses)</legend>
              <div className="mt-2 grid grid-cols-2 gap-3 rounded-2xl bg-spruce/[0.03] p-4 sm:grid-cols-3 lg:grid-cols-5">
                {cups.map((c) => (
                  <label key={c.id} className="text-sm">{c.label.replace(" (tasses par jour)", "")}
                    <input inputMode="decimal" value={a[c.id] ?? ""} onChange={(e) => set(c.id, e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-spruce/15 bg-white px-3 text-center tabular-nums outline-none focus:border-leaf" />
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        return (
          <label key={q.id} className="block text-sm font-bold">{q.label}
            {q.type === "percent"
              ? <span className="mt-1.5 flex items-center gap-2"><input inputMode="numeric" value={a[q.id] ?? ""} onChange={(e) => set(q.id, e.target.value)} className="h-12 w-28 rounded-2xl border border-spruce/15 bg-white px-4 text-center text-lg font-bold outline-none focus:border-leaf" /><span className="font-normal text-spruce/60">%</span></span>
              : <textarea rows={2} maxLength={2000} value={a[q.id] ?? ""} onChange={(e) => set(q.id, e.target.value)} className={input} />}
          </label>
        );
      })}
      {msg && (msg.ok ? <p role="status" className="rounded-xl bg-sprout px-3 py-2 text-sm font-semibold text-[#235c26]">{msg.text}</p> : <ErrorNote>{msg.text}</ErrorNote>)}
      <button className="btn-primary min-h-12 !px-6" disabled={busy}>{busy ? "Enregistrement…" : submitLabel}</button>
    </form>
  );
}
