import { expect, test, type Page } from "@playwright/test";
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
  await expect(page.getByRole("dialog", { name: "Camille, voici ton plan." })).toBeVisible();
  await expect(page.getByText("kcal par jour")).toBeVisible();
  await page.getByRole("button", { name: /C'est parti/ }).click();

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

/** Manual barcode entry: the scanner switches to it by itself when there is no camera, otherwise we ask for it. */
async function manualCode(page: Page, code: string) {
  const field = page.getByLabel("Numéro sous le code-barres");
  const manual = page.getByRole("button", { name: "Entrer le code à la main" });
  // The button can vanish mid-click when the camera check fails and the field opens on its own.
  if (!(await field.isVisible())) await manual.click({ timeout: 3000 }).catch(() => {});
  await field.fill(code);
}

test("scan : code entré à la main, produit déjà connu", async ({ page }) => {
  const code = String(2_000_000_000_000 + Math.floor(Math.random() * 1e9)).slice(0, 13);
  sql(`insert into "Foods" ("Name","NormalizedName","Group","Unit","Portion","Kcal","ProteinG","CarbG","FatG","Barcode","Source","IsActive","ServingQuantity")
       values ('Barre e2e ${code}','barre e2e ${code}','Carb','Gram',100,420,8,62,15,'${code}','off',true,0)`);
  await member(page.request, "scan");
  await page.goto("/app/journal?repas=Snack&ajouter=1");
  await page.getByRole("button", { name: "Scanner un code-barres" }).click();
  await manualCode(page, code);
  await page.getByRole("button", { name: "Chercher le produit" }).click();
  await expect(page.getByText(`Barre e2e ${code}`)).toBeVisible();
  await page.getByRole("button", { name: "Ajouter aux collations" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`Barre e2e ${code}`) })).toBeVisible();
});

test("scan : la portion de l'emballage est proposée (1 gomme, pas 100 g)", async ({ page }) => {
  const code = String(3_000_000_000_000 + Math.floor(Math.random() * 1e9)).slice(0, 13);
  sql(`insert into "Foods" ("Name","NormalizedName","Group","Unit","Portion","Kcal","ProteinG","CarbG","FatG","Barcode","Source","IsActive","ServingQuantity","ServingLabel")
       values ('Gomme e2e ${code}','gomme e2e ${code}','Carb','Gram',100,375,0,95,1,'${code}','off',true,1.5,'1 gomme')`);
  await member(page.request, "gomme");
  await page.goto("/app/journal?repas=Snack&ajouter=1");
  await page.getByRole("button", { name: "Scanner un code-barres" }).click();
  await manualCode(page, code);
  await page.getByRole("button", { name: "Chercher le produit" }).click();
  await expect(page.getByText("Portion : 1 gomme (1,5 g)")).toBeVisible();
  await expect(page.getByLabel("Quantité (g)")).toHaveValue("1.5");
  await page.getByRole("button", { name: "2×" }).click();
  await expect(page.getByText("= 2 × 1 gomme")).toBeVisible();
  await expectNoOverflow(page);
});

test("habitudes : ajouter le jeûne, le cocher, le retirer", async ({ page }) => {
  await member(page.request, "jeune");
  await page.goto("/app");
  await expect(page.getByRole("checkbox", { name: "Jeûne respecté" })).toHaveCount(0);
  await page.getByRole("button", { name: /Ajoute-le à tes habitudes/ }).click();
  const fast = page.getByRole("checkbox", { name: "Jeûne respecté" });
  await fast.click();
  await expect(fast).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("checkbox")).toHaveCount(5);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Jeûne respecté" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Retirer le jeûne de mes habitudes" }).click();
  await expect(page.getByRole("checkbox", { name: "Jeûne respecté" })).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(4); // water is a row of glasses, not a checkbox
});

test("malbouffe : un repas de restaurant montre son sodium, et le bilan l'additionne", async ({ page }) => {
  await member(page.request, "pfk");
  await page.goto("/app/journal?repas=Lunch&ajouter=1");
  await page.getByPlaceholder("Poulet, riz brun, pomme…").fill("pfk poitrine");
  await page.getByRole("button", { name: /PFK \/ KFC/ }).first().click();
  await expect(page.getByText(/^Sodium \d[\d\s]* mg · Gras saturés/)).toBeVisible();
  await page.getByRole("button", { name: "Ajouter au dîner" }).click();
  // A food with a glycemic index (cola) so the recap shows its GI section.
  const cola = (await (await page.request.get("/api/foods?q=cola&take=10")).json()).find((f: { glycemicIndex?: number }) => f.glycemicIndex);
  expect(cola).toBeTruthy();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  expect((await page.request.post("/api/journal", { data: { date: today, meal: "Lunch", foodId: cola.id, quantity: 355 } })).ok()).toBe(true);
  await page.goto("/app/progres");
  await expect(page.getByRole("heading", { name: "Sodium et gras saturés" })).toBeVisible();
  await expect(page.getByText("Ce qui a apporté le plus de sodium")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vitamines et minéraux" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Indice glycémique" })).toBeVisible();
  await page.getByText("Potassium", { exact: true }).click();
  await expect(page.locator("details[open]").getByText(/Son rôle :/)).toBeVisible();
  await expectNoOverflow(page);
});

