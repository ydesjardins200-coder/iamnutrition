"use client";

import { useState } from "react";
import { ICONS, Ico } from "@/components/app/ui";
import { contentApi } from "@/lib/api";
import { compressImage } from "@/lib/compressImage";

/** What members see now, a photo of the team's own, and the way back to the site's. The form around it saves. */
export function PhotoField({ url, hint, onChange, onBusy, children }: { url: string | null; hint: string; onChange: (url: string | null) => void; onBusy?: (on: boolean) => void; children: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const work = (on: boolean) => { setBusy(on); onBusy?.(on); };
  async function send(file: File | undefined) {
    if (!file) return;
    work(true); setError(null);
    try { onChange((await contentApi.uploadImage(await compressImage(file, 1000))).url); }
    catch (e) { setError(e instanceof Error ? e.message : "Le téléversement n'a pas fonctionné."); }
    finally { work(false); }
  }
  return (
    <div role="group" aria-label="Photo" className="flex flex-col gap-2">
      {children}
      <div className="flex flex-wrap items-center gap-2">
        <label className={`btn-ghost min-h-11 cursor-pointer border-spruce/15 bg-white !px-4 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-leaf ${busy ? "pointer-events-none opacity-50" : ""}`}>
          <Ico d={ICONS.camera} size={16} />{busy ? "Envoi…" : "Changer la photo"}
          <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { send(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {url?.startsWith("/api/images/") && <button type="button" onClick={() => onChange(null)} className="min-h-11 rounded-full px-3 text-sm font-semibold text-[#a3321f]">Remettre celle du site</button>}
      </div>
      <p className="text-[13px] text-spruce/65">{hint}</p>
      {error && <p role="alert" className="rounded-xl bg-[#fbeae6] px-3 py-2 text-[13px] text-[#7a2415]">{error}</p>}
    </div>
  );
}
