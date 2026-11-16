import { expect, test } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

test("mes aliments : créer un aliment et une recette, puis noter la recette", async ({ page }) => {
  await member(page.request, "myfoods");
  const tag = String(Date.now()).slice(-6);

  await page.goto("/app/aliments?nouveau=1");
  await page.getByLabel("Nom").fill(`Granola maison ${tag}`);
  await page.getByLabel("Portion de l'étiquette").fill("50");
  await page.getByLabel("Calories").fill("230");
  await page.getByLabel("Protéines (g)").fill("6");
  await page.getByLabel("Glucides (g)").fill("30");
  await page.getByLabel("Lipides (g)").fill("10");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText(`Granola maison ${tag}`)).toBeVisible();
  await expectNoOverflow(page);

  await page.getByRole("tab", { name: "Recettes" }).click();
  await page.getByRole("link", { name: "Nouvelle recette" }).first().click();
  await page.getByLabel("Nom de la recette").fill(`Bols du matin ${tag}`);
  await page.getByLabel("Nombre de portions").fill("2");
  await page.getByPlaceholder("Ajouter un ingrédient…").fill(`granola maison ${tag}`);
  await page.getByRole("button", { name: new RegExp(`Granola maison ${tag}`) }).click();
  await page.getByLabel(`Quantité de Granola maison ${tag}`).fill("100");
  await expect(page.getByText("230", { exact: true })).toBeVisible(); // 460 kcal / 2 portions
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Enregistrer la recette" }).click();
  await expect(page.getByText(`Bols du matin ${tag}`)).toBeVisible();

  await page.goto("/app/journal?repas=Breakfast&ajouter=1");
  await page.getByPlaceholder("Poulet, riz brun, pomme…").fill(`bols du matin ${tag}`);
  await page.getByRole("button", { name: new RegExp(`Bols du matin ${tag}.*Recette`) }).click();
  await page.getByRole("button", { name: "Ajouter au déjeuner" }).click();
  await expect(page.getByText(/^1 portion\(s\)/)).toBeVisible();
});

test("favoris : un cœur dans la recherche, l'aliment passe en premier et apparaît dans Mes aliments", async ({ page }) => {
  await member(page.request, "favs");
  await page.goto("/app/journal?repas=Lunch&ajouter=1");
  await page.getByPlaceholder("Poulet, riz brun, pomme…").fill("pomme");
  const heart = page.getByRole("button", { name: "Ajouter aux favoris" }).nth(1);
  await heart.click();
  await expect(page.getByRole("button", { name: "Retirer des favoris" })).toHaveCount(1);
  await page.getByRole("button", { name: "Favoris", exact: true }).click();
  await expect(page.getByRole("button", { name: "Retirer des favoris" })).toHaveCount(1);
  await expectNoOverflow(page);

  await page.goto("/app/aliments?onglet=favoris");
  await expect(page.getByRole("button", { name: /des favoris$/ })).toHaveCount(1);
  await page.getByRole("button", { name: /des favoris$/ }).click();
  await expect(page.getByText("Aucun favori")).toBeVisible();
});
