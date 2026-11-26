"use client";

import { useEffect, useState } from "react";
import { flushQueue } from "@/lib/api";
import { isDown, offline } from "@/lib/offline";
import { ICONS, Ico } from "./ui";

/** Network state and number of adds waiting to be sent (see lib/offline.ts). */
export function useOffline() {
  const [state, setState] = useState({ down: false, pending: 0 });
  useEffect(() => {
    const read = () => setState({ down: isDown(), pending: offline.queue().length });
    read();
    for (const e of ["iam-offline", "online", "offline"]) window.addEventListener(e, read);
    return () => { for (const e of ["iam-offline", "online", "offline"]) window.removeEventListener(e, read); };
  }, []);
  return state;
}

/** Runs once per page load: `fn` again each time adds made offline have been sent (the day changed on the server). */
export function useSynced(fn: () => void) {
  useEffect(() => {
    window.addEventListener("iam-synced", fn);
    return () => window.removeEventListener("iam-synced", fn);
  }, [fn]);
}

/**
 * Member area: says when the app works without network, sends the waiting adds when it is back
 * (network back, app back in front, every 30 s while some wait), and asks the service worker to keep
 * Aujourd'hui and the Journal ready for the next time without network.
 */
export function OfflineBar() {
  const { down, pending } = useOffline();
  const [sent, setSent] = useState(0);

  useEffect(() => {
    const flush = () => { if (offline.queue().length > 0) flushQueue(); };
    const visible = () => { if (document.visibilityState === "visible") flush(); };
    const done = (e: Event) => setSent((e as CustomEvent<{ sent: number }>).detail?.sent ?? 0);
    flush();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("iam-synced", done);
    const t = setInterval(flush, 30_000);
    if ("serviceWorker" in navigator) navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: "warm" })).catch(() => {});
    return () => { window.removeEventListener("online", flush); document.removeEventListener("visibilitychange", visible); window.removeEventListener("iam-synced", done); clearInterval(t); };
  }, []);
  useEffect(() => { if (!sent) return; const t = setTimeout(() => setSent(0), 5000); return () => clearTimeout(t); }, [sent]);

  const n = (k: number) => `${k} ajout${k > 1 ? "s" : ""}`;
  if (down) return (
    <p role="status" className="relative z-10 mb-4 flex items-start gap-3 rounded-2xl bg-[#fdf1dc] px-4 py-3 text-sm text-[#5c3a0a]">
      <Ico d={ICONS.shield} size={18} className="mt-0.5 shrink-0" />
      <span><strong>Hors ligne.</strong> Tu peux noter tes repas avec tes aliments récents et favoris.{" "}
        {pending > 0 ? `${n(pending)} en attente : ${pending > 1 ? "ils partiront" : "il partira"} au retour du réseau.` : "Ils seront envoyés au retour du réseau."}</span>
    </p>
  );
  if (pending > 0) return (
    <p role="status" className="relative z-10 mb-4 flex items-center justify-between gap-3 rounded-2xl bg-[#e3f0fa] px-4 py-3 text-sm text-[#143a5c]">
      <span>Envoi de {n(pending)} en attente…</span>
      <button type="button" onClick={() => flushQueue()} className="min-h-9 rounded-full bg-white/70 px-3 font-semibold">Envoyer</button>
    </p>
  );
  if (sent > 0) return (
    <p role="status" className="relative z-10 mb-4 flex items-center gap-2 rounded-2xl bg-sprout px-4 py-3 text-sm font-semibold text-spruce">
      <Ico d={ICONS.check} size={17} />{n(sent)} envoyé{sent > 1 ? "s" : ""} : ton journal est à jour.
    </p>
  );
  return null;
}
