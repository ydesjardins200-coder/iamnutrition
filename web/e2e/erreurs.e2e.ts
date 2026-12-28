import { expect, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin, member } from "./helpers";

test("une page qui brise : écran en français, puis l'erreur dans l'admin, sans rien sur le membre", async ({ page }) => {
  await member(page.request, "brise");
  // Today receives an answer it cannot draw (the list of habits is missing).
  await page.route("**/api/dashboard?*", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), habits: {} } });
  });
  const reported = page.waitForRequest((r) => r.url().endsWith("/api/errors") && r.method() === "POST");
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Cette page n'a pas pu s'afficher." })).toBeVisible();
  await expect(page.getByText(/Application error/)).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Mon espace" }).last()).toBeVisible(); // the menu is still there
  await expectNoOverflow(page);
  const body = (await reported).postData() ?? "";
  expect(JSON.parse(body)).toMatchObject({ kind: "TypeError", path: "/app" });
  expect(body).not.toContain("Julie");
  expect((await (await reported).allHeaders()).cookie).toBeUndefined(); // sent without the session

  // The page is well again: the button reloads it.
  await page.unroute("**/api/dashboard?*");
  await page.getByRole("button", { name: "Recharger la page" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Julie.");

  // Admin › Erreurs.
  await loginAdmin(page.request);
  await page.goto("/admin/erreurs");
  const row = page.getByRole("listitem").filter({ hasText: "TypeError" }).filter({ hasText: "reading 'filter'" }).first();
  await expect(async () => { await page.reload(); await expect(row).toBeVisible({ timeout: 2000 }); }).toPass();
  await expect(row).toContainText("Site");
  await expect(row).toContainText("Chrome · Android");
  await row.getByText("Où dans le code").click();
  await expect(row).toContainText(/app\/app\/page\.js:\d+:\d+/);
  await expectNoOverflow(page);
  const title = await row.getByRole("heading").innerText();
  await row.getByRole("button", { name: "Marquer comme réglée" }).click();
  await page.getByRole("button", { name: /^Réglées/ }).click();
  await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
});

test("une erreur hors de la page est signalée une fois; le réseau et les extensions, jamais", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (r) => { if (r.url().endsWith("/api/errors")) sent.push(r.postData() ?? ""); });
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => {
    const crash = (name: string, message: string, stack: string) => setTimeout(() => { throw Object.assign(new Error(message), { name, stack }); });
    const ours = `at r (${location.origin}/_next/static/chunks/app/page-0a1b2c3d4e5f.js:1:2)`;
    crash("TypeError", "essai e2e", ours); crash("TypeError", "essai e2e", ours);
    crash("TypeError", "extension", "at chrome-extension://abc/x.js:1:1");
    crash("TypeError", "Failed to fetch", ours);
  });
  await expect.poll(() => sent.length).toBe(1);
  await page.waitForTimeout(500);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain("essai e2e");
});

test("compte impossible à charger : l'app le dit, au lieu d'attendre sans fin", async ({ page }) => {
  await member(page.request, "panne");
  await page.route("**/api/me", (route) => route.fulfill({ status: 500, contentType: "application/problem+json", body: "{}" }));
  await page.goto("/app");
  await expect(page.getByRole("button", { name: "Recharger la page" })).toBeVisible();
  await expect(page.getByText("Chargement…")).toHaveCount(0);
});

test("les erreurs sont réservées à l'administration", async ({ page }) => {
  await member(page.request, "curieuse");
  expect((await page.request.get("/api/admin/errors")).status()).toBe(403);
});
