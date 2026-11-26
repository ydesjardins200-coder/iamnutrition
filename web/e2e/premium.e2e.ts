import { expect, request as pwRequest, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin, makePremium, member, sql } from "./helpers";

test("non abonné : offre Premium sur les plans", async ({ page }) => {
  await member(page.request, "free");
  await page.goto("/app/plans");
  await expect(page.getByRole("link", { name: "Voir les forfaits Premium" })).toBeVisible();
});

test("plan de repas : créer et remplir une case", async ({ page }) => {
  const email = await member(page.request, "plan");
  makePremium(email);
  await page.goto("/app/plans");
  await page.getByRole("button", { name: "Plan de la semaine" }).click();
  await page.getByRole("button", { name: "Choisir un aliment" }).first().click();
  await page.getByPlaceholder(/Rechercher/).fill("poulet");
  await page.getByRole("button", { name: /Poulet/ }).first().click();
  await page.getByRole("button", { name: /Ajouter|Enregistrer/ }).last().click();
  await expect(page.getByText(/Poulet/).first()).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("tab", { name: "Épicerie" }).click();
  await expect(page.getByText(/Poulet/).first()).toBeVisible();
});

test("plan type : publié par l'admin, démarré par le membre, suivi dans Progrès", async ({ page, baseURL }) => {
  // Admin writes and publishes a one-day template (content routes = meal plan routes).
  const admin = await pwRequest.newContext({ baseURL });
  await loginAdmin(admin);
  const name = `Perte e2e ${Date.now()}`;
  const tpl = await (await admin.post("/api/admin/plan-templates", { data: { name, kind: "SingleDay", goal: "WeightLoss" } })).json();
  const food = (group: string, unit: string) => Number(sql(`select "Id" from "Foods" where "Group"='${group}' and "Unit"<>'${unit}' and "IsActive" order by "Id" limit 1`));
  const [p, f, c] = [food("Protein", "Unit"), food("Fat", "Unit"), food("Carb", "Unit")];
  for (const meal of ["Breakfast", "Lunch", "Dinner"]) {
    for (const [slot, foodId, quantity] of [[0, p, 100], [2, f, 15], [3, c, 125]] as const)
      expect((await admin.put(`/api/admin/plan-templates/${tpl.id}/slots`, { data: { dayIndex: 0, meal, isSnack: false, slot, foodId, quantity } })).ok()).toBeTruthy();
  }
  expect((await admin.put(`/api/admin/plan-templates/${tpl.id}/meta`, { data: { summary: "Déficit modéré", isPublished: true } })).ok()).toBeTruthy();

  const email = await member(page.request, "template");
  makePremium(email);
  await page.goto("/app/plans-types");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByText("Ajusté pour toi")).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: /Commencer ce plan/ }).click();
  await expect(page).toHaveURL(/\/app\/plans$/);
  await page.goto("/app/progres");
  await expect(page.getByText(`Ton plan · ${name}`, { exact: false })).toBeVisible();

  await admin.delete(`/api/admin/plan-templates/${tpl.id}`);
  await admin.dispose();
});

test("photo du repas : consentement, révision, ajout (fournisseur Fake)", async ({ page }) => {
  const email = await member(page.request, "photo");
  makePremium(email);
  const cfg = await (await page.request.get("/api/journal/photo/status")).json();
  test.skip(!cfg.enabled, "MealPhoto__Provider n'est pas Fake sur cette API");
  await page.goto("/app/journal?repas=Dinner&ajouter=1");
  await page.getByRole("button", { name: "Photo du repas" }).click();
  await page.getByRole("checkbox", { name: /J'accepte que mes photos/ }).check();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.locator("input[accept='image/jpeg,image/png,image/webp']").setInputFiles({
    name: "repas.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
  });
  await expect(page.getByText("Vu sur la photo").first()).toBeVisible();
  await page.getByRole("checkbox", { name: "Enregistrer aussi dans Mes recettes" }).check();
  await page.getByLabel("Nom du repas").fill("Assiette e2e");
  await page.getByRole("button", { name: /Ajouter \d+ aliments? au souper/ }).click();
  await expect(page.getByRole("heading", { name: "Souper" })).toBeVisible();
  // The sheet closes once the entries are saved; the recipe is saved first.
  await expect.poll(async () => JSON.stringify(await (await page.request.get("/api/my-foods")).json())).toContain("Assiette e2e");
});

test("que cuisiner : idées du frigo, à racheter, enregistrer la recette (fournisseur Fake)", async ({ page }) => {
  const email = await member(page.request, "idees");
  makePremium(email);
  const st = await (await page.request.get("/api/fridge/ideas/status")).json();
  test.skip(!st.enabled, "MealPhoto__Provider n'est pas Fake sur cette API");
  const today = new Date().toLocaleDateString("en-CA");
  expect((await page.request.post(`/api/fridge/bulk`, { data: { today, items: [
    { name: "Poitrine de poulet", location: "Fridge" }, { name: "Épinards", location: "Fridge" },
  ] } })).ok()).toBeTruthy();
  await page.goto("/app/frigo");
  await page.getByRole("button", { name: /Que cuisiner/ }).click();
  await expect(page.getByText("Omelette aux légumes")).toBeVisible();
  await expect(page.getByText("Dans ton frigo").first()).toBeVisible();
  await expect(page.getByText(/demandes? restantes? aujourd/)).toBeVisible();
  await page.getByRole("button", { name: /riz brun cuit à racheter/ }).first().click();
  await expect(page.getByText("riz brun cuit : à racheter ✓").first()).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer dans Mes recettes" }).first().click();
  await expect(page.getByRole("link", { name: "Enregistrée dans Mes recettes" })).toBeVisible();
  await expectNoOverflow(page);
});
