import { expect, test } from "@playwright/test";
import { expectNoOverflow, makePremium, member } from "./helpers";

test("épicerie : quantités du plan, rayons, partage et coches mémorisées", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  makePremium(await member(page.request, "groceries"));
  const plan = await page.request.post("/api/meal-plans", { data: { kind: "Weekly" } });
  expect(plan.ok()).toBeTruthy();
  const { id } = await plan.json();
  const food = { id: 1, name: "Brocoli", unit: "Gram", group: "Carb" };
  const items = [{ food, totalQuantity: 650, times: 2 },
    { food: { ...food, id: 2, name: "Banane" }, totalQuantity: 200, times: 1 },
    { food: { ...food, id: 3, name: "Beurre d’arachide" }, totalQuantity: 45, times: 1 },
    { food: { ...food, id: 4, name: "Spaghetti" }, totalQuantity: 350, times: 1 },
    { food: { ...food, id: 5, name: "Beurre d'arachide naturel" }, totalQuantity: 30, times: 1 }];
  await page.route("**/api/meal-plans/*/grocery", r => r.fulfill({ json: [{ group: "Carb", items }] }));
  await page.goto(`/app/plans/${id}?vue=epicerie`);
  const list = page.getByRole("region", { name: "Liste d’épicerie" });
  await expect(list.getByText("650 g", { exact: true })).toBeVisible();
  await expect(list.getByText("200 g", { exact: true })).toBeVisible();
  const pantry = list.getByRole("heading", { name: /Garde-manger/ }).locator("..");
  for (const name of ["Beurre d’arachide", "Spaghetti", "Beurre d'arachide naturel"]) {
    await expect(pantry.getByText(name, { exact: true })).toBeVisible();
  }
  await expectNoOverflow(page);
  await list.getByText("Brocoli", { exact: true }).click();
  await page.reload();
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await expect(list.getByRole("checkbox", { name: /Brocoli/ })).toBeChecked();
  await page.evaluate(() => Object.defineProperty(navigator, "share", {
    value: async ({ text }: { text: string }) => { document.body.dataset.sharedList = text; },
  }));
  await list.getByText("Partager le reste").click();
  const shared = await page.locator("body").getAttribute("data-shared-list");
  expect(shared).toContain("Banane — 200 g");
  expect(shared).toContain("Spaghetti — 350 g");
  expect(shared).not.toContain("Brocoli");
  await list.getByText("Mode magasin").click();
  await expect(list.getByText("Brocoli", { exact: true })).toBeHidden();
  await expectNoOverflow(page);
  await list.getByText("Tout décocher").click();
  await expect(list.getByRole("checkbox", { name: /Brocoli/ })).not.toBeChecked();
  await page.reload();
  await expect(list.getByRole("checkbox", { name: /Brocoli/ })).not.toBeChecked();
  await page.evaluate(key => localStorage.setItem(key, "[2]"), "iam-grocery-" + id);
  await page.reload();
  await expect(list.getByRole("checkbox", { name: /Banane/ })).toBeChecked();
});
