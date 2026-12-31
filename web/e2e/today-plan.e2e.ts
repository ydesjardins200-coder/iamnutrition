import { expect, test } from "@playwright/test";
import { expectNoOverflow, makePremium, member } from "./helpers";

test("accueil : portions, ajout partiel et reprise sans doubler le repas", async ({ page }) => {
  await member(page.request, "jour-menu");
  const items = ["Poulet", "Brocoli", "Avocat"].map((name, i) => ({
    meal: "Lunch", slot: i, isSnack: false, logged: i === 0, quantity: 100,
    slotGroup: ["Protein", "Carb", "Fat"][i],
    nutrients: { kcal: 100, proteinG: 4, carbG: 10, fatG: 4, fibreG: 0 },
    food: { name, id: i + 1, group: ["Protein", "Carb", "Fat"][i], unit: "Gram" },
  }));
  const writes: number[] = [];
  const keys: string[] = [];
  let reject = true;
  await page.route("**/api/journal/planned?*", r => r.fulfill({ json: { planId: "x", planName: "Ma semaine", items } }));
  await page.route("**/api/journal", route => {
    if (route.request().method() !== "POST") return route.continue();
    const entry = route.request().postDataJSON();
    keys.push(entry.clientId);
    if (entry.foodId === 3 && reject) {
      reject = false;
      return route.fulfill({ status: 400, json: {} });
    }
    items[entry.foodId - 1].logged = true;
    writes.push(entry.quantity);
    return route.fulfill({ json: { ...entry, id: String(writes.length) } });
  });
  await page.goto("/app");
  const card = page.locator("#plan-Lunch");
  await expect(card).toContainText("200 kcal prévues");
  await expectNoOverflow(page);
  await card.getByText("Modifier ou remplacer").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Quantité de Brocoli").fill("75");
  expect(writes).toEqual([]);
  await dialog.getByRole("button", { name: "Ajouter au journal" }).click();
  await expect(card).toContainText("100 kcal prévues");
  await expect(page.getByText(/Ajout partiel/)).toBeVisible();
  await card.getByText("Noter le reste").click();
  await expect(page.getByText("Plan noté ✓")).toBeVisible();
  expect(writes).toEqual([75, 100]);
  expect(keys[1]).toBe(keys[2]);
  expect(keys[0]).not.toBe(keys[1]);
});

test("un plan actif sur deux écrans, une seule entrée dans le journal", async ({ page, context }) => {
  const api = page.request;
  makePremium(await member(api, "plan-deux-ecrans"));
  const food = (await (await api.get("/api/foods?q=pomme&group=Carb&take=1")).json())[0];
  const create = await api.post("/api/meal-plans", { data: { kind: "SingleDay", name: "Menu de la semaine" } });
  expect(create.ok()).toBeTruthy();
  const plan = await create.json();
  const url = "/api/meal-plans/" + plan.id;
  expect((await api.put(url + "/slots", { data: {
    dayIndex: 0, meal: "Lunch", isSnack: false, slot: 3, foodId: food.id, quantity: 100,
  } })).ok()).toBeTruthy();
  expect((await api.put(url + "/follow", { data: { follow: true } })).ok()).toBeTruthy();

  // Both screens must finish reading the unlogged plan before either request reaches the test API.
  let release!: () => void;
  const both = new Promise<void>(resolve => { release = resolve; });
  let writes = 0;
  await context.route("**/api/journal", async route => {
    if (route.request().method() !== "POST") return route.continue();
    if (++writes === 2) release();
    await both;
    await route.continue();
  });
  const second = await context.newPage();
  const entries = await Promise.all([page, second].map(async tab => {
    await tab.goto("/app");
    await expect(tab.getByRole("link", { name: plan.name, exact: true }).first()).toBeVisible();
    const result = tab.waitForResponse(r => new URL(r.url()).pathname === "/api/journal" && r.request().method() === "POST");
    await tab.locator("#plan-Lunch").getByRole("button", { name: "J’ai mangé ça" }).click();
    const response = await result;
    expect(response.ok()).toBeTruthy();
    return response.request().postDataJSON();
  }));
  expect(writes).toBe(2);
  expect(entries[0].clientId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(entries[1].clientId).toBe(entries[0].clientId);
  const day = await (await api.get("/api/journal/" + entries[0].date)).json();
  expect(day.meals.find((m: { meal: string }) => m.meal === "Lunch").entries).toHaveLength(1);
});

test("mode sombre : « J’ai mangé ça » se lit sur le repas à venir", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await member(page.request, "plan-sombre");
  const items = ["Breakfast", "Lunch", "Dinner"].map((meal, i) => ({
    slot: 0, isSnack: false, meal, slotGroup: "Protein", quantity: 100, logged: false,
    nutrients: { kcal: 100, proteinG: 10, carbG: 0, fatG: 2 }, food: { name: "Poulet", id: i + 1, group: "Protein", unit: "Gram" },
  }));
  await page.route("**/api/journal/planned?*", r => r.fulfill({ json: { planId: "x", planName: "Ma semaine", items } }));
  await page.goto("/app");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const eat = page.locator('li[id^="plan-"][data-next]').getByRole("button", { name: "J’ai mangé ça" });
  await expect(eat).toHaveCSS("background-color", "rgb(210, 252, 143)");
  await expect(eat).toHaveCSS("color", "rgb(18, 55, 42)");
});
