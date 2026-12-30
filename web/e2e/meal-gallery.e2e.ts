import { expect, test } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

test("nutrition : filtrer et consulter les repas sans démarrer de plan", async ({ page }) => {
  await member(page.request, "menus");
  const base = { goal: "Maintain", summary: "", proteinPct: 30, carbPct: 40, fatPct: 30, personal: null };
  const rows = [
    { ...base, id: "a", name: "Déjeuners", kind: "SingleDay" },
    { ...base, id: "b", name: "Semaine", kind: "Weekly" },
  ];
  const days = ["Gruau", "Banane"].map((name, dayIndex) => ({
    dayIndex, meals: [{ meal: "Breakfast", slots: [{ food: { name } }], snacks: [] }],
  }));
  const calls: string[] = [];
  await page.route("**/api/plan-templates**", route => {
    const req = route.request();
    calls.push(req.method());
    return route.fulfill({ json: req.url().endsWith("/b") ? { plan: { days } } : rows });
  });
  await page.goto("/app/plans");
  const gallery = page.getByRole("region", { name: "Choisis ton plan" });
  await gallery.getByRole("searchbox").fill("dejeuners");
  await expect(gallery.getByRole("article")).toHaveCount(1);
  await gallery.getByRole("combobox").selectOption("Weekly");
  await expect(gallery.getByText(/Aucun plan ne correspond/)).toBeVisible();
  await gallery.getByText("Réinitialiser les filtres").click();
  await gallery.getByRole("button", { name: /Aperçu des repas · Semaine/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Gruau")).toBeVisible();
  await dialog.getByRole("button", { name: "Mardi" }).click();
  await expect(dialog.getByText("Banane")).toBeVisible();
  await expect(dialog.getByRole("link")).toHaveAttribute("href", "/app/plans-types/b");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(calls.every(m => m === "GET")).toBeTruthy();
  await expectNoOverflow(page);
});
