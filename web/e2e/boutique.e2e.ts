import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./helpers";

test("boutique — recherche sans accents et remise à zéro", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/shop/catalog", route => route.fulfill({ status: 503 }));
  await page.goto("/boutique");
  const search = page.getByRole("searchbox", { name: "Rechercher un produit" });
  await search.fill("creatine");
  const cards = page.locator("#produits article");
  await expect(cards).toHaveCount(1);
  await expect(cards.getByText("Créatine")).toBeVisible();
  await expect(cards.getByText("Photo à venir")).toBeVisible();
  await expect(cards.getByText("Prix à venir")).toBeVisible();
  await expect(cards.locator("img")).toHaveCount(0);
  await page.getByRole("button", { name: "I AM NUTRITION", exact: true }).click();
  await expect(cards).toHaveCount(0);
  await page.getByRole("button", { name: "Réinitialiser les filtres" }).click();
  await expect(search).toHaveValue("");
  await expect(cards.getByText("Créatine")).toBeVisible();
  await expectNoOverflow(page);
});
