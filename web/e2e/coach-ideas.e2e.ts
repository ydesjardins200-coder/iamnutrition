import { expect, test } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

test("coach : revoir les portions, refuser une copie périmée puis confirmer une fois", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await member(page.request, "coach-repas");
  await page.route("**/api/first-week?*", r => r.fulfill({ status: 204 }));
  await page.route("**/api/journal/planned?*", r => r.fulfill({ json: { items: [], planId: null } }));
  let quantity = 100;
  let writes = 0;
  await page.route(/\/api\/journal\/\d{4}-\d{2}-\d{2}$/, async r => {
    const date = r.request().url().split("/").pop();
    const today = await page.evaluate(() => {
      const d = new Date();
      return new Date(d.getTime() - d.getTimezoneOffset()*60000).toISOString().slice(0,10);
    });
    if (date === today) return r.continue();
    const totals = { kcal: 325, proteinG: 30, carbG: 40, fatG: 5, fibreG: 3 };
    const food = { id: 3, group: "Protein", name: "Bol du marché", unit: "Gram" };
    const entries = [{ id: "a", food, quantity, nutrients: totals, meal: "Dinner" }];
    await r.fulfill({ json: { date, totals, meals: [{ meal:"Dinner", entries, totals }] } });
  });
  await page.route("**/api/journal/copy", r => {
    expect(r.request().postDataJSON().onlyIfEmpty).toBe(true);
    writes++;
    return writes === 1 ? r.fulfill({ json: { added: 1 } }) : r.fulfill({ status: 409, json: {} });
  });
  await page.goto("/app");
  const open = page.getByRole("button", { name: /Des idées pour mon/ });
  const dialog = page.getByRole("dialog");
  await expect(open).toBeVisible();
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await expect(page.locator(".iam-coach")).toHaveCSS("background-color", "rgb(25, 61, 51)");
  await expectNoOverflow(page);
  await open.click();
  await expect(dialog.getByText("Voir les portions →")).toHaveCount(1);
  await dialog.getByText("Voir les portions →").click();
  await expect(dialog.getByText("100 g", { exact:true })).toBeVisible();
  await expectNoOverflow(page);
  quantity = 150;
  await dialog.getByRole("button",{ name:/Confirmer mon/ }).click();
  await expect(dialog.getByText(/connexion a changé/)).toBeVisible();
  expect(writes).toBe(0);
  await page.keyboard.press("Escape");
  await open.click();
  await dialog.getByText("Voir les portions →").click();
  await expect(dialog.getByText("150 g", { exact:true })).toBeVisible();
  await dialog.getByRole("button",{ name:/Confirmer mon/ }).click();
  await expect(dialog.getByText("Repas ajouté à ton journal.")).toBeVisible();
  expect(writes).toBe(1);
  await page.keyboard.press("Escape");
  await open.click();
  await dialog.getByText("Voir les portions →").click();
  await dialog.getByRole("button", { name: /Confirmer mon/ }).click();
  await expect(dialog.getByText("Ce repas est déjà noté.")).toBeVisible();
  await expectNoOverflow(page);
  expect(writes).toBe(2);
});
