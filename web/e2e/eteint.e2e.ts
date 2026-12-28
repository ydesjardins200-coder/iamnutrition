import { expect, test } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

/**
 * Features whose provider is switched off on the server (no key configured, as in production before the key is
 * set) are hidden, never shown as a Premium lock: a lock would lead a free member to pay for something that does
 * not work. This API runs with the fake provider (everything on), so /api/me is answered here as a server
 * without a key would answer it.
 */
test("fonctions éteintes sur le serveur : ni offertes ni verrouillées dans le menu « + » et la recherche", async ({ page }) => {
  await member(page.request, "eteint");

  // With the provider on: the three are offered to a free member, behind the Premium lock.
  await page.goto("/app");
  await page.getByRole("button", { name: /^Ajouter : aliment, scan, photo, étiquette/ }).click();
  let menu = page.getByRole("dialog", { name: "Ajouter" });
  await expect(menu.getByRole("link", { name: /Photo du repas/ })).toContainText("Premium");
  await expect(menu.getByRole("link", { name: /Étiquette/ })).toContainText("Premium");
  await expect(menu.getByRole("link", { name: /Dis-le en une phrase/ })).toContainText("Premium");

  // The same member on a server where the provider is off.
  await page.route("**/api/me", async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), off: ["meal-photo", "label", "sentence", "recipe-ideas"] } });
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Ajouter : aliment, scan, exercice, pesée" }).click();
  menu = page.getByRole("dialog", { name: "Ajouter" });
  await expect(menu.getByRole("link", { name: /Aliment/ })).toBeVisible();
  await expect(menu.getByRole("link", { name: /Scanner/ })).toBeVisible();
  await expect(menu.getByRole("link", { name: /Exercice/ })).toBeVisible();
  await expect(menu.getByRole("link", { name: /Pesée/ })).toBeVisible();
  await expect(menu.getByRole("link", { name: /Photo du repas/ })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: /Étiquette/ })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: /Dis-le en une phrase/ })).toHaveCount(0);
  await expect(menu.getByText("Premium")).toHaveCount(0);
  await expectNoOverflow(page);

  // The food search: no locked "in one sentence" card either, and an old link to the photo opens the plain search.
  await page.goto("/app/journal?ajouter=1&mode=photo");
  const sheet = page.getByRole("dialog", { name: "Ajouter un aliment" });
  await expect(sheet.getByPlaceholder(/Poulet, riz brun/)).toBeVisible();
  await expect(sheet.getByText("Dis-le en une phrase")).toHaveCount(0);
  await expect(sheet.getByRole("button", { name: "Photo du repas" })).toHaveCount(0);
  await expect(sheet.getByRole("button", { name: "Scanner un code-barres" })).toBeVisible();
});
