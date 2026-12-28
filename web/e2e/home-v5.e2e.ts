import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./helpers";

test("V5 : une journée découverte, sans compte", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Maintenir", exact: true }).click();
  const journal = page.locator("#journal");
  await expect(journal.getByText("1412 kcal", { exact: true })).toBeVisible();
  await journal.getByRole("button", { name: /Ajouter le dîner/ }).click();
  await expect(journal.getByText("812 kcal")).toBeVisible();
  await journal.getByRole("button", { name: "Simuler un scan" }).click();
  await page.getByRole("button", { name: "Ajouter la collation" }).click();
  await expect(journal.getByText("712 kcal")).toBeVisible();
  await journal.getByRole("button", { name: "Bouger", exact: true }).click();
  await journal.getByRole("button", { name: /Marche · 30 min/ }).click();
  await journal.getByRole("button", { name: "Bilan", exact: true }).click();
  await expect(journal.getByText(/30 min d’activité/)).toBeVisible();
  const menu = page.locator("#menus");
  await expect(menu.getByRole("heading", { name: "Poulet grillé" })).toBeVisible();
  await menu.getByLabel("Avocat").check();
  await menu.getByRole("button", { name: /Changer ce plat/ }).click();
  await expect(menu.getByRole("heading", { name: "Steak et patates douces" })).toBeVisible();
  await expect(menu.getByLabel("Avocat")).toBeChecked();
  await expect(menu.getByLabel("Riz sauvage")).toHaveCount(0);
  await expectNoOverflow(page);
});
