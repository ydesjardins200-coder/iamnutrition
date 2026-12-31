import { expect, test } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

test("programmes : objectif, accès, créateur et recherche sans accents", async ({ page }) => {
  await member(page.request, "catalogue");
  const base = { weeks: 4, sessionsPerWeek: 3, summary: "", level: "Beginner", place: "Home" };
  await page.route("**/api/training/programs", route => route.fulfill({ json: [
    { ...base, id: "a", goal: "Strength", name: "Force et équilibre", authorName: "Équipe A", locked: false, isFree: true },
    { ...base, id: "b", goal: "Cardio", name: "Course du matin", authorName: "Équipe B", locked: true, isFree: false },
  ] }));
  await page.goto("/app/entrainement?vue=programmes");
  const catalog = page.getByRole("region", { name: "Catalogue des programmes" });
  await catalog.getByRole("button", { name: "Cardio" }).click();
  await expect(catalog.getByRole("link")).toHaveCount(1);
  await expect(catalog.getByRole("link")).toContainText("Premium");
  await catalog.getByRole("button", { name: "Filtres", exact: true }).click();
  await catalog.getByRole("combobox", { name: "Accès", exact: true }).selectOption({ label: "Gratuit" });
  await expect(catalog.getByText(/Aucun programme/)).toBeVisible();
  await catalog.getByText("Réinitialiser les filtres").click();
  await catalog.getByRole("combobox", { name: "Créateur", exact: true }).selectOption({ label: "Équipe A" });
  await catalog.getByRole("searchbox").fill("equilibre");
  await expect(catalog.getByRole("link")).toHaveAttribute("href", "/app/entrainement/programmes/a");
  await expectNoOverflow(page);
});
