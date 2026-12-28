import { expect, test, type Page } from "@playwright/test";

async function openCalculator(page: Page, choice?: string) {
  await page.goto("/#objectifs");
  const section = page.locator("#objectifs");
  await section.scrollIntoViewIfNeeded();
  if (choice) {
    const button = section.getByRole("button", { name: choice, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
  await section.getByRole("link", { name: "Calculer mes besoins" }).click();
  await expect(page).toHaveURL(/\/calculateur$/);
  await page.locator('ol[aria-label="Étapes du calculateur"] button').nth(2).click();
}

const selected = (page: Page) => page.getByRole("radiogroup", { name: "Objectif" }).getByRole("radio", { checked: true });

for (const [choice, expected] of [
  ["Perdre du poids", "Perdre du poids"],
  ["Maintenir", "Maintenir mon poids"],
  ["Prendre de la masse", "Prendre de la masse"],
]) {
  test("objectif choisi sur l’accueil → " + choice, async ({ page }) => {
    await openCalculator(page, choice);
    await expect(selected(page)).toHaveText(expected);
  });
}

test("un exemple passif ne remplace pas le brouillon et un nouvel objectif remet le rythme à zéro", async ({ page }) => {
  await openCalculator(page, "Prendre de la masse");
  await page.getByRole("button", { name: /Graduel/ }).click();
  await openCalculator(page);
  await expect(selected(page)).toHaveText("Prendre de la masse");
  await expect(page.getByRole("button", { name: /Graduel/ })).toHaveAttribute("aria-pressed", "true");
  await openCalculator(page, "Perdre du poids");
  await expect(selected(page)).toHaveText("Perdre du poids");
  await expect(page.getByRole("button", { name: /Recommandé/ })).toHaveAttribute("aria-pressed", "true");
});

test("Suivant laisse le temps de choisir le rythme avant le premier calcul", async ({ page }) => {
  let calculations = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/calc" && r.method() === "POST") calculations++;
  });
  await page.goto("/calculateur");
  await page.locator("#age").fill("34");
  await page.getByRole("radio", { name: "Femme", exact: true }).click();
  await page.locator("#poids").fill("140");
  await page.getByLabel("Taille, pieds").fill("5");
  await page.getByLabel("Taille, pouces").fill("6");
  const next = page.getByRole("button", { name: "Suivant", exact: true });
  await next.click();
  await page.getByRole("radio", { name: /^Actif / }).click();
  await next.click();
  await expect(selected(page)).toHaveText("Maintenir mon poids");
  await expect(page.locator("#bilan")).toHaveCount(0);
  expect(calculations).toBe(0);
  await page.locator("form").getByRole("button", { name: "Calculer mes besoins" }).click();
  await expect(page.locator("#bilan")).toBeVisible();
  expect(calculations).toBe(1);
  await expect(page.locator("section[aria-labelledby=bilan]")).toContainText("1,55");
});
