"use client";

import { useEffect } from "react";
import { applyTheme, readTheme } from "@/lib/theme";

/** Keeps the member app / pro portal in the chosen theme (follows the phone in "auto"); back to light when leaving. */
export function ThemeSync() {
  useEffect(() => {
    const sync = () => applyTheme(readTheme());
    sync();
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener("change", sync);
    window.addEventListener("iam-theme", sync);
    return () => {
      mq?.removeEventListener("change", sync);
      window.removeEventListener("iam-theme", sync);
      delete document.documentElement.dataset.theme;
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#12372a");
    };
  }, []);
  return null;
}
