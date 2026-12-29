import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./helpers";

test("l'ancienne page Fonctionnalités mène à Nutrition", async ({ page, request }) => {
  const answer = await request.get("/fonctionnalites", { maxRedirects: 0 });
  expect(answer.status()).toBe(308);
  await page.goto("/fonctionnalites");
  await expect(page).toHaveURL(/\/nutrition$/);
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("/fonctionnalites");
});

test("nutrition à 390 px : journal, menus, suivi et besoins", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/nutrition");
  await page.getByRole("link", { name: /Essayer le journal/ }).click();
  await expect(page).toHaveURL(/#journal$/);
  await page.getByLabel("Rechercher un aliment").fill("bleuets");
  await page.getByRole("button", { name: "Ajouter Bleuets crus" }).click();
  await expect(page.locator(".fv-phone").getByText("269 kcal", { exact: true })).toBeVisible();
  await expect(page.locator("#bilan")).toContainText("269 kcal");
  await page.locator("#plans").getByRole("button", { name: /Ouvrir l’épicerie/ }).click();
  await expect(page.getByText(/dans le panier/).first()).toBeVisible();
  await expect(page.locator(".fv-phone").getByText("269 kcal", { exact: true })).toBeVisible();
  await page.getByRole("group", { name: "Vue du suivi" }).getByText("Poids").click();
  await expect(page.locator(".fv-phone").getByText("en 12 semaines")).toBeVisible();
  const group = page.getByRole("group", { name: "Objectif du profil fictif" });
  const stats = page.locator("#nutrition .fv-stats");
  const initial = await stats.innerText();
  await group.getByText("Perdre").click();
  await expect.poll(() => stats.innerText()).not.toEqual(initial);
  await expectNoOverflow(page);
});

test("exercice à 390 px : la course suit la séance jusqu'au bilan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/exercice");
  const run = page.getByRole("group", { name: "Simuler une course" });
  await run.getByRole("button", { name: "Ajouter 5 minutes" }).click();
  await expect(run.getByText("35 min")).toBeVisible();
  await page.getByRole("button", { name: "Course plus cinq minutes" }).click();
  await expect(run.getByText("40 min")).toBeVisible();
  await expect(page.locator("#bilan")).toContainText("120 min");
  await expectNoOverflow(page);
});

test("l'objectif de l'accueil suit la visite; sans choix, Objectifs s'ouvre sur « Maintenir »", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/objectifs");
  const goal = page.locator("#objectif .og-goals");
  await expect(goal.getByText("Maintenir mon poids")).toHaveAttribute("aria-pressed", "true");
  await page.goto("/");
  await page.getByRole("button", { name: "Perdre du gras", exact: true }).or(page.getByRole("button", { name: "Perdre du poids", exact: true })).first().click();
  await page.goto("/objectifs");
  await expect(goal.getByText("Perdre du poids")).toHaveAttribute("aria-pressed", "true");
});

test("la traction se voit de dos et le bouton allumé dit le bon côté", async ({ page }) => {
  await page.goto("/exercice#muscles");
  const demo = page.locator("#muscles");
  await demo.locator(".atlas-tabs").getByRole("button", { name: "Dos", exact: true }).click();
  await demo.getByRole("button", { name: "▶ Voir le mouvement" }).click();
  await expect(demo.locator(".atlas-switch").getByRole("button", { name: "Dos" })).toHaveAttribute("aria-pressed", "true");
  await demo.locator(".atlas-tabs").getByRole("button", { name: "Épaules", exact: true }).click();
  await demo.getByRole("button", { name: "▶ Voir le mouvement" }).click();
  await expect(demo.locator(".atlas-switch").getByRole("button", { name: "Face" })).toHaveAttribute("aria-pressed", "true");
});

test("le texte sous « Calculer mes besoins » se lit sur le fond foncé", async ({ page }) => {
  await page.goto("/nutrition");
  const ratio = await page.locator("#nutrition .fv-copy > small").evaluate((el) => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = (c: number[]) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const a = lum(rgb(getComputedStyle(el).color)), b = lum(rgb(getComputedStyle(el.closest("section")!).backgroundColor));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  expect(ratio).toBeGreaterThan(4.5);
});
