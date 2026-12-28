import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./helpers";

test("fonctionnalités à 390 px : course, repas, suivi et besoins", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/fonctionnalites");
  const run = page.getByRole("group", { name: "Simuler une course" });
  await run.getByRole("button", { name: "Ajouter 5 minutes" }).click();
  await expect(run.getByText("35 min")).toBeVisible();
  await run.getByRole("button", { name: "Retirer 5 minutes" }).click();
  await expect(run.getByText("30 min")).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("link", { name: /Essayer le journal/ }).click();
  await expect(page).toHaveURL(/#journal$/);
  await page.getByLabel("Rechercher un aliment").fill("bleuets");
  await page.getByRole("button", { name: "Ajouter Bleuets crus" }).click();
  await expect(page.locator("#journal").getByText("269 kcal")).toBeVisible();
  await page.getByRole("group", { name: "Vue du suivi" }).getByText("Poids").click();
  await expect(page.locator("#suivi").getByText("en 12 semaines")).toBeVisible();
  const group = page.getByRole("group", { name: "Objectif du profil fictif" });
  const stats = page.locator("#nutrition .fv-stats");
  const initial = await stats.innerText();
  await group.getByText("Perdre").click();
  await expect.poll(() => stats.innerText()).not.toEqual(initial);
  await expectNoOverflow(page);
});
