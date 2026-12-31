import { expect, test, type Page } from "@playwright/test";
import { makePremium, member, PASSWORD, sql } from "./helpers";

/** Past the first week, whose card the page waits for. */
const settled = (email: string) => sql(`update "AspNetUsers" set "CreatedAt" = now() - interval '40 days' where "Email" = '${email}'`);
const kept = (page: Page) => expect.poll(() => page.evaluate(async () => [!!(await caches.match("/app")), localStorage.getItem("iam.off.first")]), { timeout: 20_000 }).toEqual([true, "false"]);
/** Holds the answers of the API until released. */
async function hold(page: Page, url: string) {
  let release = () => {};
  const until = new Promise<void>((r) => { release = r; });
  await page.route(url, async (route) => { await until; await route.continue().catch(() => {}); });
  return release;
}

test("l'app s'ouvre sur la dernière journée vue, puis se met à jour; rien ne s'enregistre avant", async ({ page }) => {
  const email = await member(page.request, "ouverture");
  settled(email);
  await page.goto("/app");
  const water = page.getByRole("group", { name: "Eau", exact: true });
  await expect(water).toBeVisible();
  await kept(page);
  // Meanwhile, on another device: three glasses.
  const day = await page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  expect((await page.request.put(`/api/habits/${day}`, { data: { waterCups: 3, done: [] } })).ok()).toBeTruthy();
  const release = await hold(page, "**/api/**");
  await page.reload();
  await expect(page.getByRole("heading", { name: /Julie/ })).toBeVisible();
  await expect(water.locator("b")).toHaveText("0");
  // Not yet: a tap now would send the old day over the three glasses.
  await expect(page.locator("#habitudes")).toHaveAttribute("inert", "");
  // The weight is not kept on the device.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("iam.off.dash")!).latestWeightKg)).toBeNull();
  release();
  await expect(water.locator("b")).toHaveText("3");
  await expect(page.locator("#habitudes")).not.toHaveAttribute("inert", "");
  await water.getByRole("button", { name: "Ajouter un verre" }).click();
  await expect(water).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(water.locator("b")).toHaveText("4");
  await expect(page.locator("#habitudes")).not.toHaveAttribute("inert", "");
});

test("un droit gagné ailleurs : la page s'ouvre de nouveau avec la bonne réponse", async ({ page }) => {
  const email = await member(page.request, "ouverture-premium");
  settled(email);
  await page.goto("/app");
  await kept(page);
  makePremium(email);
  await page.goto("/app/plans");
  await expect(page.getByRole("link", { name: /Voir Premium|Passer à Premium/ })).toHaveCount(0);
  await page.goto("/app");
  await expect(page.getByText("plans de repas Premium")).toHaveCount(0);
});

test("même téléphone, autre personne : jamais la journée de la précédente", async ({ page }) => {
  settled(await member(page.request, "ouverture-a", { firstName: "Alice" }));
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: /Alice/ })).toBeVisible();
  await kept(page);
  // Alice's session runs out without a logout; Bruno signs in on the login page.
  await page.context().clearCookies();
  const bruno = await member(page.request, "ouverture-b", { firstName: "Bruno" });
  await page.context().clearCookies();
  await page.goto("/connexion");
  await page.getByLabel("Courriel").fill(bruno);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  const seen: string[] = [];
  await page.exposeFunction("vu", (t: string) => { seen.push(t); });
  await page.addInitScript(() => new MutationObserver(() => { if (document.body?.innerText.includes("Alice")) (window as unknown as { vu: (t: string) => void }).vu("Alice"); }).observe(document, { childList: true, subtree: true }));
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: /Bruno/ })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: /Bruno/ })).toBeVisible();
  expect(seen).toEqual([]);
});

test("après la déconnexion, l'app ouvre la page de connexion et ne garde rien", async ({ page }) => {
  settled(await member(page.request, "ouverture-sortie"));
  await page.goto("/app");
  await kept(page);
  await page.goto("/app/compte");
  await page.getByRole("button", { name: /Mon compte|Menu|Julie/ }).first().click();
  await page.getByRole("button", { name: "Déconnexion" }).or(page.getByRole("menuitem", { name: "Déconnexion" })).click();
  await expect(page).toHaveURL(/\/($|connexion)/);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("iam.off.")))).toEqual([]);
  await expect.poll(() => page.evaluate(async () => !!(await caches.match("/app")))).toBe(false);
  await page.goto("/app");
  await expect(page).toHaveURL(/\/connexion/);
});

test("nouvelle version du site : la copie gardée se remplace derrière la page", async ({ page }) => {
  settled(await member(page.request, "ouverture-version"));
  await page.goto("/app");
  await kept(page);
  // As if the copy dated from the version before.
  const old = () => page.evaluate(async () => (await (await caches.match("/app"))!.text()).includes("/_next/static/ancien.js"));
  await page.evaluate(async () => {
    const c = await caches.open((await caches.keys()).find((k) => k.startsWith("iam-static"))!);
    const html = await (await c.match("/app"))!.text();
    await c.put("/app", new Response(html.replace("</body>", "<!-- /_next/static/ancien.js --></body>"), { headers: { "Content-Type": "text/html; charset=utf-8" } }));
  });
  expect(await old()).toBe(true);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: /Julie/ })).toBeVisible();
  await expect.poll(old).toBe(false);
});
