import { expect, test } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

test("coach en mode sombre à 390 px : attendre la séance avant de proposer un repas", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page.request, "coach-jour");
  await page.route("**/api/first-week?*", r => r.fulfill({ status: 204 }));
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/training/day/*", async route => {
    await pending;
    await route.fulfill({ status: 400, json: {} });
  });
  await page.goto("/app", { waitUntil: "domcontentloaded" });
  const coach = page.getByRole("region", { name: "Ton coach" });
  const meal = coach.getByRole("heading", { name: "Ton premier repas" });
  try {
    await expect(coach).toBeVisible();
    await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
    await expect(meal).toHaveCount(0);
  } finally {
    release();
  }
  await expect(meal).toBeVisible();
  await expect.poll(() => meal.evaluate(el => Number(getComputedStyle(el).color.match(/\d+/)?.[0]))).toBeGreaterThan(150);
  await expectNoOverflow(page);
});
