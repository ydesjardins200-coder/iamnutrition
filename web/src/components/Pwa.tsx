"use client";

import { useEffect, useState } from "react";

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global { interface Window { __iamInstall?: PromptEvent | null } }

/** Registers the service worker (production) and keeps the browser's install prompt for later. */
export function PwaRegister() {
  useEffect(() => {
    const keep = (e: Event) => { e.preventDefault(); window.__iamInstall = e as PromptEvent; window.dispatchEvent(new Event("iam-install-ready")); };
    const done = () => { window.__iamInstall = null; window.dispatchEvent(new Event("iam-install-ready")); };
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", done);
    // The page came from the copy kept on the device, and the site has a new version since. The next opening has it; a page left open
    // takes it when the member leaves the app, unless something is open or being typed.
    let stale = false;
    const news = (e: MessageEvent) => { if (e.data?.type === "new-version") stale = true; };
    const away = () => {
      const busy = document.querySelector("[role=dialog]") || document.activeElement?.matches("input, textarea, select");
      if (stale && document.visibilityState === "hidden" && !busy && /^\/app(\/journal)?\/?$/.test(location.pathname)) location.reload();
    };
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", news);
    document.addEventListener("visibilitychange", away);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    return () => {
      if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("message", news);
      document.removeEventListener("visibilitychange", away); window.removeEventListener("beforeinstallprompt", keep); window.removeEventListener("appinstalled", done); };
  }, []);
  return null;
}

export type InstallMode = "installed" | "prompt" | "ios" | "unsupported";

/** How this device can install the app: browser prompt (Android, Chrome, Edge), Safari share menu (iPhone/iPad), or not at all. */
export function useInstall() {
  const [mode, setMode] = useState<InstallMode>("unsupported");
  useEffect(() => {
    const compute = () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (standalone) return setMode("installed");
      if (window.__iamInstall) return setMode("prompt");
      const ua = navigator.userAgent;
      const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
      setMode(ios ? "ios" : "unsupported");
    };
    compute();
    window.addEventListener("iam-install-ready", compute);
    return () => window.removeEventListener("iam-install-ready", compute);
  }, []);
  const install = async () => {
    const e = window.__iamInstall;
    if (!e) return false;
    await e.prompt();
    const { outcome } = await e.userChoice;
    window.__iamInstall = null;
    if (outcome === "accepted") setMode("installed");
    return outcome === "accepted";
  };
  return { mode, install };
}
