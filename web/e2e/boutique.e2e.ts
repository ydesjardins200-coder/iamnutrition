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
  await expect(cards.getByRole("img", { name: /Illustration temporaire de Créatine/ })).toBeVisible();
  await page.getByRole("button", { name: "I AM NUTRITION", exact: true }).click();
  await expect(cards).toHaveCount(0);
  await page.getByRole("button", { name: "Réinitialiser les filtres" }).click();
  await expect(search).toHaveValue("");
  await expect(cards.getByText("Créatine")).toBeVisible();
  await expectNoOverflow(page);
});

test("boutique — priorité à la photo publiée et aucun emballage attribué à un autre produit", async ({ page }) => {
  const products = [
    { id: "creatine", name: "Créatine", brand: "XPN", imageUrl: "/boutique-studio.webp", priceCents: null, format: null },
    { id: "greens", name: "Produit renommé", brand: "I AM NUTRITION", imageUrl: null, priceCents: null, format: null },
  ];
  await page.route("**/api/shop/catalog", route => route.fulfill({ json: { products, maxQty: 10, shippingCents: null, freeShippingFromCents: null } }));
  await page.goto("/boutique");
  const cards = page.locator("#produits article");
  await expect(cards).toHaveCount(2);
  await expect(cards.first().locator("img")).toHaveAttribute("src", "/boutique-studio.webp");
  await expect(cards.first().getByText("Photo à venir")).toHaveCount(0);
  await expect(cards.last().getByText("Photo à venir")).toBeVisible();
  await expect(cards.getByRole("img", { name: /Illustration temporaire/ })).toHaveCount(0);
});

test("boutique — le panier montre le même emballage que la page", async ({ page }) => {
  await page.goto("/boutique");
  await page.locator("#produits article").filter({ hasText: "Créatine" }).getByRole("button", { name: /Ajouter/ }).click();
  const line = page.getByRole("dialog").getByRole("listitem").filter({ hasText: "Créatine" });
  await expect(line.locator("[data-concept=creatine]")).toBeVisible();
});
