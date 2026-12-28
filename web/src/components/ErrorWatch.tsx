"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/errorReport";

/** Errors outside the drawing of a page (a tap, a timer, a promise). Those of the page itself reach ErrorScreen. */
export function ErrorWatch() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => reportError(e.error);
    const onReject = (e: PromiseRejectionEvent) => reportError(e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onReject); };
  }, []);
  return null;
}
