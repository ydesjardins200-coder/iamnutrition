"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, type Food } from "@/lib/api";
import { ICONS, Ico } from "./ui";

type Controls = { stop: () => void };

/**
 * Reads an EAN/UPC barcode with the camera (or typed by hand), then looks the product up:
 * our database first, then Open Food Facts. Nothing is recorded or sent except the barcode number.
 */
export function BarcodeScanner({ onFood, onCode, continuous = false, onCancel, cancelLabel = "Recherche par nom" }: {
  onFood?: (f: Food) => void;
  /** Handles the code itself (instead of the food lookup); throws to show an error. */
  onCode?: (code: string) => Promise<void>;
  /** Keep scanning after each product (e.g. unpacking groceries). */
  continuous?: boolean;
  onCancel: () => void;
  cancelLabel?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const controls = useRef<Controls | null>(null);
  const [mode, setMode] = useState<"camera" | "manual">("camera");
  const [attempt, setAttempt] = useState(0);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const last = useRef<{ code: string; at: number } | null>(null);

  const lookup = useCallback(async (raw: string) => {
    const c = raw.replace(/\D/g, "");
    if (!/^(\d{8}|\d{12,14})$/.test(c)) { setError("Le code doit contenir 8, 12, 13 ou 14 chiffres."); return; }
    // The same package still in front of the camera: ignore it for a few seconds.
    if (continuous && last.current?.code === c && Date.now() - last.current.at < 4000) { setTimeout(() => setAttempt((n) => n + 1), 800); return; }
    setBusy(true); setError(null);
    try {
      if (onCode) await onCode(c); else onFood?.(await api.barcode(c));
      if (continuous) { last.current = { code: c, at: Date.now() }; setBusy(false); setCode(""); setTimeout(() => setAttempt((n) => n + 1), 1200); }
    }
    catch (e) { setError(e instanceof Error ? e.message : "La recherche n'a pas fonctionné."); setBusy(false); }
  }, [onFood, onCode, continuous]);

  useEffect(() => {
    if (mode !== "camera") return;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setHint("La caméra n'est pas disponible sur cet appareil. Entre le code à la main."); setMode("manual"); return; }
      try {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]]]);
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });
        const c = await reader.decodeFromConstraints({ video: { facingMode: { ideal: "environment" } }, audio: false }, video.current ?? undefined, (result, _err, ctl) => {
          if (!result) return;
          ctl.stop();
          navigator.vibrate?.(40);
          setCode(result.getText());
          lookup(result.getText());
        });
        if (cancelled) c.stop(); else controls.current = c;
      } catch (e) {
        if (cancelled) return;
        const name = e instanceof DOMException ? e.name : "";
        setHint(name === "NotAllowedError" ? "L'accès à la caméra est refusé. Autorise-le dans les réglages du navigateur, ou entre le code à la main."
          : name === "NotFoundError" ? "Aucune caméra trouvée. Entre le code à la main." : "La caméra n'a pas pu démarrer. Entre le code à la main.");
        setMode("manual");
      }
    })();
    return () => { cancelled = true; controls.current?.stop(); controls.current = null; };
  }, [mode, attempt, lookup]);

  return (
    <div>
      {mode === "camera" ? (
        <div className="relative overflow-hidden rounded-2xl bg-spruce">
          <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" aria-label="Aperçu de la caméra" />
          <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-xl border-2 border-white/90 shadow-[0_0_0_999px_rgba(18,55,42,.35)]" aria-hidden />
          <p className="absolute inset-x-0 bottom-3 text-center text-sm font-semibold text-white" role="status">{busy ? "Recherche du produit…" : "Place le code-barres dans le cadre"}</p>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); lookup(code); }} className="space-y-3">
          {hint && <p className="rounded-xl bg-spruce/[0.04] px-4 py-3 text-sm text-spruce/75">{hint}</p>}
          <label className="block text-sm font-bold">Numéro sous le code-barres
            <input data-autofocus inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ex. 0055000000017"
              className="mt-1.5 h-[52px] w-full rounded-2xl border border-spruce/15 bg-white px-4 text-lg tracking-wider outline-none focus:border-leaf focus:ring-4 focus:ring-leaf/15" />
          </label>
          <button type="submit" disabled={busy} className="btn-primary min-h-12 w-full justify-center">{busy ? "Recherche…" : "Chercher le produit"}</button>
        </form>
      )}

      {error && (
        <div role="alert" className="mt-3 rounded-xl bg-[#fbeceb] px-4 py-3 text-sm text-[#8a2a20]">
          {error}
          {mode === "camera" && <button type="button" onClick={() => { setError(null); setBusy(false); setAttempt((n) => n + 1); }} className="ml-2 font-semibold underline">Scanner à nouveau</button>}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={onCancel} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-leaf"><Ico d={ICONS.chevL} size={16} />{cancelLabel}</button>
        <button type="button" onClick={() => { setError(null); setBusy(false); setMode(mode === "camera" ? "manual" : "camera"); setAttempt((n) => n + 1); }}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-spruce/70 hover:text-spruce">
          <Ico d={mode === "camera" ? ICONS.form : ICONS.camera} size={16} />{mode === "camera" ? "Entrer le code à la main" : "Utiliser la caméra"}
        </button>
      </div>
      <p className="mt-3 text-xs text-spruce/50">Produits emballés : données d&apos;<a href="https://world.openfoodfacts.org" target="_blank" rel="noopener" className="underline">Open Food Facts</a> (licence ODbL). Vérifie les valeurs sur l&apos;emballage.</p>
    </div>
  );
}
