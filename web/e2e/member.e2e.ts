import { expect, test, type Page } from "@playwright/test";
import { PASSWORD, expectNoOverflow, makePremium, member, sql, uniqueEmail } from "./helpers";

test("inscription puis profil en 5 étapes (avis légal et bilan de santé)", async ({ page }) => {
  const email = uniqueEmail("signup");
  await page.goto("/inscription");
  await page.getByLabel("Adresse courriel").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /Créer mon compte/ }).click();
  await expect(page.getByRole("heading", { name: "Parle-nous de toi" })).toBeVisible();

  await page.getByLabel("Prénom").fill("Camille");
  await page.getByLabel("Date de naissance").fill("1992-06-15");
  await page.getByRole("checkbox", { name: /J'accepte que mes renseignements de santé/ }).check();
  // Dom's legal notice must be accepted.
  await expect(page.getByText(/ne constituent en aucun cas un diagnostic/)).toBeVisible();
  await page.getByRole("checkbox", { name: /J'ai lu et j'accepte l'avis légal/ }).check();
  await page.getByRole("button", { name: "Continuer" }).click();
  // Health check: every question answered yes or no; a "yes" shows the caution.
  await expect(page.getByRole("heading", { name: "Ton bilan de santé" })).toBeVisible();
  const groups = page.getByRole("group");
  await expect(groups).toHaveCount(11);
  const n = await groups.count();
  for (let i = 0; i < n; i++) await groups.nth(i).getByRole("button", { name: i === 0 ? "Oui" : "Non" }).click();
  await expect(page.getByText(/Parle à ton médecin avant de commencer/)).toBeVisible();
  await page.getByRole("checkbox", { name: /J'accepte que ces réponses soient conservées/ }).check();
  await expectNoOverflow(page);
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
  // The notice and the answers are kept, dated.
  const hc = await (await page.request.get("/api/health-check")).json();
  expect(hc.disclaimerAcceptedAt).toBeTruthy();
  expect(hc.checkedAt).toBeTruthy();
  expect(hc.exerciseCaution).toBe(true);
});

/** First step of the first profile, filled in and passed. */
async function firstStep(page: Page) {
  await page.getByLabel("Prénom").fill("Camille");
  await page.getByLabel("Date de naissance").fill("1992-06-15");
  await page.getByRole("checkbox", { name: /J'accepte que mes renseignements de santé/ }).check();
  await page.getByRole("checkbox", { name: /J'ai lu et j'accepte l'avis légal/ }).check();
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("heading", { name: "Ton bilan de santé" })).toBeVisible();
}
async function newAccount(page: Page, tag: string) {
  const data = { email: uniqueEmail(tag), password: PASSWORD };
  expect((await page.request.post("/api/auth/register", { data })).ok()).toBeTruthy();
  expect((await page.request.post("/api/auth/login?useCookies=true", { data })).ok()).toBeTruthy();
}

test("bilan de santé à l'inscription : un échec ne passe jamais pour un bilan rempli", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await newAccount(page, "bilan-echec");
  let answer: "wait" | "fail" | "empty" | "ok" = "wait";
  let release = () => {};
  await page.route("**/api/health-check/questions", async (r) => {
    if (answer === "wait") await new Promise<void>((ok) => { release = ok; });
    if (answer === "fail") return r.fulfill({ status: 503, json: {} });
    if (answer === "empty") return r.fulfill({ json: [] });
    return r.continue();
  });
  await page.goto("/app/profil");
  await firstStep(page);
  const next = page.getByRole("button", { name: "Continuer", exact: true });
  await expect(page.getByText("Chargement des questions…")).toBeVisible();
  await expect(next).toBeDisabled();
  answer = "fail"; release();
  await expect(page.getByText("Les questions ne se chargent pas.")).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0); // no consent for answers that were never asked
  await expect(next).toBeDisabled();
  await expectNoOverflow(page);
  answer = "empty";
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.getByText("Les questions ne se chargent pas.")).toBeVisible();
  answer = "ok";
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(page.getByRole("group")).toHaveCount(11);
  await expect(next).toBeEnabled();
});

test("bilan de santé à l'inscription : remis à plus tard, il reste à remplir", async ({ page }) => {
  await newAccount(page, "bilan-plus-tard");
  await page.route("**/api/health-check/questions", (r) => r.fulfill({ status: 503, json: {} }));
  await page.goto("/app/profil");
  await firstStep(page);
  await page.getByRole("button", { name: "Remplir mon bilan plus tard" }).click();
  await expect(page.getByRole("heading", { name: "Tes mensurations" })).toBeFocused();
  await page.getByLabel("Poids (lb)").fill("150");
  await page.getByLabel("Taille (pi)").fill("5");
  await page.getByLabel("(po)").fill("6");
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Voir mes besoins" }).click();
  await expect(page.getByRole("dialog", { name: "Camille, voici ton plan." })).toBeVisible();
  expect((await (await page.request.get("/api/health-check")).json()).checkedAt).toBeNull();
  await page.goto("/app/entrainement");
  await expect(page.getByRole("link", { name: /Remplis ton bilan de santé/ })).toBeVisible();
});

test("bilan de santé à l'inscription : la première réponse manquante vient à l'écran, rien de santé n'est gardé dans le navigateur", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  await newAccount(page, "reponse-manque");
  await page.goto("/app/profil");
  await firstStep(page);
  await expect(page.getByRole("heading", { name: "Ton bilan de santé" })).toBeInViewport();
  const groups = page.getByRole("group");
  await expect(groups).toHaveCount(11);
  for (let i = 1; i < 11; i++) await groups.nth(i).getByRole("button", { name: "Non" }).click();
  await page.getByRole("checkbox", { name: /J'accepte que ces réponses soient conservées/ }).check();
  const next = page.getByRole("button", { name: "Continuer", exact: true });
  await next.click();
  await expect(page.getByText("Il manque 1 réponse.")).toBeAttached();
  await expect(page.getByText("Réponse manquante")).toHaveCount(1);
  await expect(groups.first().getByRole("button", { name: "Oui" })).toBeFocused();
  await expect(groups.first()).toBeInViewport();
  await groups.first().getByRole("button", { name: "Non" }).click();
  await expect(page.getByText("Réponse manquante")).toHaveCount(0);
  await expect(groups.nth(4).getByRole("button", { name: "Non" })).toHaveAttribute("aria-pressed", "true"); // the others are kept
  await next.click();
  await expect(page.getByRole("heading", { name: "Tes mensurations" })).toBeInViewport();
  await page.getByLabel("Poids (lb)").fill("150");

  // A reload: the first step is filled in again; no health answer and no measure was left in the browser.
  const kept = await page.evaluate(() => JSON.stringify([{ ...sessionStorage }, { ...localStorage }]));
  expect(kept).toContain("Camille");
  expect(kept).not.toMatch(/weightKg|answers|bilan/i);
  await page.reload();
  await expect(page.getByLabel("Prénom")).toHaveValue("Camille");
  await expect(page.getByLabel("Date de naissance")).toHaveValue("1992-06-15");
  // Another account in the same tab starts empty.
  await page.context().clearCookies();
  await newAccount(page, "autre-compte");
  await page.goto("/app/profil");
  await expect(page.getByLabel("Prénom")).toHaveValue("");
});

test("calculateur puis inscription : les réponses sont reprises dans le premier profil", async ({ page }) => {
  // The calculator's form as a visitor would have filled it (it keeps it for the tab), then the calculation itself.
  // (Put in place before the page's own scripts run, so the form opens with them.)
  await page.addInitScript(() => { if (location.pathname === "/calculateur") sessionStorage.setItem("iam_calc_form_v1", JSON.stringify({ age: "34", sex: "F", weightKg: 80, heightCm: 172, imperial: false, level: "Active", exerciseOn: false, goal: "Lose", pace: -0.1, special: false })); });
  await page.goto("/calculateur");
  await expect(page.getByRole("spinbutton", { name: "Âge" })).toHaveValue("34"); // the saved answers are back in the form
  await page.getByRole("button", { name: /Suivant/ }).click();
  await page.getByRole("button", { name: /Suivant/ }).click();
  await page.getByRole("button", { name: /Calculer mes besoins/ }).first().click();
  const cta = page.locator("div", { has: page.getByRole("heading", { name: "Suis tes progrès au quotidien" }) }).last();
  await expect(cta).toContainText("Ton profil utilisera le rythme recommandé");
  await cta.getByRole("link", { name: /Commencer gratuitement/ }).click();

  await expect(page).toHaveURL(/\/inscription$/);
  await expect(page.getByText(/Tes réponses du calculateur te suivent/)).toBeVisible();
  await page.getByLabel("Adresse courriel").fill(uniqueEmail("calc"));
  await page.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: /Créer mon compte/ }).click();

  await page.getByLabel("Prénom").fill("Maude");
  await page.getByLabel("Date de naissance").fill("1992-06-15");
  await page.getByRole("checkbox", { name: /J'accepte que mes renseignements de santé/ }).check();
  await page.getByRole("checkbox", { name: /J'ai lu et j'accepte l'avis légal/ }).check();
  await page.getByRole("button", { name: "Continuer" }).click();
  const groups = page.getByRole("group");
  await expect(groups).toHaveCount(11);
  for (let i = 0; i < 11; i++) await groups.nth(i).getByRole("button", { name: "Non" }).click();
  await page.getByRole("checkbox", { name: /J'accepte que ces réponses soient conservées/ }).check();
  await page.getByRole("button", { name: "Continuer" }).click();
  // Measurements: already there, in the units chosen in the calculator, with a note saying where they come from.
  await expect(page.getByRole("heading", { name: "Tes mensurations" })).toBeVisible();
  await expect(page.getByRole("note")).toContainText("Repris de ton calcul sur le site");
  await expect(page.getByLabel("Poids (kg)")).toHaveValue("80");
  await expect(page.getByLabel("Taille (cm)")).toHaveValue("172");
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("note").filter({ hasText: "Ton profil utilise le rythme recommandé" })).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.getByRole("button", { name: "Voir mes besoins" }).click();
  await expect(page.getByRole("dialog", { name: "Maude, voici ton plan." })).toBeVisible();
  // Saved as answered in the calculator, without retyping; the carried answers are then dropped.
  const profile = await (await page.request.get("/api/profile")).json();
  expect(profile).toMatchObject({ sex: "F", weightKg: 80, heightCm: 172, activityLevel: "Active", goal: "Lose" });
  expect(await page.evaluate(() => sessionStorage.getItem("iam_calc_profil_v1"))).toBeNull();
});

test("membre connecté sur le site : « Mon espace » au menu, l'inscription mène à son espace", async ({ page }) => {
  await member(page.request, "menu");
  await page.goto("/app"); // the app notes on this browser that a member is logged in
  await expect(page.getByText(/kcal/).first()).toBeVisible();
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Mon espace" })).toBeVisible();
  await expect(header.getByRole("link", { name: "Se connecter" })).toHaveCount(0);
  await page.getByRole("button", { name: "Ouvrir le menu" }).click();
  await expect(page.locator("#menu-site").getByRole("link", { name: "Ouvrir mon espace" })).toHaveAttribute("href", "/app");
  await expect(page.locator("#menu-site").getByRole("link", { name: "Se connecter" })).toHaveCount(0);
  // A "Commencer gratuitement" button somewhere on the site: no sign-up form for a member.
  await page.goto("/inscription");
  await expect(page).toHaveURL(/\/app$/);
});

test("fonction verrouillée : la page Abonnement la nomme, puis y ramène après le paiement", async ({ page }) => {
  await member(page.request, "verrou");
  await page.goto("/app/plans");
  await page.getByRole("link", { name: /Suis un plan et crée les tiens/ }).click();
  await expect(page).toHaveURL(/\/app\/abonnement\?pour=plans&retour=%2Fapp%2Fplans$/);
  await expect(page.getByRole("note")).toContainText("Tu voulais les plans de repas et la liste d'épicerie : c'est inclus dans Premium.");
  await expectNoOverflow(page);
  // The payment page names it too.
  await page.goto("/app/abonnement/paiement?forfait=monthly");
  await expect(page.getByText(/Tu débloques les plans de repas et la liste d'épicerie/)).toBeVisible();
  // Back from a payment (answer simulated): one touch to the function that was wanted.
  await page.route("**/api/billing/status", (r) => r.fulfill({ json: { premium: true, status: "active", plan: "monthly", currentPeriodEnd: "2027-01-07T00:00:00Z", cancelAtPeriodEnd: false, testMode: false } }));
  await page.goto("/app/abonnement?succes=1");
  await expect(page.getByText("Merci! Ton abonnement Premium est actif.")).toBeVisible();
  const back = page.getByRole("link", { name: /Continuer : les plans de repas et la liste d'épicerie/ });
  await expect(back).toHaveAttribute("href", "/app/plans");
  await back.click();
  await expect(page).toHaveURL(/\/app\/plans$/);
});

test("compte : les rappels par courriel se coupent et se remettent", async ({ page }) => {
    await member(page.request, "rappels");
    await page.goto("/app/compte");
    const toggle = page.getByRole("switch", { name: "Rappels par courriel" });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    expect((await (await page.request.get("/api/account/email-reminders")).json()).reminders).toBe(false);
    await page.reload();
    await expect(page.getByRole("switch", { name: "Rappels par courriel" })).toHaveAttribute("aria-checked", "false");
    await page.getByRole("switch", { name: "Rappels par courriel" }).click();
    await expect.poll(async () => (await (await page.request.get("/api/account/email-reminders")).json()).reminders).toBe(true);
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
  const email = await member(page.request, "pfk");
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
  await expect(page.getByRole("heading", { name: "Indice glycémique" })).toBeVisible();
  // Vitamins and minerals are Premium at least: a free member sees the invitation, not the numbers.
  await expect(page.getByRole("heading", { name: "Vitamines et minéraux" })).toBeVisible();
  await expect(page.getByText(/Avec Premium, vois si tu manges assez de fer/)).toBeVisible();
  await expect(page.getByText("Potassium", { exact: true })).toHaveCount(0);
  await expectNoOverflow(page);
  makePremium(email);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Vitamines et minéraux" })).toBeVisible();
  await page.getByText("Potassium", { exact: true }).click();
  await expect(page.locator("details[open]").getByText(/Son rôle :/)).toBeVisible();
  await expectNoOverflow(page);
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
  const email = await member(page.request, "copy");
  // A member of more than a week: the recap covers the seven days (a first week has its own test).
  sql(`update "AspNetUsers" set "CreatedAt" = now() - interval '30 days' where "Email" = '${email}'`);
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

test("aujourd'hui : anneaux, journée en cartes et célébration à la cible de protéines", async ({ page }) => {
  await member(page.request, "celebre");
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/(Bon matin|Bon après-midi|Bonsoir), Julie\./);
  await expect(page.getByText(/(Commence par ton déjeuner|Note ton dîner|Note ton souper), on s'occupe du reste\./)).toBeVisible(); // follows the hour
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
  await expect(page.getByRole("region", { name: /Calories, macronutriments/ })).toBeVisible();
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
  await expect.poll(() => page.evaluate(async () => {
    const c = await caches.open("iam-static-v4");
    return !!(await c.match("/app")) && !!(await c.match("/app/journal"));
  }), { timeout: 20_000 }).toBe(true);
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

test("3 volets : barre du bas, nutrition en onglets, l'ancien lien du frigo mène à Aujourd'hui", async ({ page }) => {
  await member(page.request, "volets");
  await page.goto("/app");
  const bar = page.getByRole("navigation", { name: "Mon espace" });
  for (const name of ["Aujourd'hui", "Nutrition", "Entraînement", "Produits"]) await expect(bar.getByRole("link", { name })).toBeVisible();
  await bar.getByRole("link", { name: "Nutrition" }).click();
  await expect(page).toHaveURL(/\/app\/journal/);
  const tabs = page.getByRole("navigation", { name: "Volet nutrition" });
  await expect(tabs.getByRole("link", { name: "Journal" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Recettes" }).click();
  await expect(page).toHaveURL(/\/app\/recettes/);
  await expect(bar.getByRole("link", { name: "Nutrition" })).toHaveAttribute("aria-current", "page");
  await expectNoOverflow(page);
  await page.goto("/app/frigo");
  await expect(page).toHaveURL(/\/app$/);
});

test("entraînement : mon plan, séance cochée, activité libre et calories", async ({ page }) => {
  await member(page.request, "entrainement");
  await page.goto("/app/entrainement?vue=plans");
  await page.getByRole("button", { name: /Créer mon plan/ }).click();
  await expect(page).toHaveURL(/\/app\/entrainement\/plans\//);
  // Today's weekday is selected: add an exercise to it.
  await page.getByRole("button", { name: "Ajouter un exercice" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Chercher un exercice").fill("squat au poids");
  await picker.getByRole("button", { name: /Squat au poids du corps/ }).click();
  await expect(page.getByText(/3 × 10/).first()).toBeVisible();
  await expectNoOverflow(page);

  // The session shows in "Ma journée"; check it off.
  await page.goto("/app/entrainement");
  await expect(page.getByText(/Séance prévue/)).toBeVisible();
  await page.getByRole("button", { name: "Fait : Squat au poids du corps" }).click();
  await expect(page.getByRole("heading", { name: "Séance terminée. Bravo!" })).toBeVisible();

  // A free activity: 30 minutes of walking at 70 kg = 4.5 × 70 × 0.5 ≈ 158 kcal.
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Ajouter un exercice" });
  await add.getByLabel("Chercher un exercice").fill("marche");
  await add.getByRole("button", { name: /Marche \(5 km\/h\)/ }).click();
  await page.getByLabel("Durée (minutes)").fill("30");
  await page.getByRole("button", { name: "Ajouter à ma journée" }).click();
  await expect(page.getByText("158 kcal")).toBeVisible();
  const day = await (await page.request.get(`/api/training/day/${new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" })}`)).json();
  expect(day.entries.length).toBe(2);
  await expectNoOverflow(page);
});

/** A plan followed today: squats (2 sets, with a dumbbell or not) then a plank (1 × 5 s). */
async function planToday(req: import("@playwright/test").APIRequestContext) {
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const dayIndex = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
  const plan = await (await req.post("/api/training/plans", { data: { name: "Force maison" } })).json();
  const id = (name: string) => Number(sql(`select "Id" from "Exercises" where "Name"='${name}'`));
  const loaded = Number(sql(`select "Id" from "Exercises" where "Equipment"='Dumbbells' and "Measure"='Reps' and "IsActive" order by "Id" limit 1`));
  for (const [exerciseId, sets, amount] of [[loaded, 2, 10], [id("Planche"), 1, 5]] as const)
    expect((await req.post(`/api/training/plans/${plan.id}/items`, { data: { dayIndex, exerciseId, sets, amount, restSeconds: 60 } })).ok()).toBeTruthy();
  await req.post(`/api/training/plans/${plan.id}/follow`);
  return { today, loaded };
}

test("séance guidée : série par série, repos, record, reprise après un rechargement et bilan", async ({ page }) => {
  makePremium(await member(page.request, "guidee", { unitSystem: "Imperial" }));
  const { today, loaded } = await planToday(page.request);
  // Three days ago, by hand: 3 × 10 at 40 lb.
  const past = new Date(Date.parse(`${today}T12:00:00Z`) - 3 * 86_400_000).toISOString().slice(0, 10);
  expect((await page.request.post("/api/training/entries", { data: { date: past, exerciseId: loaded, sets: 3, amount: 10, weightKg: 18.14 } })).ok()).toBeTruthy();

  await page.goto("/app/entrainement");
  await page.getByRole("link", { name: "Démarrer la séance guidée" }).click();
  await expect(page).toHaveURL(/\/app\/entrainement\/seance/);
  await expect(page.getByRole("heading", { name: /2 exercices/ })).toBeVisible();
  await expect(page.getByText("La dernière fois : 3 × 10 à 40 lb")).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Commencer" }).click();

  // The fields start with last time's load. Five pounds more.
  await expect(page.getByText("Série 1 sur 2")).toBeVisible();
  await expect(page.getByLabel("Charge", { exact: true }).getByRole("textbox")).toHaveValue("40");
  await page.getByRole("button", { name: "Charge : plus" }).click();
  await page.getByRole("button", { name: "Série faite" }).click();
  // The rest starts by itself and survives a reload.
  await expect(page.getByRole("timer")).toHaveText(/0:5\d|1:00/);
  await expectNoOverflow(page);
  await page.reload();
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.getByText(/Série 2 sur 2/)).toBeVisible();
  await page.getByRole("button", { name: "Je suis prêt" }).click();
  await expect(page.getByLabel("Charge", { exact: true }).getByRole("textbox")).toHaveValue("45");
  await page.getByRole("button", { name: "Série faite" }).click();
  await expect(page.getByText("Nouveau record!")).toBeVisible();
  await page.getByRole("button", { name: "Je suis prêt" }).click();

  // A timed exercise runs on its own.
  await expect(page.getByRole("heading", { name: "Planche" })).toBeVisible();
  await page.getByRole("button", { name: "Démarrer" }).click();
  await expect(page.getByRole("heading", { name: "Bravo!" })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(/45\slb\. Avant : 40\./)).toBeVisible();
  await expect(page.getByText("2 × 10 à 45 lb")).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("link", { name: "Voir ma journée" }).click();
  await expect(page.getByRole("heading", { name: "Séance terminée. Bravo!" })).toBeVisible();
  const day = await (await page.request.get(`/api/training/day/${today}`)).json();
  expect(day.entries.map((e: { sets: number; amount: number }) => [e.sets, e.amount])).toEqual([[2, 10], [1, 5]]);
});

test("séance guidée : sans réseau, la séance reste sur le téléphone et part ensuite", async ({ page }) => {
  makePremium(await member(page.request, "horsligne"));
  const { today } = await planToday(page.request);
  await page.goto("/app/entrainement/seance");
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.route("**/api/training/session/entries", (r) => r.abort());
  await page.getByRole("button", { name: "Série faite" }).click();
  await page.getByRole("button", { name: "Je suis prêt" }).click();
  await page.getByRole("button", { name: "Série faite" }).click();
  await expect(page.getByText(/Pas de réseau/)).toBeVisible();
  await page.getByRole("button", { name: "Je suis prêt" }).click();
  await page.getByRole("button", { name: "Passer cet exercice" }).click();
  await expect(page.getByText(/1 exercice à enregistrer/)).toBeVisible();
  // Closed there, opened again with the network: the training page sends what was left.
  await page.unroute("**/api/training/session/entries");
  await page.goto("/app/entrainement");
  await expect(page.getByText("1 sur 2 fait")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("iam.off.seance"))).toBeNull();
  expect((await (await page.request.get(`/api/training/day/${today}`)).json()).entries).toHaveLength(1);
});

test("progression par exercice : record, gain et courbe pour Premium, une ligne pour un membre gratuit", async ({ page }) => {
  const email = await member(page.request, "progression", { unitSystem: "Imperial" });
  const { today, loaded } = await planToday(page.request);
  const name = sql(`select "Name" from "Exercises" where "Id"=${loaded}`);
  for (const [ago, amount, weightKg] of [[14, 10, 13.61], [7, 10, 15.88], [2, 8, 18.14]]) {
    const date = new Date(Date.parse(`${today}T12:00:00Z`) - ago * 86_400_000).toISOString().slice(0, 10);
    expect((await page.request.post("/api/training/entries", { data: { date, exerciseId: loaded, sets: 3, amount, weightKg } })).ok()).toBeTruthy();
  }
  const open = async () => {
    await page.goto("/app/entrainement?vue=exercices");
    await page.getByRole("button", { name: new RegExp(`^${name.replace(/[()]/g, "\\$&")}`) }).first().click();
  };
  await open();
  await expect(page.getByRole("link", { name: "Ta progression sur cet exercice, avec Premium" })).toHaveAttribute("href", /progression/);
  await expect(page.locator("[data-progress]")).toHaveCount(0);

  makePremium(email);
  await open();
  const card = page.getByRole("region", { name: "Ma progression" });
  await expect(card.getByText(/^8 répétitions/)).toContainText("+10 lb");
  await expect(card.getByRole("img", { name: /de 30 lb le .* à 40 lb le/ })).toBeVisible();
  await expect(card.getByText("3 × 10 à 35 lb")).toBeVisible();
  await expectNoOverflow(page);
});

test("séance guidée : cadenas pour un membre gratuit, qui note toujours sa séance à la main", async ({ page }) => {
  await member(page.request, "seancegratuite");
  await planToday(page.request);
  await page.goto("/app/entrainement");
  await page.getByRole("link", { name: "Démarrer la séance guidée" }).click();
  await expect(page.getByRole("heading", { name: "La séance guidée, avec Premium" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir Premium" })).toHaveAttribute("href", /seance/);
  await expectNoOverflow(page);
  await page.getByRole("link", { name: /Noter ma séance à la main/ }).click();
  await page.getByRole("button", { name: "Tout est fait" }).click();
  await expect(page.getByRole("heading", { name: "Séance terminée. Bravo!" })).toBeVisible();
});

test("produits : la boutique dans l'app ouvre le panier", async ({ page }) => {
  await member(page.request, "produits");
  await page.goto("/app/produits");
  await expect(page.getByRole("heading", { name: "Produits", exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Ajouter .+ au panier$/ }).first().click();
  await expect(page.getByRole("dialog").first()).toBeVisible();
  await expectNoOverflow(page);
});

test("bilan de santé : rempli après coup, la mise en garde suit dans Entraînement", async ({ page }) => {
  await member(page.request, "bilan");
  await page.goto("/app/entrainement");
  await page.getByRole("link", { name: /Remplis ton bilan de santé/ }).click();
  await expect(page).toHaveURL(/\/app\/sante/);
  const groups = page.getByRole("group");
  await expect(groups).toHaveCount(11);
  const n = await groups.count();
  for (let i = 0; i < n; i++) await groups.nth(i).getByRole("button", { name: i === 5 ? "Oui" : "Non" }).click();
  await page.getByRole("checkbox", { name: /J'accepte que ces réponses soient conservées/ }).check();
  await page.getByRole("button", { name: "Enregistrer mon bilan" }).click();
  await expect(page.getByText("Bilan enregistré")).toBeVisible();
  await page.getByRole("button", { name: /J'ai lu et j'accepte l'avis légal/ }).click();
  await expect(page.getByText(/Accepté le/)).toBeVisible();
  await page.goto("/app/entrainement");
  await expect(page.getByText(/Selon ton bilan de santé, parle à ton médecin/)).toBeVisible();
});

test("aujourd'hui : nutrition et entraînement ensemble, la série compte une journée où on a bougé", async ({ page }) => {
  await member(page.request, "mixte");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  await page.goto("/app");
  const hero = page.getByRole("region", { name: /Calories, macronutriments et activité/ });
  await expect(hero.getByText("Bouger")).toBeVisible();
  // No plan, nothing done: the card invites to move.
  const session = page.getByRole("region", { name: "Entraînement du jour" });
  await expect(session.getByRole("heading", { name: "Bouge un peu aujourd'hui" })).toBeVisible();
  await expect(session.getByRole("link", { name: "Programmes" })).toBeVisible();
  await expectNoOverflow(page);

  // No program: 30 minutes of walking, noted in one touch. No meal logged: the day is done on the training side and the streak starts.
  await expect(session.getByText("Sans programme, vise 30 minutes de marche par jour.")).toBeVisible();
  await session.getByRole("button", { name: "J'ai marché 30 min" }).click();
  await expect(session.getByRole("heading", { name: "Tu as bougé aujourd'hui" })).toBeVisible();
  const walked = (await (await page.request.get(`/api/training/day/${today}`)).json()).entries;
  expect(walked).toHaveLength(1);
  expect(walked[0].exercise.name).toBe("Marche (5 km/h)");
  expect(walked[0].minutes).toBe(30);
  await expect(hero.getByText("30 min")).toBeVisible();
  await expect(page.getByText(/1 jour/).first()).toBeVisible();

  // A plan with a session today: the card shows it and leads to the training page.
  await page.request.delete(`/api/training/entries/${(await (await page.request.get(`/api/training/day/${today}`)).json()).entries[0].id}`);
  const squat = Number(sql(`select "Id" from "Exercises" where "Name"='Squat au poids du corps'`));
  const plan = await (await page.request.post("/api/training/plans", { data: { name: "Mon plan e2e" } })).json();
  const dayIndex = (new Date(`${today}T12:00:00`).getDay() + 6) % 7;
  expect((await page.request.post(`/api/training/plans/${plan.id}/items`, { data: { dayIndex, exerciseId: squat, sets: 3, amount: 10 } })).ok()).toBeTruthy();
  await page.request.post(`/api/training/plans/${plan.id}/follow`);
  await page.reload();
  await expect(session.getByRole("heading", { name: "Ta séance du jour" })).toBeVisible();
  await expect(session.getByText("Squat au poids du corps")).toBeVisible();
  await expect(hero.getByText("0 / 1 exercice")).toBeVisible();
  await expect(page.getByText(/Ta séance t'attend/)).toBeVisible();
  await expectNoOverflow(page);
  await session.getByRole("link", { name: "Commencer ma séance" }).click();
  await expect(page).toHaveURL(/\/app\/entrainement/);
});

test("bibliothèque d'exercices : une image par mouvement, et une image de secours si celle de l'admin est brisée", async ({ page }) => {
  await member(page.request, "images");
  await page.route("**/images-brisees/**", (r) => r.fulfill({ status: 404 }));
  await page.route("**/api/training/exercises*", async (r) => {
    const rows = await (await r.fetch()).json();
    await r.fulfill({ json: rows.map((e: { name: string }) => (e.name === "Planche" ? { ...e, imageUrl: "/images-brisees/planche.webp" } : e)) });
  });
  await page.goto("/app/entrainement?vue=exercices");
  const picture = (name: string) => page.getByRole("button", { name: new RegExp(`^${name}`) }).first().locator("img");
  const drawn = (name: string) => picture(name).evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0);
  for (const name of ["Squat gobelet", "Planche", "Vélo intense"]) {
    await picture(name).scrollIntoViewIfNeeded();
    await expect.poll(() => drawn(name)).toBe(true);
  }
  await expect(picture("Planche")).toHaveAttribute("src", /\/training\/move-25\.webp/);
  await expectNoOverflow(page);
  await page.getByRole("button", { name: /^Squat gobelet/ }).click();
  await expect(page.getByRole("dialog").locator("img")).toBeVisible();
});

test("progrès : 7 derniers jours, mois, courbe à explorer et records, lisibles aussi en sombre", async ({ page }) => {
  const email = await member(page.request, "rythme", { unitSystem: "Imperial" });
  const day = (n: number) => new Date(Date.now() - n * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const [egg] = await (await page.request.get("/api/foods?q=oeuf&take=1")).json();
  const [squat] = await (await page.request.get("/api/training/exercises?q=squat%20gobelet")).json();
  for (const n of [0, 1]) await page.request.post("/api/journal", { data: { date: day(n), meal: "Breakfast", foodId: egg.id, quantity: 2 } });
  await page.request.post("/api/training/entries", { data: { date: day(0), exerciseId: squat.id, sets: 3, amount: 10, weightKg: 20 } });
  await page.request.put(`/api/weight/${day(20)}`, { data: { weightKg: 72 } });
  await page.emulateMedia({ colorScheme: "dark" });

  await page.goto("/app/progres");
  const week = page.getByRole("region", { name: "Tes 7 derniers jours" });
  await week.getByRole("button", { name: /nutrition avec saisie, exercice avec saisie/ }).click();
  await expect(week.getByText(/1 repas · /)).toBeVisible();
  await expect(week.getByText(/1 exercice · /)).toBeVisible();
  await expect(week.getByRole("button", { name: /nutrition avec saisie, exercice sans saisie/ })).toHaveCount(1);
  await expectNoOverflow(page);

  await page.getByRole("tab", { name: "Mon mois" }).click();
  const month = page.getByRole("region", { name: "Bilan mensuel" });
  await expect(month.getByRole("button", { name: "Mois suivant" })).toBeDisabled();
  await month.getByRole("button", { name: "Mois précédent" }).click();
  await expect(month.getByRole("button", { name: "Mois suivant" })).toBeEnabled();
  await expectNoOverflow(page);

  await page.getByRole("tab", { name: "Mon poids" }).click();
  const slider = page.getByRole("slider", { name: "Explorer les pesées" });
  await slider.focus();
  await slider.press("Home");
  await expect(slider).toHaveAttribute("aria-valuetext", /158,7 lb/);

  // Free: an invitation. Premium: an exercise to choose, with a button that can be read on lime in the dark theme.
  await page.getByRole("tab", { name: "Mes records" }).click();
  await expect(page.getByRole("link", { name: "Voir Premium" })).toBeVisible();
  makePremium(email);
  await page.reload();
  await page.getByRole("tab", { name: "Mes records" }).click();
  const choose = page.getByRole("button", { name: "Choisir un exercice" });
  await expect(choose).toHaveCSS("color", "rgb(9, 47, 39)");
  await choose.click();
  await page.getByRole("dialog").getByRole("button", { name: /^Squat gobelet/ }).first().click();
  await expect(page.getByRole("region", { name: "Ma progression" })).toBeVisible();
  await expectNoOverflow(page);
});