test("mon frigo : ajouter, expire demain, épuisé puis racheté", async ({ page }) => {
  await member(page.request, "frigo");
  await page.goto("/app/frigo");
  await expect(page.getByText("Rien ici pour l'instant")).toBeVisible();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await page.getByLabel("Aliment", { exact: true }).fill("Lait 2 % e2e");
  await page.getByLabel(/Quantité/).fill("2");
  await page.getByLabel("Unité").selectOption("l");
  await page.getByRole("button", { name: "3 jours" }).click();
  await page.getByLabel("Date d'expiration").fill(new Date(Date.now() + 86400000).toLocaleDateString("en-CA", { timeZone: "America/Toronto" }));
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Expire demain")).toBeVisible();
  await expect(page.getByText("À utiliser bientôt")).toBeVisible();
  await expectNoOverflow(page);

  await page.goto("/app");
  await expect(page.getByRole("link", { name: /À utiliser bientôt/ })).toBeVisible();

  await page.goto("/app/frigo");
  await page.getByRole("button", { name: "Lait 2 % e2e : épuisé, à racheter" }).click();
  await page.getByRole("tab", { name: /À racheter/ }).click();
  await expect(page.getByText("Lait 2 % e2e")).toBeVisible();
  await page.getByRole("button", { name: "Racheté" }).click();
  await expect(page.getByText("Rien à racheter")).toBeVisible();
  await page.getByRole("tab", { name: /Frigo/ }).click();
  await expect(page.getByText("Lait 2 % e2e")).toBeVisible();
});

