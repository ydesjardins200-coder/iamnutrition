import { expect, test } from "@playwright/test";
import { PASSWORD, expectNoOverflow, member, sql, uniqueEmail } from "./helpers";

test("inscription puis profil en 4 étapes", async ({ page }) => {
  const email = uniqueEmail("signup");
  await page.goto("/inscription");
  await page.getByLabel("Adresse courriel").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /Créer mon compte/ }).click();
  await expect(page.getByRole("heading", { name: "Parle-nous de toi" })).toBeVisible();

  await page.getByLabel("Prénom").fill("Camille");
  await page.getByLabel("Date de naissance").fill("1992-06-15");
  await page.getByRole("checkbox", { name: /J'accepte que mes renseignements de santé/ }).check();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("heading", { name: "Tes mensurations" })).toBeVisible();
  await page.getByLabel("Poids (lb)").fill("150");
  await page.getByLabel("Taille (pi)").fill("5");
  await page.getByLabel("(po)").fill("6");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Voir mes besoins" }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText(/kcal/).first()).toBeVisible();
  await expectNoOverflow(page);
});

test("journal : ajouter, modifier, retirer un aliment", async ({ page }) => {
  await member(page.request, "journal");
  await page.goto("/app/journal?repas=Lunch&ajouter=1");
  await page.getByPlaceholder("Poulet, riz brun, pomme…").fill("pomme");
  await page.getByRole("button", { name: /Pomme avec pelure/ }).first().click();
  await page.getByRole("button", { name: "Ajouter au dîner" }).click();
  const entry = page.getByRole("button", { name: /Pomme avec pelure/ });
  await expect(entry).toBeVisible();
  await expectNoOverflow(page);

  await entry.click();
  await page.getByLabel(/Quantité/).fill("2");
  await page.getByRole("button", { name: /Enregistrer|Ajouter au dîner/ }).click();
  await expect(page.getByText(/^2 unité\(s\)/)).toBeVisible();

  await page.getByRole("button", { name: /Pomme avec pelure/ }).click();
  await page.getByRole("button", { name: "Retirer du journal" }).click();
  await expect(page.getByRole("button", { name: /Pomme avec pelure/ })).toHaveCount(0);
});

test("progrès : ajouter une pesée", async ({ page }) => {
  await member(page.request, "weight");
  await page.goto("/app/progres?pesee=1");
  await page.getByLabel("Poids (kg)").fill("69.4");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("69,4 kg").first()).toBeVisible();
});

test("scan : code entré à la main, produit déjà connu", async ({ page }) => {
  const code = String(2_000_000_000_000 + Math.floor(Math.random() * 1e9)).slice(0, 13);
  sql(`insert into "Foods" ("Name","NormalizedName","Group","Unit","Portion","Kcal","ProteinG","CarbG","FatG","Barcode","Source","IsActive")
       values ('Barre e2e ${code}','barre e2e ${code}','Carb','Gram',100,420,8,62,15,'${code}','off',true)`);
  await member(page.request, "scan");
  await page.goto("/app/journal?repas=Snack&ajouter=1");
  await page.getByRole("button", { name: "Scanner un code-barres" }).click();
  await page.getByRole("button", { name: "Entrer le code à la main" }).click();
  await page.getByLabel("Numéro sous le code-barres").fill(code);
  await page.getByRole("button", { name: "Chercher le produit" }).click();
  await expect(page.getByText(`Barre e2e ${code}`)).toBeVisible();
  await page.getByRole("button", { name: "Ajouter aux collations" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`Barre e2e ${code}`) })).toBeVisible();
});

test("compte : exporter mes données", async ({ page }) => {
  await member(page.request, "export");
  const res = await page.request.get("/api/account/export");
  expect(res.ok()).toBeTruthy();
  const data = await res.json();
  expect(data.profile.firstName).toBe("Julie");
  expect(Array.isArray(data.journal)).toBeTruthy();
});

test("journal : comme hier, et bilan de la semaine", async ({ page }) => {
  await member(page.request, "copy");
  const d = new Date(); d.setDate(d.getDate() - 1);
  const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const food = (await (await page.request.get("/api/foods?q=pomme&take=1")).json())[0];
  expect((await page.request.post("/api/journal", { data: { date: yesterday, meal: "Breakfast", foodId: food.id, quantity: 1 } })).ok()).toBeTruthy();

  await page.goto("/app/journal");
  await page.getByRole("button", { name: "Copier la journée d'hier" }).waitFor();
  await page.getByRole("button", { name: "Comme hier" }).click();
  await expect(page.getByText(/Déjeuner d'hier copié/)).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(food.name.slice(0, 15)) })).toBeVisible();
  await expectNoOverflow(page);

  await page.goto("/app/progres");
  await expect(page.getByRole("heading", { name: "Bilan des 7 derniers jours" })).toBeVisible();
  await expect(page.getByText("2 / 7")).toBeVisible();
});
