/**
 * Tells our API that a page broke (Admin › Erreurs). Technical facts only: kind of error, message, page, place in our
 * scripts. No account, and the API removes numbers, quoted text and addresses before keeping anything (Law 25).
 * Never throws, never shows anything, and stays quiet about what is not ours: extensions, no network, refused requests.
 */
export const RELEASE = process.env.NEXT_PUBLIC_RELEASE ?? "";
const MAX_PER_VISIT = 10;

export interface Report { kind: string; message: string; path: string; stack: string; version: string }

/** No network, a request the API refused (it logs its own failures), a visitor who left: not a broken page. */
const NOT_A_CRASH = /failed to fetch|load failed|networkerror|network request failed|the operation was aborted|fetch is aborted|^script error\.?$|resizeobserver loop/i;
const NOT_A_CRASH_KIND = new Set(["ApiError", "AbortError", "NotAllowedError", "TimeoutError"]);

/** What to send, or null. fromPage: caught by one of our error screens, so it is ours even without a stack. */
export function toReport(error: unknown, path: string, origin: string, fromPage = false): Report | null {
  const e = error as { name?: unknown; message?: unknown; stack?: unknown } | null | undefined;
  const isError = !!e && typeof e === "object" && typeof e.message === "string";
  // Something thrown that is not an Error may be data: its kind only, never its content.
  const kind = isError && typeof e.name === "string" ? e.name : "Error";
  const message = isError ? String(e.message) : "Valeur lancée sans erreur";
  const stack = isError && typeof e.stack === "string" ? e.stack : "";
  if (NOT_A_CRASH_KIND.has(kind) || NOT_A_CRASH.test(message)) return null;
  if (!fromPage && !stack.includes(`${origin}/_next/`)) return null; // an extension, a script injected by another app
  return { kind, message: message.slice(0, 1000), path: path.split(/[?#]/)[0], stack: stack.slice(0, 5000), version: RELEASE };
}

const sent = new Set<string>();

export function reportError(error: unknown, fromPage = false) {
  try {
    const r = toReport(error, location.pathname, location.origin, fromPage);
    if (!r) return;
    const key = `${r.kind}|${r.message}|${r.path}`;
    if (sent.has(key) || sent.size >= MAX_PER_VISIT) return; // the same crash in a loop is one line
    sent.add(key);
    fetch("/api/errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r), keepalive: true, credentials: "omit" }).catch(() => {});
  } catch { /* the log never makes things worse */ }
}
