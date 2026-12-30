"use client";

import { useEffect, useRef, useState } from "react";
import { textApi, type Food, type MealType, type PhotoItem } from "@/lib/api";
import { FoodReview } from "./MealPhoto";
import { ICONS, Ico } from "./ui";

const EXAMPLES = [
  "2 œufs brouillés, une rôtie et un café au lait",
  "Un bol de gruau avec une banane",
  "150 g de poulet, du riz brun et des brocolis",
  "Un yogourt grec et une poignée d'amandes",
];

/* Web Speech API (Chrome, Edge, Safari): not in the TypeScript DOM types. */
type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};
function recognitionCtor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * "Dis-le en une phrase": type or speak what you ate; the AI lists the foods and portions, matched to our
 * database, then the same review as the meal photo. Voice is transcribed by the browser; only the text is sent.
 */
export function MealText({ meal, onCancel, onAddMany }: {
  meal: MealType; onCancel: () => void;
  onAddMany: (items: { food: Food; quantity: number; useFridge?: boolean }[], meal: MealType) => Promise<void>;
}) {
  const [text, setText] = useState("");
  const [interim, setInterim] = useState("");
  const [listening, setListening] = useState(false);
  const [voice, setVoice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<PhotoItem[] | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const rec = useRef<Recognition | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { setVoice(!!recognitionCtor()); return () => rec.current?.abort(); }, []);

  function toggleMic() {
    if (listening) { rec.current?.stop(); return; }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "fr-CA"; r.interimResults = true; r.continuous = false;
    const base = text.trim();
    r.onresult = (e) => {
      let fin = "", mid = "";
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) fin += res[0].transcript; else mid += res[0].transcript;
      }
      if (fin) setText((base ? `${base}, ` : "") + fin.trim());
      setInterim(mid);
    };
    r.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") setError("Autorise le micro dans ton navigateur, ou écris ta phrase."); };
    r.onend = () => { setListening(false); setInterim(""); };
    rec.current = r;
    setError(null);
    try { r.start(); setListening(true); } catch { setListening(false); }
  }

  async function analyze() {
    const t = text.trim();
    if (!t) return;
    rec.current?.stop();
    setBusy(true); setError(null);
    try {
      const r = await textApi.parse(t);
      setRemaining(r.remainingToday);
      setItems(r.items);
    } catch (e) { setError(e instanceof Error ? e.message : "L'analyse n'a pas fonctionné."); }
    finally { setBusy(false); }
  }

  if (items) return (
    <FoodReview items={items} meal={meal} remaining={remaining} source="text" onAddMany={onAddMany}
      retry={<><Ico d={ICONS.redo} size={16} />Changer ma phrase</>} onRetry={() => { setItems(null); setTimeout(() => area.current?.focus(), 50); }} />
  );

  if (busy) return (
    <div role="status" className="relative overflow-hidden rounded-[26px] bg-[linear-gradient(140deg,#123a2c,#1f5a47_60%,#2f7a4f)] px-6 py-10 text-white">
      <span aria-hidden className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-[#a6dc8c]/20 blur-2xl" />
      <div className="flex items-center gap-2 text-sm font-semibold text-[#c9e3b8]"><Ico d={ICONS.sparkle} size={18} className="animate-pulse motion-reduce:animate-none" />On lit ton repas…</div>
      <p className="mt-3 font-display text-[1.35rem] font-bold leading-snug">« {text.trim()} »</p>
      <div className="mt-6 space-y-2.5" aria-hidden>
        {[78, 62, 70].map((w, i) => (
          <div key={i} className="h-3 animate-pulse rounded-full bg-white/15 motion-reduce:animate-none" style={{ width: `${w}%`, animationDelay: `${i * 0.15}s` }} />
        ))}
      </div>
    </div>
  );

  const shown = text + (interim ? (text ? " " : "") + interim : "");
  return (
    <div>
      <div className="relative overflow-hidden rounded-[26px] bg-[linear-gradient(140deg,#123a2c,#1f5a47_60%,#2f7a4f)] p-5 text-white shadow-[0_24px_48px_-28px_rgba(18,55,42,.7)]">
        <span aria-hidden className="absolute -right-12 -top-14 h-44 w-44 rounded-full bg-[#a6dc8c]/20 blur-2xl" />
        <span aria-hidden className="absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-[#f2b75a]/15 blur-2xl" />
        <p className="relative flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-[0.08em] text-[#c9e3b8]"><Ico d={ICONS.sparkle} size={16} />En une phrase</p>
        <h3 className="relative mt-1.5 font-display text-[1.45rem] font-bold leading-tight">Qu&apos;est-ce que tu as mangé?</h3>
        {voice && (
          <div className="relative mt-5 flex flex-col items-center">
            <button type="button" onClick={toggleMic} aria-pressed={listening} aria-label={listening ? "Arrêter la dictée" : "Dicter mon repas"}
              className={`app-press relative grid h-[84px] w-[84px] place-items-center rounded-full transition-colors ${listening ? "bg-[#f2b75a] text-spruce" : "bg-white text-spruce"} shadow-[0_12px_32px_-10px_rgba(0,0,0,.45)]`}>
              {listening && <>
                <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-[#f2b75a]/40 motion-reduce:animate-none" />
                <span aria-hidden className="absolute -inset-3 rounded-full border-2 border-[#f2b75a]/40" />
              </>}
              <Ico d={listening ? ICONS.stop : ICONS.mic} size={34} className="relative" />
            </button>
            <p className="mt-3 text-sm text-white/75" aria-live="polite">{listening ? "Je t'écoute… parle naturellement." : "Touche le micro et dis-le comme tu le dirais à un ami."}</p>
          </div>
        )}
        <label className="relative mt-4 block">
          <span className="sr-only">Décris ton repas</span>
          <textarea ref={area} data-autofocus={!voice || undefined} value={shown} maxLength={300} rows={3}
            onChange={(e) => { setText(e.target.value); setInterim(""); }}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); analyze(); } }}
            placeholder="Ex. : 2 œufs brouillés, une rôtie et un café au lait"
            className="w-full resize-none rounded-2xl border border-white/15 bg-white/10 p-4 text-base leading-relaxed text-white outline-none placeholder:text-white/45 focus:border-[#a6dc8c] focus:bg-white/15" />
        </label>
        <button type="button" onClick={analyze} disabled={!text.trim()}
          className="app-press relative mt-3 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#a6dc8c] text-[15px] font-bold text-spruce transition-opacity disabled:opacity-45">
          <Ico d={ICONS.sparkle} size={18} />Trouver mes aliments
        </button>
        <p className="relative mt-3 text-[13px] leading-snug text-white/75">Ta phrase est envoyée à notre fournisseur d&apos;analyse (Anthropic, aux États-Unis). Écris seulement ce que tu as mangé.</p>
      </div>
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">{error}</p>}
      {!text && (
        <>
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.08em] text-spruce/50">Essaie par exemple</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAMPLES.map((x) => (
              <button key={x} type="button" onClick={() => setText(x)} className="app-press rounded-full border border-spruce/12 bg-white px-3.5 py-2 text-left text-sm text-spruce/80 hover:border-leaf/40">« {x} »</button>
            ))}
          </div>
        </>
      )}
      <button type="button" onClick={onCancel} className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />Recherche par nom</button>
    </div>
  );
}