test("mon frigo : « Utilisé » ajoute au journal, ou marque seulement utilisé", async ({ page }) => {
  await member(page.request, "frigoutil");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  expect((await page.request.post(`/api/fridge?today=${today}`, { data: { name: "Yogourt grec", quantity: 750, unit: "g", location: "Fridge" } })).ok()).toBeTruthy();
  await page.goto("/app/frigo");

  // Typed by hand: the member says which food it is, then it goes to today's journal.
  await page.getByRole("button", { name: "Yogourt grec : utilisé aujourd'hui" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText(/dis-nous lequel/)).toBeVisible();
  await sheet.getByRole("list", { name: "Aliments trouvés" }).getByRole("button").first().click();
  await sheet.getByRole("button", { name: /^Ajouter (au|aux) / }).click();
  await expect(page.getByRole("status").filter({ hasText: /Ajouté (au|aux) / })).toBeVisible();
  await expectNoOverflow(page);
  const day = await (await page.request.get(`/api/journal/${today}`)).json();
  expect(day.meals.flatMap((m: { entries: unknown[] }) => m.entries)).toHaveLength(1);
  const item = async () => (await (await page.request.get(`/api/fridge?today=${today}`)).json()).items[0];
  expect((await item()).foodId).not.toBeNull();
  expect((await item()).lastUsedOn).toBe(today);

  // Now linked: straight to the portion. "Pas mangé" adds nothing to the journal.
  await page.getByRole("button", { name: "Yogourt grec : utilisé aujourd'hui" }).click();
  await expect(sheet.getByRole("button", { name: /^Ajouter (au|aux) / })).toBeVisible();
  await sheet.getByRole("button", { name: "Pas mangé ? Juste marquer utilisé" }).click();
  await expect(sheet).toBeHidden();
  const after = await (await page.request.get(`/api/journal/${today}`)).json();
  expect(after.meals.flatMap((m: { entries: unknown[] }) => m.entries)).toHaveLength(1);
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
  // The browser runs in America/Toronto: "yesterday" must be its yesterday, not the runner's (UTC).
  const yesterday = new Date(Date.now() - 86_400_000).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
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

  // Touch a day to take it out of the averages, then back to the whole week.
  const todayLabel = new Date().toLocaleDateString("fr-CA", { weekday: "long", day: "numeric", timeZone: "America/Toronto" });
  const todayChip = page.getByRole("button", { name: `${todayLabel}, noté` });
  await expect(todayChip).toHaveAttribute("aria-pressed", "true");
  await todayChip.click();
  await expect(page.getByRole("heading", { name: "Bilan de 6 jours sur 7" })).toBeVisible();
  await expect(page.getByText("1 / 6")).toBeVisible();
  await expect(todayChip).toHaveAttribute("aria-pressed", "false");
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Toute la semaine" }).click();
  await expect(page.getByText("2 / 7")).toBeVisible();
});

test("épicerie scannée dans le frigo, puis le journal en retire (avec annulation)", async ({ page }) => {
  const code = String(2_100_000_000_000 + Math.floor(Math.random() * 1e9)).slice(0, 13);
  sql(`insert into "Foods" ("Name","NormalizedName","Group","Unit","Portion","Kcal","ProteinG","CarbG","FatG","Barcode","Source","IsActive","ServingQuantity","PackageQuantity")
       values ('Lait e2e ${code}','lait e2e ${code}','Protein','Milliliter',100,50,3.4,4.8,2,'${code}','off',true,250,1000)`);
  await member(page.request, "epicerie");
  await page.goto("/app/frigo");
  await page.getByRole("button", { name: "Scanner l'épicerie" }).first().click();
  await manualCode(page, code);
  await page.getByRole("button", { name: "Chercher le produit" }).click();
  await expect(page.getByText(`Lait e2e ${code}`)).toBeVisible();
  await expect(page.getByText("1 l", { exact: true })).toBeVisible();
  await expect(page.getByText("Ajouté", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Terminer" }).last().click();

  await page.goto("/app/journal?repas=Breakfast&ajouter=1");
  await page.getByPlaceholder("Poulet, riz brun, pomme…").fill(`lait e2e ${code}`);
  await page.getByRole("button", { name: new RegExp(`Lait e2e ${code}`) }).first().click();
  await page.getByLabel(/Quantité/).fill("250");
  await page.getByRole("button", { name: "Ajouter au déjeuner" }).click();
  await expect(page.getByText(`Frigo : reste 0,75 l de Lait e2e ${code}`)).toBeVisible();
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect.poll(async () => {
    const f = await (await page.request.get("/api/fridge")).json();
    return f.items.find((i: { name: string }) => i.name === `Lait e2e ${code}`)?.quantity;
  }).toBe(1);
});

test("aujourd'hui : anneaux, journée en cartes et célébration à la cible de protéines", async ({ page }) => {
  await member(page.request, "celebre");
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/(Bon matin|Bon après-midi|Bonsoir), Julie\./);
  await expect(page.getByText("Commence par ton déjeuner, on s'occupe du reste.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Défi protéines" })).toBeVisible();

  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const food = (await (await page.request.get("/api/foods?q=poitrine%20poulet&take=1")).json())[0];
  expect((await page.request.post("/api/journal", { data: { date: today, meal: "Dinner", foodId: food.id, quantity: 2000 } })).ok()).toBeTruthy();
  await page.reload();
  // The first entry unlocks a badge: it comes first, the protein moment on the next visit.
  const badge = page.getByRole("dialog", { name: "Premier pas!" });
  await expect(badge).toBeVisible();
  await badge.getByRole("button", { name: "Continuer" }).click();
  await page.reload();
  const dialog = page.getByRole("dialog", { name: "Protéines : cible atteinte!" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Continuer" }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload(); // once a day only
  await expect(page.getByRole("region", { name: "Calories et macronutriments" })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expectNoOverflow(page);
});

test("ta semaine : story en écrans et image à partager", async ({ page }) => {
  await member(page.request, "semaine");
  await page.goto("/app/semaine");
  await expect(page.getByText("Ta semaine commence ici.")).toBeVisible();

  // Last Sunday as seen by the browser (America/Toronto).
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Toronto" }));
  const sunday = new Date(now); sunday.setDate(now.getDate() - now.getDay());
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const food = (await (await page.request.get("/api/foods?q=yogourt%20grec&take=1")).json())[0];
  for (const back of [0, 1, 2]) {
    const d = new Date(sunday); d.setDate(sunday.getDate() - back);
    expect((await page.request.post("/api/journal", { data: { date: iso(d), meal: "Breakfast", foodId: food.id, quantity: 175 } })).ok()).toBeTruthy();
  }
  await page.reload();
  await expect(page.getByText(/jours notés au journal/)).toBeVisible();
  await expect(page.getByText("3/7")).toBeVisible();
  await page.getByRole("button", { name: "Écran suivant" }).click();
  await expect(page.getByText("de protéines.")).toBeVisible();
  for (let k = 0; k < 4 && await page.getByRole("button", { name: "Écran suivant" }).count(); k++) await page.getByRole("button", { name: "Écran suivant" }).click();
  await expect(page.getByRole("button", { name: "Partager en story" })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Partager en story" }).click()]);
  expect(download.suggestedFilename()).toBe("ma-semaine-iam-nutrition.png");
  await page.getByRole("button", { name: "Fermer" }).click();
  await expect(page).toHaveURL(/\/app$/);
});

test("badges : progression, débloqués en premier", async ({ page }) => {
  await member(page.request, "badges");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const food = (await (await page.request.get("/api/foods?q=pomme&take=1")).json())[0];
  expect((await page.request.post("/api/journal", { data: { date: today, meal: "Snack", foodId: food.id, quantity: 1 } })).ok()).toBeTruthy();
  await page.goto("/app/badges");
  await expect(page.getByText(/1 sur \d+ débloqués/)).toBeVisible();
  await expect(page.getByRole("listitem").first()).toContainText("Premier pas");
  await expect(page.getByRole("listitem").first()).toContainText("Débloqué");
  await expect(page.getByText("1 / 7")).toBeVisible(); // une semaine
  await expectNoOverflow(page);
});

test("bouton + : menu d'ajout rapide, scanner en un geste", async ({ page }) => {
  await member(page.request, "plus");
  await page.goto("/app");
  await page.getByRole("button", { name: /^Ajouter : aliment/ }).click();
  const menu = page.getByRole("dialog", { name: "Ajouter" });
  await expect(menu.getByRole("link", { name: /Aliment/ })).toBeVisible();
  await expect(menu.getByRole("link", { name: /Photo du repas/ })).toContainText("Premium");
  await menu.getByRole("link", { name: /Scanner/ }).click();
  await expect(page).toHaveURL(/\/app\/journal/);
  await expect(page.getByText(/Place le code-barres dans le cadre|Numéro sous le code-barres|Aucune caméra|caméra/).first()).toBeVisible();
});

test("mode sombre : choisi dans Compte, gardé au rechargement, pas sur le site public", async ({ page }) => {
  await member(page.request, "sombre");
  await page.goto("/app/compte");
  await page.getByRole("radio", { name: /Sombre/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/app/journal");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expectNoOverflow(page);
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
  await page.goto("/app/compte");
  await page.getByRole("radio", { name: /Clair/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("hors ligne : voir sa journée, noter un repas, envoi au retour du réseau", async ({ page, context }) => {
  await member(page.request, "horsligne");
  // With network: one apple, so the day and the food are known on this device.
  await page.goto("/app/journal?repas=Lunch&ajouter=1");
  await page.getByPlaceholder("Poulet, riz brun, pomme…").fill("pomme");
  await page.getByRole("button", { name: /Pomme avec pelure/ }).first().click();
  await page.getByRole("button", { name: "Ajouter au dîner" }).click();
  await expect(page.getByRole("button", { name: /Pomme avec pelure/ })).toHaveCount(1);

  // The service worker keeps Aujourd'hui and the Journal; one more visit of each under its control keeps their files.
  await page.waitForFunction(async () => {
    const c = await caches.open("iam-static-v3");
    return !!(await c.match("/app")) && !!(await c.match("/app/journal"));
  }, null, { timeout: 20_000 });
  await page.goto("/app");
  await expect(page.getByText(/kcal/).first()).toBeVisible();
  await page.goto("/app/journal");
  await expect(page.getByRole("button", { name: /Pomme avec pelure/ })).toHaveCount(1);

  await context.setOffline(true);
  await page.goto("/app");
  await expect(page.getByText("Hors ligne.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Julie/ })).toBeVisible();

  // Log a second apple without network: found in the foods already seen, kept as "En attente".
  await page.goto("/app/journal?repas=Dinner&ajouter=1");
  await page.getByPlaceholder("Poulet, riz brun, pomme…").fill("pomme");
  await expect(page.getByText(/Hors ligne : la recherche/)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: /Pomme avec pelure/ }).first().click();
  await page.getByRole("button", { name: "Ajouter au souper" }).click();
  await expect(page.getByText("En attente", { exact: true })).toHaveCount(1);
  await expect(page.getByText(/1 ajout en attente/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("En attente", { exact: true })).toHaveCount(1);
  await expectNoOverflow(page);

  // Network back: sent by itself, the journal shows both apples from the server.
  await context.setOffline(false);
  await expect(page.getByText(/1 ajout envoyé/)).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText("En attente", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Pomme avec pelure/ })).toHaveCount(2);
});

test("liste d'épicerie sans plan : la page Plans explique pourquoi", async ({ page }) => {
  await member(page.request, "epicerie");
  await page.goto("/app/plans?vue=epicerie");
  await expect(page.getByText("Pas encore de liste d'épicerie.")).toBeVisible();
  // A member with a single space gets no space switch.
  await expect(page.getByRole("navigation", { name: "Changer d'espace" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Plans", exact: true })).toBeVisible();
});
