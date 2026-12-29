import { expect, test } from "@playwright/test";

test("atlas IAM — le changement de modèle conserve la zone et la séance", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/exercice#muscles");
  const atlas = page.locator("#muscles");
  await atlas.getByRole("button", { name: "Cibler Bras" }).click();
  await atlas.getByRole("button", { name: /Ajouter à ma sélection/ }).click();
  await atlas.getByRole("button", { name: "Femme", exact: true }).click();
  await expect(atlas.getByLabel("Cibler Bras")).toHaveAttribute("aria-pressed", "true");
  await expect(atlas.locator(".atlas-athlete")).toHaveCSS("background-image", /iam-femme/);
  await atlas.getByRole("button", { name: /Voir le mouvement/ }).click();
  await expect(atlas.locator(".atlas-body[data-live=true] canvas")).toHaveAttribute("data-model", "Femme");
  await atlas.getByRole("button", { name: "Retour", exact: true }).click();
  await atlas.locator(".atlas-switch").getByText("Dos").click();
  await atlas.getByLabel("Cibler Fessiers").click();
  await expect(atlas.getByText("Pont fessier", {exact:true})).toBeVisible();
  await expect(atlas.getByText("Ma sélection (1)")).toBeVisible();
  await atlas.getByLabel("Tourner à droite").click();
  await expect(atlas.getByText("Afficher les muscles")).toBeVisible();
});
