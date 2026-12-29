import { expect, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin } from "./helpers";

// The test server has no Stripe key, so the state is played back here. What the server does with it: ShopTrialPricesTests.
test("administration : les prix d'essai se mettent et se retirent, et se voient tant qu'il en reste", async ({ page }) => {
  let on = false;
  const asked: boolean[] = [];
  await page.route("**/api/admin/shop/trial-prices", async (route) => {
    if (route.request().method() === "PUT") { on = route.request().postDataJSON().on; asked.push(on); }
    await route.fulfill({ json: { allowed: true, count: on ? 9 : 0, shipping: on } });
  });
  await loginAdmin(page.request);
  await page.goto("/admin/boutique");
  await page.getByRole("button", { name: "Mettre des prix d'essai" }).click();
  const placed = page.getByRole("region", { name: "Prix d'essai en place" });
  await expect(placed).toContainText("9 prix et la livraison");
  await expectNoOverflow(page);
  await placed.getByRole("button", { name: "Retirer les prix d'essai" }).click();
  await expect(placed).toHaveCount(0);
  expect(asked).toEqual([true, false]);
});

test("les prix d'essai ne sont pas offerts hors du mode test de Stripe", async ({ page }) => {
  await loginAdmin(page.request);
  await page.goto("/admin/boutique");
  await expect(page.getByRole("heading", { name: "Livraison" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mettre des prix d'essai" })).toHaveCount(0);
});
