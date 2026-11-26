import { expect, request as pwRequest, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin, makePremium, member, sql } from "./helpers";

test("non abonné : offre Premium sur les plans", async ({ page }) => {
  await member(page.request, "free");
  await page.goto("/app/plans");
  // The showcase is open to everyone; following and creating plans is Premium.
  await expect(page.getByRole("heading", { name: "Choisis ton plan" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Suis un plan et crée les tiens/ })).toBeVisible();
});

test("plan de repas : créer et remplir une case", async ({ page }) => {
  const email = await member(page.request, "plan");
  makePremium(email);
  await page.goto("/app/plans");
  await page.getByRole("button", { name: /Créer mon plan/ }).first().click();
  await page.getByRole("button", { name: /Page blanche/ }).click();
  await page.getByRole("button", { name: /Une semaine/ }).click();
  await expect(page).toHaveURL(/\/app\/plans\/[0-9a-f-]+$/);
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
  await page.goto("/app/plans");
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page.getByText("Ajusté pour toi")).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: /Commencer ce plan/ }).click();
  await expect(page).toHaveURL(/\/app\/plans$/);
  // The plan you follow is on top of Plans.
  await expect(page.getByRole("heading", { name }).first()).toBeVisible();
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

test("en une phrase : texte, révision, ajout (fournisseur Fake)", async ({ page }) => {
  const email = await member(page.request, "phrase");
  makePremium(email);
  const cfg = await (await page.request.get("/api/journal/text/status")).json();
  test.skip(!cfg.enabled, "MealPhoto__Provider n'est pas Fake sur cette API");
  await page.goto("/app/journal?repas=Lunch&ajouter=1&mode=phrase");
  await page.getByLabel("Décris ton repas").fill("150 g riz brun et 2 oeufs");
  await page.getByRole("button", { name: "Trouver mes aliments" }).click();
  await expect(page.getByText("Tu as dit").first()).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: /Ajouter 2 aliments au dîner/ }).click();
  await expect.poll(async () => {
    const day = await (await page.request.get(`/api/journal/${new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })}`)).json();
    return day.meals.find((m: { meal: string }) => m.meal === "Lunch").entries.length;
  }).toBe(2);
});

test("plan suivi dans le journal : prévu, mangé, remplacer, il te reste", async ({ page }) => {
  const email = await member(page.request, "suivi");
  makePremium(email);
  const find = async (q: string) => {
    const l: { id: number; name: string }[] = await (await page.request.get(`/api/foods?q=${encodeURIComponent(q)}&take=50`)).json();
    return l.find((f) => f.name === q) ?? l[0];
  };
  const chicken = await find("Poulet à griller, poitrine, viande, rôtie");
  const rice = await find("Riz brun à grains longs, cuit");
  const plan = await (await page.request.post("/api/meal-plans", { data: { kind: "Weekly" } })).json();
  for (let d = 0; d < 7; d++) {
    await page.request.put(`/api/meal-plans/${plan.id}/slots`, { data: { dayIndex: d, meal: "Lunch", isSnack: false, slot: 0, foodId: chicken.id, quantity: 100 } });
    await page.request.put(`/api/meal-plans/${plan.id}/slots`, { data: { dayIndex: d, meal: "Lunch", isSnack: false, slot: 3, foodId: rice.id, quantity: 175 } });
  }
  // The toggle on the plan's page puts it in the journal.
  await page.goto("/app/plans");
  await page.getByRole("link", { name: /Semaine/ }).first().click();
  await page.getByRole("switch", { name: /Afficher ce plan dans mon journal/ }).click();
  await expect(page.getByRole("switch", { name: /Ce plan est dans ton journal/ })).toHaveAttribute("aria-checked", "true");

  await page.goto("/app/journal");
  await expect(page.getByText("Prévu par ton plan")).toBeVisible();
  await expect(page.getByText(/0 sur 2 aliments prévus notés/)).toBeVisible();
  await page.getByRole("button", { name: /Mangé : Poulet/ }).click();
  await expect(page.getByText(/1 sur 2 aliments prévus notés/)).toBeVisible();

  // "Il te reste": shown once something is noted, one tap adds a suggestion.
  await expect(page.getByRole("heading", { name: /Il te reste \d+ g de protéines/ })).toBeVisible();
  await expectNoOverflow(page);

  // Swap the rice for an equivalent: the planned row is covered.
  await page.getByRole("button", { name: /Remplacer Riz brun/ }).click();
  await expect(page.getByText(/Même apport en glucides/)).toBeVisible();
  await page.getByRole("dialog").getByRole("listitem").first().getByRole("button").click();
  await expect(page.getByText(/Journée du plan complétée/)).toBeVisible();
});
