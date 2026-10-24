"use client";

import { useState } from "react";
import { BodyForm, emptyBody, type BodyValues } from "../BodyForm";
import { ErrorNote } from "../app/ui";
import type { Client, ClientInput } from "@/lib/api";

const field = "mt-1.5 block h-12 w-full rounded-2xl border border-spruce/15 bg-white px-4 text-base outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15";

/** Client file form (creation and edit). */
export function ClientForm({ initial, onSubmit, submitLabel }: { initial?: Client; onSubmit: (c: ClientInput) => Promise<void>; submitLabel: string }) {
  const [firstName, setFirstName] = useState(initial?.firstName ?? "");
  const [lastName, setLastName] = useState(initial?.lastName ?? "");
  const [email, setEmail] = useState(initial?.contactEmail ?? "");
  const [birthDate, setBirthDate] = useState(initial?.birthDate ?? "");
  const [body, setBody] = useState<BodyValues>(initial
    ? { sex: initial.sex, heightCm: initial.heightCm, weightKg: initial.weightKg, activityLevel: initial.activityLevel, goal: initial.goal, exercises: initial.exercises }
    : emptyBody);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const { goalAdjustmentPct: _p, ...rest } = body; void _p;
      await onSubmit({ firstName, lastName: lastName || null, contactEmail: email || null, birthDate, ...rest });
    } catch (err) {
      setError(err instanceof Error ? err.message : "L'enregistrement n'a pas fonctionné.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-bold">Prénom<input className={field} required maxLength={100} value={firstName} onChange={(e) => setFirstName(e.target.value)} data-autofocus /></label>
        <label className="text-sm font-bold">Nom<input className={field} maxLength={100} value={lastName} onChange={(e) => setLastName(e.target.value)} /></label>
        <label className="text-sm font-bold">Courriel <span className="font-normal text-spruce/50">(facultatif)</span><input className={field} type="email" maxLength={256} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="text-sm font-bold">Date de naissance<input className={field} type="date" required value={birthDate} onChange={(e) => setBirthDate(e.target.value)} /></label>
      </div>
      <BodyForm value={body} onChange={setBody} />
      <p className="text-xs text-spruce/55">Tu es responsable des renseignements de tes clients (Loi 25) : n&apos;inscris que ce qui est utile au suivi, avec leur consentement.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
      <button className="btn-primary min-h-12 w-full justify-center" disabled={busy}>{busy ? "Enregistrement…" : submitLabel}</button>
    </form>
  );
}
