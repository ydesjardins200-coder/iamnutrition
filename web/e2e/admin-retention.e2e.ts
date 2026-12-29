import { expect, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin, member } from "./helpers";

test("administration : la rétention montre les nouveaux comptes et suit la période choisie", async ({ page }) => {
  await member(page.request, "retention"); // at least one account in the period
  await loginAdmin(page.request);
  await page.goto("/admin");
  const section = page.getByRole("region", { name: "Est-ce qu'ils reviennent ?", exact: true });
  await expect(section).toBeVisible();
  await expect(section.getByRole("button", { name: "6 mois" })).toHaveAttribute("aria-pressed", "true");
  await expect(section.locator("dt")).toHaveText(["Lendemain", "7 jours", "14 jours", "30 jours", "60 jours", "90 jours"]);
  await expect(section.getByRole("columnheader", { name: "Mois" })).toBeVisible();
  await expect(section.getByText("trop tôt").first()).toBeVisible(); // accounts made today: nothing to say yet
  await expectNoOverflow(page);

  // Three months: one row per week. Dates of one's own: no preset stays selected.
  await section.getByRole("button", { name: "3 mois" }).click();
  await expect(section.getByRole("columnheader", { name: "Semaine du" })).toBeVisible();
  await section.getByLabel("au", { exact: true }).fill("2026-01-31");
  await section.getByLabel("Du", { exact: true }).fill("2026-01-01");
  await expect(section.getByText("Aucun compte créé sur cette période.")).toBeVisible();
  for (const b of await section.getByRole("button").all()) await expect(b).toHaveAttribute("aria-pressed", "false");
});

test("la rétention est réservée à l'administration", async ({ page }) => {
  await member(page.request, "curieux-retention");
  expect((await page.request.get("/api/admin/retention")).status()).toBe(403);
});
