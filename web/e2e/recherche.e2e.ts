import { expect, test } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

test("premier ajout : des aliments courants sont proposés, puis la recherche met le quotidien en premier", async ({ page }) => {
  await member(page.request, "premier");

  // A member with no recent food and no favourite: the sheet is not empty, it proposes usual foods for the meal.
  await page.goto("/app/journal?repas=Breakfast&ajouter=1");
  const sheet = page.getByRole("dialog", { name: "Ajouter un aliment" });
  await expect(sheet.getByText("Pour commencer")).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Banane,/ })).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Oeufs brouillés,/ })).toBeVisible();
  await expect(sheet.getByText("Commence à taper pour chercher")).toHaveCount(0);
  await expectNoOverflow(page);
  // Another meal, other foods.
  await sheet.getByRole("button", { name: "Souper", exact: true }).click();
  await expect(sheet.getByRole("button", { name: /^Poulet à griller, poitrine, viande, rôtie,/ })).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Oeufs brouillés,/ })).toHaveCount(0);

  // The search: chicken breast in the first three results for "poulet", not after the butter chicken.
  await sheet.getByPlaceholder(/Poulet, riz brun/).fill("poulet");
  await expect(sheet.getByText(/^\d+ résultats?$/)).toBeVisible();
  const rows = sheet.getByRole("list").last().getByRole("listitem");
  await expect(rows.nth(0)).toContainText("Poulet");
  const top3 = (await rows.allInnerTexts()).slice(0, 3).join(" | ");
  expect(top3).toContain("Poitrine, viande, rôtie");
  expect(top3).not.toContain("Poulet au beurre");
  // "lait": milks before lettuces.
  await sheet.getByPlaceholder(/Poulet, riz brun/).fill("lait");
  await expect(rows.nth(0)).toContainText("Lait");
  expect((await rows.allInnerTexts()).slice(0, 5).join(" | ")).not.toContain("Laitue");

  // One food logged: the member now has a recent food, so the proposals give way to it.
  await sheet.getByPlaceholder(/Poulet, riz brun/).fill("banane");
  await sheet.getByRole("button", { name: /^Banane,/ }).click();
  await sheet.getByRole("button", { name: /^Ajouter au souper/ }).click();
  await expect(page.getByRole("dialog", { name: "Ajouter un aliment" })).toHaveCount(0);
  await page.goto("/app/journal?repas=Breakfast&ajouter=1");
  const again = page.getByRole("dialog", { name: "Ajouter un aliment" });
  await expect(again.getByText("Récents", { exact: true }).last()).toBeVisible();
  await expect(again.getByText("Pour commencer")).toHaveCount(0);
  await expect(again.getByRole("button", { name: /^Banane,/ })).toBeVisible();
  await expect(again.getByRole("button", { name: /^Oeufs brouillés,/ })).toHaveCount(0);
});

test("une réponse tardive ne remplace pas le dernier aliment cherché", async ({ page }) => {
  await member(page.request, "recherche-retard");
  const foods = await (await page.request.get("/api/foods?q=banane&take=1")).json();
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/foods?q=ban&*", async route => {
    await gate;
    await route.fulfill({ json: foods });
  });
  await page.goto("/app/journal?repas=Lunch&ajouter=1");
  const sheet = page.getByRole("dialog", {name:"Ajouter un aliment"});
  const search = sheet.getByPlaceholder(/Poulet, riz brun/);
  const delayed = page.waitForRequest("**/api/foods?q=ban&*");
  await search.fill("ban");
  await delayed;
  await search.fill("poulet");
  const chicken = sheet.getByRole("button", {name:/^Poulet/}).first();
  await expect(chicken).toBeVisible();
  const finished = page.waitForResponse("**/api/foods?q=ban&*");
  release();
  await (await finished).finished();
  await expect(sheet.getByRole("button", {name:/^Banane,/})).toHaveCount(0);
  await chicken.click();
  await sheet.locator("#qty").fill("");
  await expect(sheet.getByRole("button",{name:"Diminuer"})).toBeDisabled();
  await sheet.locator("#qty").fill("125,5");
  await expect(sheet.getByRole("button",{name:"Ajouter au dîner"})).toBeEnabled();
  await expectNoOverflow(page);
});

test("assiette : reprise sans renvoyer la première ligne", async ({page})=>{
  await member(page.request, "assiette");
  const writes: {clientId:string; foodId:number; quantity:number; meal:string}[] = [];
  await page.route("**/api/journal", async route=>{
    if (route.request().method() !== "POST") return route.continue();
    writes.push(route.request().postDataJSON());
    if (writes.length === 2) return route.fulfill({status:503,json:{}});
    return route.continue();
  });
  await page.goto("/app/journal?repas=Breakfast&ajouter=1");
  const sheet = page.getByRole("dialog", {name:"Ajouter un aliment"});
  const button = (name: string | RegExp) => sheet.getByRole("button",{name});
  await button("Composer une assiette").click();
  await button(/^Banane,/).click();
  await button(/^Oeufs brouillés,/).click();
  await button(/Voir mon assiette/).click();
  await button(/^Modifier la portion de Banane/).click();
  await sheet.locator("#qty").fill("1");
  await button("Garder cette portion").click();
  await button("Dîner").click();
  expect(writes).toHaveLength(0);
  await button("Ajouter au journal").click();
  await expect(sheet.getByRole("alert")).toContainText("interrompu");
  await button("Reprendre l’enregistrement").click();
  await expect(sheet).toHaveCount(0);
  expect(writes).toHaveLength(3);
  expect(writes[0].quantity).toBe(1);
  expect(writes.every(x=>x.meal==="Lunch")).toBeTruthy();
  expect(writes[0].clientId).not.toBe(writes[1].clientId);
  expect(writes[1]).toEqual(writes[2]);
});

test("repas favori : sauvegarde privée et reprise du cœur sans deuxième recette", async ({ page }) => {
  await member(page.request, "repas-favori");
  let creations = 0, hearts = 0, writes = 0;
  page.on("request", req=>{
    if (req.method() !== "POST") return;
    const path = new URL(req.url()).pathname;
    if (path === "/api/my-foods/recipes") creations++;
    if (path === "/api/journal") writes++;
  });
  await page.route("**/api/foods/*/favorite", async route=>{
    if (++hearts === 1) return route.fulfill({status:503,json:{}});
    await route.continue();
  });
  const open = () => page.goto("/app/journal?repas=Breakfast&ajouter=1");
  const sheet = page.getByRole("dialog", { name:"Ajouter un aliment" });
  const button = (name: RegExp | string) => sheet.getByRole("button",{ name });
  await open();
  await button("Composer une assiette").click();
  await button(/^Banane,/).click();
  await button(/^Oeufs brouillés,/).click();
  await button(/Voir mon assiette/).click();
  await button("Garder ce repas en favori").click();
  await sheet.getByLabel("Nom du repas").fill("Déjeuner du lundi");
  await button("Sauvegarder").click();
  await expect(sheet.getByRole("status")).toContainText("Le favori n’a pas été ajouté");
  await button("Ajouter aux favoris").click();
  await expect(sheet.getByRole("status")).toContainText("Ajoutée à tes favoris");
  await open();
  await button(/Mes repas favoris/).click();
  await button(/Déjeuner du lundi/).click();
  await expect(button(/Modifier la portion de Banane/)).toBeVisible();
  expect(creations).toBe(1);
  expect(writes).toBe(0);
});
