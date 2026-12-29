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
  await expect(page.locator(".fv-phone").getByText("269 kcal", { exact: true })).toBeVisible();
  await page.getByRole("group", { name: "Vue du suivi" }).getByText("Poids").click();
  await expect(page.locator(".fv-phone").getByText("en 12 semaines")).toBeVisible();
  const recap = page.locator("#bilan");
  await expect(recap).toContainText("269 kcal");
  await page.getByRole("button", { name: "Course plus cinq minutes" }).click();
  await expect(run.getByText("35 min")).toBeVisible();
  await expect(recap).toContainText("35 min");
  await recap.getByRole("button", { name: /Réinitialiser/ }).click();
  await expect(recap).toContainText("225 kcal");
  await expect(recap).toContainText("30 min");
  const group = page.getByRole("group", { name: "Objectif du profil fictif" });
  const stats = page.locator("#nutrition .fv-stats");
  const initial = await stats.innerText();
  await group.getByText("Perdre").click();
  await expect.poll(() => stats.innerText()).not.toEqual(initial);
  await expectNoOverflow(page);
});

test("la visite conserve le journal en changeant de chapitre", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/fonctionnalites");
  await page.getByRole("link", { name: /Essayer le journal/ }).click();
  await page.getByRole("button", { name: "Ajouter Brocoli, bouilli" }).click();
  await page.locator("#plans").scrollIntoViewIfNeeded();
  await page.locator("#plans").getByRole("button", { name: /Ouvrir l’épicerie/ }).click();
  await expect(page.getByText(/dans le panier/).first()).toBeVisible();
  for (const section of [".fv-receipt", ".v7-steps"]) {
    await page.locator(`#bilan ${section} a[href='#journal']`).click();
    await expect(page).toHaveURL(/#journal$/);
    await expect(page.locator(".fv-phone").getByText("254 kcal", { exact: true })).toBeVisible();
  }
  await expectNoOverflow(page);
});

test("l’objectif de l’accueil suit la visite et le dîner modifié est conservé", async ({page}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", {name: "Maintenir", exact: true}).click();
  await page.goto("/fonctionnalites");
  const goal = page.locator(".v7-goals");
  await expect(goal.getByText("Maintenir")).toHaveAttribute("aria-pressed", "true");
  const recap = page.locator("#bilan");
  await expect(recap).toContainText("234 kcal");
  await page.locator("#journal .fv-chips").getByText("Brocoli").click();
  await expect(recap).toContainText("263 kcal");
  await goal.getByText("Prendre de la masse").click();
  await expect(recap).toContainText("263 kcal");
  await page.getByRole("button", {name:"Ajouter 5 minutes"}).click();
  await page.locator(".fv-menu button").first().click();
  await page.locator(".fv-checks button").first().click();
  await expect(recap).toContainText("5/5 étapes explorées");
  await expectNoOverflow(page);
  await recap.getByRole("button", { name: /Réinitialiser/ }).click();
  await expect(recap).toContainText("0/5 étapes explorées");
});

test("tablette paysage : le texte et le téléphone occupent la même rangée", async ({ page }) => {
  await page.goto("/fonctionnalites");
  for (const [width, height] of [[1210, 740], [1210, 769], [1024, 768], [890, 810], [390, 844]]) {
    await page.setViewportSize({width, height});
    await expectNoOverflow(page);
    const chapters = await page.locator(".fv-story").evaluateAll(items => items.map(item => {
      const copy = item.querySelector(".fv-copy")!.getBoundingClientRect();
      const scene = item.querySelector(".fv-scene")!.getBoundingClientRect();
      return {
        sideBySide: copy.right <= scene.left && Math.abs(copy.top + copy.height / 2 - scene.top - scene.height / 2) < 2,
        stacked: scene.top >= copy.bottom && scene.top - copy.bottom < 60,
      };
    }));
    expect(chapters).toHaveLength(4);
    for (const chapter of chapters) expect(width > 800 ? chapter.sideBySide : chapter.stacked).toBe(true);
  }
});
