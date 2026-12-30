"use client";

import { useId } from "react";
import { FEELING_LABEL, FEELINGS, MAX_WORDS, type Feeling } from "@/lib/training";

const HINT: Record<Feeling, string> = { Easy: "J'aurais pu en faire plus", Right: "Juste ce qu'il faut", Hard: "Pas fini, ou difficilement" };

/** "C'était comment?": three answers, then a word for the pro if there is one to say. `night`: on the dark screen of the guided session, in both themes. */
export function FeelingPicker({ pro, value, note, night = false, legend = "C'était comment?", onChange, onWriting }: {
  pro: string; value: Feeling | null; note: string; night?: boolean; legend?: string;
  onChange: (f: Feeling | null, note: string) => void; onWriting?: (on: boolean) => void;
}) {
  const id = useId();
  const off = night ? "border-white/25 bg-white/[0.06] hover:bg-white/10" : "border-spruce/15 bg-white hover:border-[#1d4f7a]/50";
  return (
    <fieldset className="min-w-0">
      <legend className="font-display text-lg font-bold">{legend}</legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {FEELINGS.map((f) => (
          <button key={f} type="button" aria-pressed={value === f} title={HINT[f]} onClick={() => onChange(value === f ? null : f, value === f ? "" : note)}
            className={`min-h-12 rounded-2xl border-2 px-1 text-[15px] font-bold transition active:scale-[.97] ${value === f ? (night ? "border-[#d2fc8f] bg-[#d2fc8f] text-[var(--on-lime)]" : "border-[#1d4f7a] bg-[#1d4f7a] text-white") : off}`}>
            {FEELING_LABEL[f]}
          </button>
        ))}
      </div>
      {value && (
        <label htmlFor={id} className="mt-3 block text-sm font-semibold">Un mot pour {pro} (facultatif)
          <input id={id} value={note} maxLength={MAX_WORDS} placeholder="Ex. l'épaule droite travaille fort" autoComplete="off"
            onFocus={() => onWriting?.(true)} onBlur={() => onWriting?.(false)} onChange={(e) => onChange(value, e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
            className={`mt-1 block h-12 w-full rounded-2xl border px-3.5 text-base font-normal outline-none ${night ? "border-white/30 bg-white/[0.06] text-white placeholder:text-white/60 focus:border-[#d2fc8f]" : "border-spruce/15 bg-white focus:border-[#1d4f7a]"}`} />
        </label>
      )}
    </fieldset>
  );
}
