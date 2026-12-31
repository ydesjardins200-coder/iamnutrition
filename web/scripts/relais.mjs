// How long an API call takes through the site, and straight to the API, and what goes through: only public routes, no account.
const site = process.argv[2] ?? "https://iamnutrition.netlify.app", api = "https://iamnutrition-production.up.railway.app";
const median = (l) => l.sort((a, b) => a - b)[Math.floor(l.length / 2)];
async function time(url, init) {
  const all = [];
  for (let i = 0; i < 12; i++) {
    const t = performance.now(); const r = await fetch(url, { cache: "no-store", ...init }); await r.arrayBuffer(); all.push(Math.round(performance.now() - t));
    if (i === 0) console.log("  ", r.status, r.headers.get("server"), (r.headers.get("x-nf-request-id") ? "netlify" : ""), r.headers.get("x-railway-edge") ?? "", r.headers.get("cache-status") ?? "");
  }
  return `premier ${all[0]} ms, médiane ${median(all.slice(1))} ms, max ${Math.max(...all.slice(1))} ms`;
}
// A deploy preview: wait until it carries the relay at the edge.
if (process.argv[2]) for (let i = 0; i < 40; i++) {
  const r = await fetch(site + "/api/meta/activity-levels").catch(() => null);
  if (r?.headers.get("x-iam-relay")) break;
  await new Promise((f) => setTimeout(f, 15000));
}
{ const r = await fetch(site + "/api/meta/activity-levels"); console.log("RELAIS marque :", r.headers.get("x-iam-relay"), r.status, r.headers.get("x-railway-edge"), r.headers.get("content-security-policy") ? "csp" : "sans csp"); }
// What the relay must let through: a posted body, a refusal with its message, and the session cookie (here, the one that ends it).
{
  const post = (path, body) => fetch(site + path, { method: "POST", redirect: "manual", headers: { "content-type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const calc = await post("/api/calc", { age: 34, sex: "F", activityLevel: "Active", goal: "Lose", weightKg: 70, heightCm: 165, exercises: [] });
  const kcal = (await calc.json()).targetKcal;
  const login = await post("/api/auth/login?useCookies=true", { email: "personne@example.com", password: "Incorrect-1" });
  const out = await post("/api/auth/logout");
  console.log("RELAIS envoi :", calc.status, kcal, "· refus :", login.status, (await login.text()).slice(0, 90), "· témoin :", out.status, (out.headers.getSetCookie()[0] ?? "aucun").replace(/=[^;]*/, "=…").slice(0, 120));
  if (calc.status !== 200 || login.status !== 401 || !out.headers.getSetCookie().length) process.exitCode = 1;
}
console.log("RUNNER", (await (await fetch("https://ipinfo.io/json")).json()).region);
for (const [name, url] of [["api direct, sans base", api + "/health"], ["api direct, avec base", api + "/health/ready"], ["api direct, meta", api + "/api/meta/activity-levels"], ["par le site, meta", site + "/api/meta/activity-levels"], ["par le site, me 401", site + "/api/me"], ["api direct, me 401", api + "/api/me"], ["page statique", site + "/connexion"], ["fichier statique", site + "/icon.svg"]]) console.log("RELAIS", name, "·", await time(url));
console.log("RELAIS page /app (visiteur avec témoin vide) ·", await time(site + "/app", { headers: { cookie: "iam_session=x" }, redirect: "manual" }));
