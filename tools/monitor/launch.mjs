// Read-only preflight. Draft content and sandbox billing are expected before launch.
import { targets } from "./check.mjs";
const root = targets()[0][1];
const pages = [
  ["conditions", "Conditions finalisées", s => !/Version préliminaire|\[NOM |\[POLITIQUE |\[DÉLAI /.test(s)],
  ["confidentialite", "Confidentialité finalisée", s => !/Version préliminaire|\[NOM |\[COURRIEL/.test(s)],
  ["contact", "Contact par courriel", s => /href="mailto:[^"]+@/i.test(s)],
  ["api/billing/config", "Caisse hors bac à sable", s => {
    const c = JSON.parse(s);
    return c.testMode === false && !!c.publishableKey;
  }],
  ["sitemap.xml", "Domaine final dans le plan du site", s => !root.includes(".netlify.app") && s.includes("<loc>" + root)]
];
let pending = 0;
for (const [path, name, ready] of pages) {
  try {
    const res = await fetch(root + path, { signal: AbortSignal.timeout(15000), redirect: "error", cache: "no-store" });
    if (res.status !== 200) throw new Error();
    const text = await res.text();
    if (!path.includes("/") && !path.endsWith(".xml") && !/<h1\b/i.test(text)) throw new Error();
    const ok = ready(text.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ""));
    console.log((ok ? "Signal présent" : "À vérifier") + " — " + name);
    if (!ok) pending++;
  } catch {
    console.log("Lecture impossible — " + name);
    process.exitCode = 1;
  }
}
if (pending && process.argv.includes("--strict")) process.exitCode = 1;
