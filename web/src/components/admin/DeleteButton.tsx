"use client";

import { useState } from "react";
import { ICONS, Ico } from "@/components/app/ui";

/**
 * Delete in two steps (no browser dialog). The API refuses when the item is in use and says where:
 * that message is shown as is.
 */
export function DeleteButton({ what, onDelete }: { what: string; onDelete: () => Promise<void> }) {
  const [step, setStep] = useState<"idle" | "confirm" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setStep("busy"); setError(null);
    try { await onDelete(); }
    catch (e) { setError(e instanceof Error ? e.message : "La suppression n'a pas fonctionné."); setStep("idle"); }
  }
  return (
    <div className="mt-4 border-t border-spruce/[0.07] pt-4">
      {step === "idle" ? (
        <button type="button" onClick={() => { setStep("confirm"); setError(null); }} className="inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold text-[#a3321f] hover:bg-[#fbeae6]">
          <Ico d={ICONS.trash} size={16} />Supprimer {what}
        </button>
      ) : (
        <div role="group" aria-label={`Supprimer ${what}`} className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">Supprimer pour de bon ?</span>
          <button type="button" disabled={step === "busy"} onClick={go} className="min-h-10 rounded-full bg-[#a3321f] px-4 font-semibold text-white disabled:opacity-50">{step === "busy" ? "Suppression…" : "Oui, supprimer"}</button>
          <button type="button" disabled={step === "busy"} onClick={() => setStep("idle")} className="min-h-10 rounded-full px-3 font-semibold text-spruce/70 hover:bg-spruce/5">Annuler</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 rounded-xl bg-[#fbeae6] px-3 py-2 text-[13px] text-[#7a2415]">{error}</p>}
    </div>
  );
}
