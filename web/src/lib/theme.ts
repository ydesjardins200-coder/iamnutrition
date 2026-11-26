// Dark mode for the member app and the pro portal (the public site stays light).
// Choice per device: "auto" follows the phone, or "light" / "dark". Stored in localStorage (a convenience only).

export type ThemeChoice = "auto" | "light" | "dark";
export const THEME_KEY = "iam-theme";

export function readTheme(): ThemeChoice {
  try { const v = localStorage.getItem(THEME_KEY); return v === "light" || v === "dark" ? v : "auto"; } catch { return "auto"; }
}

export function resolveTheme(choice: ThemeChoice): "light" | "dark" {
  if (choice !== "auto") return choice;
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Sets data-theme on <html> and the browser bar color. */
export function applyTheme(choice: ThemeChoice) {
  const t = resolveTheme(choice);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#0c1410" : "#12372a");
}

export function saveTheme(choice: ThemeChoice) {
  try { if (choice === "auto") localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, choice); } catch { /* storage unavailable */ }
  applyTheme(choice);
  window.dispatchEvent(new Event("iam-theme"));
}

/** Inline script for <head>: applies the theme before the first paint on /app and /pro pages (no white flash). */
export const THEME_BOOT = `(function(){try{var p=location.pathname;if(p.indexOf('/app')!==0&&p.indexOf('/pro')!==0&&p.indexOf('/admin')!==0)return;var c=localStorage.getItem('${THEME_KEY}');var d=c==='dark'||(c!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.dataset.theme='dark';}catch(e){}})();`;
