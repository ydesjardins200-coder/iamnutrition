import { setTimeout as pause } from "node:timers/promises";
import { pathToFileURL } from "node:url";

function origin(value) {
  const u = new URL(value);
  if (u.protocol !== "https:" || u.username || u.password || u.pathname !== "/" || u.search || u.hash)
    throw new Error("Origine HTTPS invalide");
  return u.origin;
}

export function targets(env = process.env) {
  const web = origin(env.PROD_WEB_URL || "https://iamnutrition.netlify.app");
  const api = origin(env.PROD_API_URL || "https://iamnutrition-production.up.railway.app");
  return [
    ["Site", web + "/", "I AM NUTRITION", text => /<h1\b/i.test(text) && /I AM NUTRITION/i.test(text)],
    ["Base et API", api + "/health/ready", '"database":"ok"', text => JSON.parse(text).database === "ok"],
    ["Relais", web + "/api/meta/activity-levels", "Sedentary", text => {
      const rows = JSON.parse(text);
      return Array.isArray(rows) && rows.some(x => x.code === "Sedentary");
    }]
  ];
}

export async function check([name, url, , valid], get = fetch, wait = pause) {
  let reason;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await get(url, { signal: AbortSignal.timeout(15000), redirect: "error", cache: "no-store" });
      if (res.status !== 200) {
        reason = "HTTP " + res.status;
        await res.body?.cancel();
      } else {
        const text = await res.text();
        if (valid(text)) return { name, ok: true, attempt };
        reason = "contenu inattendu";
      }
    } catch (e) {
      reason = e instanceof SyntaxError ? "JSON invalide" : e.name === "TimeoutError" ? "délai dépassé" : "connexion impossible";
    }
    if (attempt === 1) await wait(5000);
  }
  return { name, ok: false, reason };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const list = targets();
  if (process.argv.includes("--config")) {
    console.log(JSON.stringify(list.map(([name, url, keyword]) =>
      ({ name, url, intervalSeconds: 300, expectedStatus: 200, alertIfMissing: keyword })), null, 2));
  } else {
    const probes = await Promise.all(list.map(t => check(t)));
    console.log(JSON.stringify({ at: new Date().toISOString(), probes }));
    if (probes.some(p => !p.ok)) process.exitCode = 1;
  }
}
