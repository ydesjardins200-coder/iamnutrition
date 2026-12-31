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
  await expect(page.getByText("1 journée dès aujourd'hui")).toBeVisible();
  await page.getByRole("link", { name: "Voir les repas" }).click();
  await expect(page.locator("#detail-plan")).toBeInViewport();
  await page.getByRole("button", { name: /Commencer ce plan/ }).click();
  await expect(page).toHaveURL(/\/app\/plans$/);
  const summaries = await (await page.request.get("/api/meal-plans")).json();
  expect(summaries).toEqual(expect.arrayContaining([
    expect.objectContaining({ followed: true, programEnd: expect.any(String), stopped: false }),
  ]));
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
  await expect(page.getByText("efface de ses systèmes dans les 30 jours")).toBeVisible();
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

test("en une phrase : texte, révision, ajout (fournisseur Fake)", async ({ page }) => {
  const email = await member(page.request, "phrase");
  makePremium(email);
  const cfg = await (await page.request.get("/api/journal/text/status")).json();
  test.skip(!cfg.enabled, "MealPhoto__Provider n'est pas Fake sur cette API");
  await page.goto("/app/journal?repas=Lunch&ajouter=1&mode=phrase");
  await expect(page.getByText(/Ta phrase est envoyée à notre fournisseur d'analyse \(Anthropic/)).toBeVisible();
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

test("photo de l'étiquette : lecture du tableau, vérification, aliment enregistré (fournisseur Fake)", async ({ page }) => {
  const email = await member(page.request, "etiquette");
  makePremium(email);
  const cfg = await (await page.request.get("/api/journal/photo/status")).json();
  test.skip(!cfg.enabled, "MealPhoto__Provider n'est pas Fake sur cette API");
  await page.goto("/app/journal?repas=Snack&ajouter=1");
  await page.getByRole("button", { name: /Photo de l'étiquette/ }).click();
  await page.getByRole("checkbox", { name: "J'accepte" }).check();
  await page.getByRole("button", { name: "Continuer" }).click();
  await page.locator("input[type=file]:not([capture])").setInputFiles({
    name: "etiquette.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
  });
  await expect(page.getByRole("heading", { name: "Vérifie les valeurs" })).toBeVisible();
  await expect(page.getByLabel("Calories")).toHaveValue("150");
  await expect(page.getByLabel("Sodium (mg)")).toHaveValue("95");
  await page.getByLabel("Nom").fill("Barre e2e");
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Enregistrer dans Mes aliments" }).click();
  // Straight to the quantity step, then in the journal.
  await page.getByRole("button", { name: "Ajouter aux collations" }).click();
  await expect(page.getByText("Barre e2e").first()).toBeVisible();
  await expect.poll(async () => JSON.stringify(await (await page.request.get("/api/my-foods")).json())).toContain("Barre e2e");
});

test("entraînement : programme publié par l'admin, gratuit pour tous, Premium sinon", async ({ page, baseURL }) => {
  const admin = await pwRequest.newContext({ baseURL });
  await loginAdmin(admin);
  const squat = Number(sql(`select "Id" from "Exercises" where "Name"='Squat au poids du corps'`));
  const mk = async (name: string, free: boolean) => {
    const p = await (await admin.post("/api/admin/training/programs", { data: { name, goal: "Start", level: "Beginner", place: "Home" } })).json();
    for (const dayIndex of [0, 1, 2, 3, 4, 5, 6])
      expect((await admin.post(`/api/admin/training/programs/${p.id}/items`, { data: { dayIndex, exerciseId: squat, sets: 3, amount: 12 } })).ok()).toBeTruthy();
    expect((await admin.put(`/api/admin/training/programs/${p.id}`, { data: { summary: "Tous les jours", authorName: "Coach e2e", isFree: free, isPublished: true } })).ok()).toBeTruthy();
    return p.id as string;
  };
  const stamp = Date.now();
  await mk(`Départ e2e ${stamp}`, true);
  await mk(`Force e2e ${stamp}`, false);

  await member(page.request, "programme");
  await page.goto("/app/entrainement?vue=programmes");
  // The Premium program is locked for a free member.
  await page.getByRole("link", { name: new RegExp(`Force e2e ${stamp}`) }).click();
  await expect(page.getByRole("link", { name: /Commencer avec Premium/ })).toBeVisible();
  await page.goto("/app/entrainement?vue=programmes");
  await page.getByRole("link", { name: new RegExp(`Départ e2e ${stamp}`) }).click();
  await expect(page).toHaveURL(/\/app\/entrainement\/programmes\//);
  await expect(page.getByText("Coach e2e", { exact: true })).toBeVisible();
  await expect(page.locator("aside dt").filter({ hasText: /^semaines?$/ })).toBeVisible();
  await expect(page.getByText("Première séance", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Voir les séances" }).click();
  await expect(page.locator("#detail-plan")).toBeInViewport();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: /Commencer ce programme/ }).click();
  await expect(page).toHaveURL(/\/app\/entrainement\/plans\//);
  await expect(page.getByRole("button", { name: "Suivi dans ma journée" })).toBeVisible();
  // Today's session comes from the program: "Tout est fait" logs it.
  await page.goto("/app/entrainement");
  await page.getByRole("button", { name: "Tout est fait" }).click();
  await expect(page.getByRole("heading", { name: "Séance terminée. Bravo!" })).toBeVisible();
  await expectNoOverflow(page);
});

test("publicités : rien avant l'approbation, puis le conseil s'affiche et compte ses affichages", async ({ page, baseURL }) => {
  const admin = await pwRequest.newContext({ baseURL });
  await loginAdmin(admin);
  const title = `Conseil e2e ${Date.now()}`;
  // Other tests' ads off, so this one is the only candidate for the space.
  sql(`update "Ads" set "Status"='Paused' where "Status"='Approved'`);
  const ad = await (await admin.post("/api/admin/ads", { data: { kind: "Internal", advertiserName: null, title, body: "Un texte.", ctaLabel: "Voir", url: "/app/produits", imageUrl: null, slot: "Today", audience: "All", startsOn: null, endsOn: null, priority: 5 } })).json();
  await member(page.request, "pub");
  await page.goto("/app");
  await expect(page.getByText(/kcal/).first()).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
  expect((await admin.post(`/api/admin/ads/${ad.id}/submit`)).ok()).toBeTruthy();
  expect((await admin.post(`/api/admin/ads/${ad.id}/review`, { data: { approve: true } })).ok()).toBeTruthy();
  await page.reload();
  const card = page.getByRole("complementary", { name: "Conseil" });
  await expect(card.getByText(title)).toBeVisible();
  await card.scrollIntoViewIfNeeded();
  await expect.poll(async () => Number(sql(`select "Impressions" from "Ads" where "Id"='${ad.id}'`))).toBeGreaterThanOrEqual(1);
  await card.getByRole("link").click();
  await expect(page).toHaveURL(/\/app\/produits/);
  await expect.poll(async () => Number(sql(`select "Clicks" from "Ads" where "Id"='${ad.id}'`))).toBe(1);
});

test("produits : achat en 1 clic, confirmation avec l'adresse et la carte gardées (passerelle Fake)", async ({ page, browser, baseURL }) => {
  const admin = await pwRequest.newContext({ baseURL });
  await loginAdmin(admin);
  const shop = await (await admin.get("/api/admin/shop")).json();
  const p = shop.products.find((x: { id: string }) => x.id === "proteine");
  expect((await admin.put("/api/admin/shop/products/proteine", { data: { name: p.name, brand: p.brand, format: p.format, imageUrl: p.imageUrl, isActive: true, priceCents: 5999 } })).ok()).toBeTruthy();
  expect((await admin.put("/api/admin/shop/settings", { data: { shippingCents: 1200, freeShippingFromCents: 20000 } })).ok()).toBeTruthy();

  // First order: nothing saved yet, the popup sends to the checkout.
  const email = await member(page.request, "achat");
  await page.goto("/app/produits");
  await page.getByRole("button", { name: `Acheter ${p.name}` }).click();
  await expect(page.getByText(/Première commande\?/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Passer à la caisse" })).toBeVisible();
  await expectNoOverflow(page);

  // With a Stripe customer (card and address kept from a previous order): one confirmation.
  const quick = await (await page.request.get("/api/shop/quick")).json();
  makePremium(email);
  const ready = (await (await page.request.get("/api/shop/quick")).json()).ready;
  test.skip(quick.ready || !ready, "Shop__Gateway n'est pas Fake sur cette API");
  await page.reload();
  await page.getByRole("button", { name: `Acheter ${p.name}` }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Livré à")).toBeVisible();
  await expect(dialog.getByText(/se terminant par 4242/)).toBeVisible();
  // 59,99 $ + 12 $ de livraison + taxes = 82,77 $; deux pots = 151,74 $.
  await expect(dialog.getByRole("button", { name: /Confirmer et payer 82,77/ })).toBeVisible();
  await dialog.getByRole("button", { name: `Augmenter ${p.name}` }).click();
  await expect(dialog.getByRole("button", { name: /Confirmer et payer 151,74/ })).toBeVisible();
  await expectNoOverflow(page);
  await dialog.getByRole("button", { name: /Confirmer et payer/ }).click();
  await expect(page.getByText("Merci pour ta commande!")).toBeVisible();
  await expect(page.getByText(/151,74/)).toBeVisible();
  // The order shows up in "Mes commandes".
  await page.getByRole("dialog").getByRole("button", { name: "Fermer" }).last().click();
  await page.getByRole("link", { name: "Mes commandes" }).click();
  await expect(page.getByRole("heading", { name: "Mes commandes" })).toBeVisible();
  await expect(page.getByText(`${p.name} × 2`)).toBeVisible();
  await expect(page.getByText(/151,74/)).toBeVisible();
  await expect(page.getByText("En préparation")).toBeVisible();
  await expectNoOverflow(page);

  // The team sees it in Admin › Commandes with the delivery address, and marks it shipped once the parcel has left.
  const office = await browser.newContext({ baseURL });
  await loginAdmin(office.request);
  const desk = await office.newPage();
  await desk.goto("/admin/commandes");
  await expect(desk.getByRole("heading", { name: "Commandes", level: 1 })).toBeVisible();
  await expect(desk.getByRole("status")).toContainText(/à expédier/);
  const order = desk.getByRole("region", { name: "À expédier" }).getByRole("listitem").filter({ hasText: /151,74/ }).first();
  await expect(order).toContainText(`${p.name} × 2`);
  await expect(order).toContainText("123, rue Principale");
  await expectNoOverflow(desk);
  await order.getByRole("button", { name: "Marquer expédiée" }).click();
  await expect(desk.getByRole("region", { name: "Expédiées" }).getByText(/Expédiée le/).first()).toBeVisible();
  await office.close();
  // The member sees it too.
  await page.reload();
  await expect(page.getByText(/Expédiée le/)).toBeVisible();
});

// The API of the end-to-end tests has no Stripe key, so its test mode is off: the answers that turn it on are
// simulated here (the routes themselves, and the live-key refusal, are covered by the API tests).
test("mode test Stripe : s'abonner et remplir la caisse avec la carte de test (réponses simulées)", async ({ page, baseURL }) => {
  const admin = await pwRequest.newContext({ baseURL });
  await loginAdmin(admin);
  const shop = await (await admin.get("/api/admin/shop")).json();
  const p = shop.products.find((x: { id: string }) => x.id === "proteine");
  expect((await admin.put("/api/admin/shop/products/proteine", { data: { name: p.name, brand: p.brand, format: p.format, imageUrl: p.imageUrl, isActive: true, priceCents: 5999 } })).ok()).toBeTruthy();
  expect((await admin.put("/api/admin/shop/settings", { data: { shippingCents: 1200, freeShippingFromCents: 20000 } })).ok()).toBeTruthy();
  await member(page.request, "modetest");

  // Without a test key: nothing about test mode.
  await page.goto("/app/abonnement");
  await expect(page.getByRole("heading", { name: "Passe à Premium" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Mode test" })).toHaveCount(0);

  // Subscription: one touch on the test card.
  let premium = false;
  const status = () => ({ premium, status: premium ? "active" : "none", plan: premium ? "monthly" : null, currentPeriodEnd: premium ? "2027-01-07T00:00:00Z" : null, cancelAtPeriodEnd: false, testMode: true });
  await page.route("**/api/billing/status", (r) => r.fulfill({ json: status() }));
  let asked: string | null = null;
  await page.route("**/api/billing/test/subscribe", (r) => { asked = r.request().postDataJSON().plan; premium = true; return r.fulfill({ json: status() }); });
  await page.reload();
  const box = page.getByRole("region", { name: "Mode test" });
  await expect(box.getByText(/aucun vrai paiement/i)).toBeVisible();
  await expect(box.getByText("4242 4242 4242 4242")).toBeVisible();
  await expectNoOverflow(page);
  await box.getByRole("button", { name: "1 mois · carte de test" }).click();
  await expect(page.getByText("Merci! Ton abonnement Premium est actif.")).toBeVisible();
  expect(asked).toBe("monthly");
  await expect(page.getByRole("region", { name: "Mode test" })).toHaveCount(0); // Premium now: nothing left to pay

  // Shop: the test card and address, then the usual one-click confirmation.
  let ready = false;
  const address = { name: "Testeur I AM", line1: "123, rue du Test", line2: null, city: "Montréal", state: "QC", postalCode: "H2X 1Y4", country: "CA" };
  await page.route("**/api/shop/quick", (r) => r.fulfill({ json: ready ? { ready, card: { brand: "visa", last4: "4242" }, shipping: address, testMode: true } : { ready, card: null, shipping: null, testMode: true } }));
  await page.route("**/api/billing/test/card", (r) => { ready = true; return r.fulfill({ status: 204 }); });
  await page.route("**/api/shop/quick/preview", (r) => r.fulfill({ json: { subtotalCents: 5999, shippingCents: 1200, taxCents: 1078, totalCents: 8277 } }));
  await page.goto("/app/produits");
  await page.getByRole("button", { name: `Acheter ${p.name}` }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/Première commande\?/)).toBeVisible();
  await expectNoOverflow(page);
  await dialog.getByRole("button", { name: "Remplir avec la carte et l'adresse de test" }).click();
  await expect(dialog.getByText("123, rue du Test")).toBeVisible();
  await expect(dialog.getByText(/se terminant par 4242/)).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Confirmer et payer 82,77/ })).toBeVisible();
});

// Stripe.js comes from js.stripe.com and needs a real key: here it is replaced by a stand-in that draws a placeholder
// where each of Stripe's fields goes, answers with a session (amounts, taxes, email) and accepts or declines the
// payment. What is checked is our side: the pages, the routing, the request for an "elements" session, the amounts
// read from Stripe's session, the errors, and that the security policy lets Stripe in.
const FAKE_STRIPE = `window.Stripe = function (key) {
  const amount = (n) => ({ minorUnitsAmount: n, amount: String(n) });
  const field = (label, secret) => { let node = null; const on = {}; return {
    mount(el) { node = typeof el === "string" ? document.querySelector(el) : el; node.innerHTML = "<p>" + label + " · " + key + " · " + secret + "</p>";
      (on.ready || []).forEach((f) => f({ availablePaymentMethods: { applePay: false, googlePay: true, link: false, amazonPay: false, paypal: false, klarna: false } })); },
    unmount() { if (node) node.innerHTML = ""; }, destroy() {}, on(n, f) { (on[n] = on[n] || []).push(f); return this; }, off() { return this; } }; };
  return { _registerWrapper() {}, registerAppInfo() {},
    initCheckoutElementsSdk(o) {
      const secret = String(o.clientSecret);
      const shop = secret.includes("boutique");
      const sub = shop ? 5999 : secret.includes("yearly") ? 7999 : 999;
      const ship = shop ? 1200 : 0;
      const tps = Math.round((sub + ship) * 0.05), tvq = Math.round((sub + ship) * 0.09975);
      const session = { id: secret, email: secret.includes("invite") ? null : "membre@e2e.test", currency: "cad", canConfirm: true,
        total: { subtotal: amount(sub), shippingRate: amount(ship), taxExclusive: amount(tps + tvq), total: amount(sub + ship + tps + tvq) },
        taxAmounts: [{ ...amount(tps), inclusive: false, displayName: "TPS" }, { ...amount(tvq), inclusive: false, displayName: "TVQ" }],
        recurring: shop ? null : { dueNext: { billingCycleAnchor: 1828872000 } } };
      const made = {};
      const get = (n, label) => () => (made[n] = made[n] || field(label, secret));
      return { on() {},
        loadActions: async () => ({ type: "success", actions: {
          getSession: () => session,
          updateEmail: async (e) => /^[^@ ]+@[^@ ]+\\.[^@ ]+$/.test(e) ? (session.email = e, { type: "success", session }) : { type: "error", error: { code: "invalidEmail", message: "Cette adresse courriel n'est pas valide." } },
          confirm: async () => { window.__paid = (window.__paid || 0) + 1; return window.__decline ? { type: "error", error: { code: "paymentFailed", message: "Ta carte a été refusée." } } : { type: "success", session }; } } }),
        getPaymentElement: () => made.card || null, createPaymentElement: get("card", "Champs de carte Stripe (simulés)"),
        getShippingAddressElement: () => made.address || null, createShippingAddressElement: get("address", "Adresse de livraison Stripe (simulée)"),
        getExpressCheckoutElement: () => made.express || null, createExpressCheckoutElement: get("express", "Portefeuilles Stripe (simulés)") };
    } }; };
  window.Stripe.version = 3;`;

test("caisse maison : l'abonnement et la boutique se paient sur nos pages, avec les champs de Stripe (Stripe.js simulé)", async ({ page, baseURL }) => {
  const admin = await pwRequest.newContext({ baseURL });
  await loginAdmin(admin);
  const shop = await (await admin.get("/api/admin/shop")).json();
  const p = shop.products.find((x: { id: string }) => x.id === "proteine");
  expect((await admin.put("/api/admin/shop/products/proteine", { data: { name: p.name, brand: p.brand, format: p.format, imageUrl: p.imageUrl, isActive: true, priceCents: 5999 } })).ok()).toBeTruthy();
  expect((await admin.put("/api/admin/shop/settings", { data: { shippingCents: 1200, freeShippingFromCents: 20000 } })).ok()).toBeTruthy();
  await member(page.request, "caisse");

  const csp = (await page.request.get("/")).headers()["content-security-policy"] ?? "";
  for (const part of ["script-src 'self' 'unsafe-inline' https://js.stripe.com", "frame-src https://js.stripe.com", "https://api.stripe.com", "https://maps.googleapis.com", "frame-ancestors 'none'"]) expect(csp).toContain(part);

  await page.route("**/api/billing/config", (r) => r.fulfill({ json: { publishableKey: "pk_test_e2e", testMode: true } }));
  await page.route("https://js.stripe.com/**", (r) => r.fulfill({ contentType: "application/javascript", body: FAKE_STRIPE }));
  const asked: Record<string, unknown>[] = [];
  await page.route("**/api/billing/checkout", (r) => { const q = r.request().postDataJSON(); asked.push(q); return r.fulfill({ json: { url: null, clientSecret: `cs_test_abonnement_${q.plan}` } }); });
  await page.route("**/api/shop/checkout", (r) => { const q = r.request().postDataJSON(); asked.push(q); return r.fulfill({ json: { url: null, clientSecret: q.from === "app" ? "cs_test_boutique" : "cs_test_boutique_invite" } }); });

  // Subscription: the plan chosen on the plans page comes selected; nothing of the app's menu around the payment.
  await page.goto("/app/abonnement");
  await page.getByRole("button", { name: /Choisir 1 mois/ }).click();
  await expect(page).toHaveURL(/\/app\/abonnement\/paiement\?forfait=monthly/);
  await expect(page.getByRole("heading", { name: "Passe à Premium" })).toBeVisible();
  await expect(page.getByText("Paiement sécurisé", { exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Mon espace" })).toHaveCount(0);
  const durations = page.getByRole("group", { name: "Durée de l'abonnement" });
  await expect(durations.getByRole("button", { name: /1 mois/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("paiement-stripe")).toContainText("Champs de carte Stripe (simulés) · pk_test_e2e · cs_test_abonnement_monthly");
  expect(asked.at(-1)).toMatchObject({ plan: "monthly", elements: true });
  // The amounts are the session's: 9,99 $ + TPS 0,50 $ + TVQ 1,00 $.
  await expect(page.getByRole("button", { name: /Payer 11,49/ })).toBeVisible();
  await expect(page.getByTestId("paiement-express")).toContainText("Portefeuilles Stripe (simulés)");
  await expect(page.getByText("ou par carte")).toBeVisible();
  await expect(page.getByRole("region", { name: "Mode test" })).toContainText("4242 4242 4242 4242");
  await expectNoOverflow(page);

  // Another duration: a new session, the total, the saving and the renewal date follow.
  await durations.getByRole("button", { name: /12 mois/ }).click();
  await expect(page.getByTestId("paiement-stripe")).toContainText("cs_test_abonnement_yearly");
  expect(asked.at(-1)).toMatchObject({ plan: "yearly", elements: true });
  await expect(page).toHaveURL(/forfait=yearly/);
  await expect(page.getByRole("button", { name: /Payer 91,97/ })).toBeVisible();
  await expect(page.getByText(/Tu économises 39,89/).first()).toBeAttached();
  await expect(page.getByText(/Renouvellement automatique le 15 décembre 2027/)).toBeVisible();

  // A declined card: Stripe's reason next to the button, the page stays. Then accepted: back to Abonnement.
  await page.evaluate(() => { (window as unknown as { __decline: boolean }).__decline = true; });
  await page.getByRole("button", { name: /Payer 91,97/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Ta carte a été refusée." })).toBeVisible();
  await page.evaluate(() => { (window as unknown as { __decline: boolean }).__decline = false; });
  await page.getByRole("button", { name: /Payer 91,97/ }).click();
  await expect(page).toHaveURL(/\/app\/abonnement\?succes=1/);

  // An unknown plan in the address: the best plan comes selected.
  await page.goto("/app/abonnement/paiement?forfait=hebdo");
  await expect(page.getByRole("group", { name: "Durée de l'abonnement" }).getByRole("button", { name: /12 mois/ })).toHaveAttribute("aria-pressed", "true");

  // Shop, in the app: the member's email is known, the address and the card are Stripe's fields.
  await page.goto("/app/produits");
  await page.getByRole("button", { name: `Acheter ${p.name}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Passer à la caisse" }).click();
  await expect(page).toHaveURL(/\/app\/produits\/caisse$/);
  await expect(page.getByRole("heading", { name: "Caisse" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Mon espace" })).toHaveCount(0);
  await expect(page.getByTestId("paiement-stripe")).toContainText("cs_test_boutique");
  await expect(page.getByText(/Ta carte sera gardée chez Stripe/)).toBeVisible();
  await expect(page.getByTestId("adresse-stripe")).toContainText("Adresse de livraison Stripe (simulée)");
  await expect(page.getByRole("heading", { name: "Paiement express" })).toBeVisible();
  await expect(page.getByText(/Ta confirmation de commande ira à/)).toContainText("membre@e2e.test");
  // 59,99 $ + 12,00 $ de livraison + TPS 3,60 $ + TVQ 7,18 $.
  await expect(page.getByRole("button", { name: /Payer 82,77/ })).toBeVisible();
  await expectNoOverflow(page);
  expect(asked.at(-1)).toMatchObject({ from: "app", elements: true, items: [{ id: "proteine", qty: 1, unitPriceCents: 5999 }] });

  // Shop, on the public site: no menu around the payment; a visitor types an email, checked before paying.
  await page.goto("/boutique");
  await page.evaluate(() => localStorage.removeItem("iam_cart_v1"));
  await page.reload();
  await page.getByRole("button", { name: `Ajouter ${p.name} au panier` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Passer à la caisse" }).click();
  await expect(page).toHaveURL(/\/boutique\/caisse$/);
  await expect(page.getByRole("heading", { name: "Caisse" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ouvrir le menu" })).toHaveCount(0);
  await expect(page.getByTestId("paiement-stripe")).toContainText("cs_test_boutique_invite");
  await expect(page.getByText(/Ta carte sera gardée chez Stripe/)).toHaveCount(0);
  // On a phone the order folds under the top bar, its total still showing.
  const summary = page.locator("details").filter({ has: page.locator("summary", { hasText: "Voir le résumé" }) });
  await expect(summary.locator("summary")).toContainText("82,77");
  await summary.locator("summary").click();
  await expect(summary.getByText(p.name)).toBeVisible();
  await expect(summary.getByText(/Plus que 140,01/)).toBeVisible();
  await expect(summary.getByTestId("total-a-payer")).toContainText("82,77");
  await expectNoOverflow(page);
  await summary.locator("summary").click();
  const review = page.locator("details").filter({ hasText: "Vérifier les articles" });
  await review.locator("summary").click();
  await expect(review.getByRole("listitem")).toContainText(p.name);
  await expect(review.getByRole("listitem")).toContainText("1 × 59,99");
  await review.locator("summary").click();
  // Already a member: logging in leads to the app's checkout, the order still there.
  await expect(page.getByRole("link", { name: "Déjà membre? Connecte-toi" })).toHaveAttribute("href", "/connexion?suivant=%2Fapp%2Fproduits%2Fcaisse");
  await page.getByLabel("Courriel").fill("pas-un-courriel");
  await page.getByRole("button", { name: /Payer 82,77/ }).click();
  await expect(page.getByText("Cette adresse courriel n'est pas valide.")).toBeVisible();
  await expect(page).toHaveURL(/\/boutique\/caisse$/);
  await page.getByLabel("Courriel").fill("visiteur@exemple.com");
  await page.getByRole("button", { name: /Payer 82,77/ }).click();
  await expect(page).toHaveURL(/\/boutique\/merci/);
});

test("paiement refusé au renouvellement : on demande la carte, sans revendre l'abonnement", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const email = await member(page.request, "retard");
  makePremium(email);
  sql(`update "Subscriptions" set "Status" = 'past_due' where "UserId" = (select "Id" from "AspNetUsers" where "Email" = '${email}')`);
  let portal = 0;
  await page.route("**/api/billing/portal", (r) => { portal++; return r.fulfill({ status: 503, json: { detail: "essai" } }); });
  await page.goto("/app/abonnement");
  await expect(page.getByText("Paiement en retard")).toBeVisible();
  await expect(page.getByText("Ton dernier paiement n'a pas fonctionné.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Choisir/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Passe à Premium" })).toHaveCount(0);
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Mettre ma carte à jour" }).click();
  await expect.poll(() => portal).toBe(1);
  await expect(page.getByText("Le portail de gestion n'est pas disponible pour le moment.")).toBeVisible();
});

test("photo d'un exercice : remplacée par l'équipe, gardée quand on le renomme, puis remise", async ({ page, browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginAdmin(ctx.request);
  const admin = await ctx.newPage();
  const name = `Pont fessier ${Date.now()}`;
  const { exercise } = await (await ctx.request.post("/api/admin/training/exercises", { data: { name, kind: "Strength", muscle: "Glutes", equipment: "None", level: "Beginner", measure: "Reps", met: 3.5, instructions: "", imageUrl: "/training/move-9.webp", isActive: true } })).json();
  try {
    await admin.goto("/admin/entrainement");
    await admin.getByRole("tab", { name: "Exercices" }).click();
    await admin.getByRole("searchbox", { name: "Chercher un exercice" }).fill(name);
    await admin.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name: "Modifier" }).click();
    const sheet = admin.getByRole("dialog");
    await expect(sheet.locator("img")).toHaveAttribute("src", /\/training\/move-9\.webp$/);
    // A real picture, drawn in the page: the browser compresses it before sending.
    const png = await admin.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 60; c.getContext("2d")!.fillRect(0, 0, 60, 60); return c.toDataURL("image/png").split(",")[1]; });
    await sheet.locator("input[type=file]").setInputFiles({ name: "mouvement.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await expect(sheet.locator("img")).toHaveAttribute("src", /\/api\/images\//);
    await sheet.getByRole("button", { name: "Enregistrer" }).click();
    await expect(sheet).toHaveCount(0);

    await member(page.request, "photo-ex");
    const seen = async () => (await (await page.request.get(`/api/training/exercises/${exercise.id}`)).json()).imageUrl as string | null;
    const url = await seen();
    expect(url).toMatch(/^\/api\/images\//);
    expect((await page.request.get(url!)).headers()["content-type"]).toMatch(/image\/(webp|jpeg)/);

    await admin.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name: "Modifier" }).click();
    await sheet.getByRole("button", { name: "Remettre celle du site" }).click();
    await sheet.getByRole("button", { name: "Enregistrer" }).click();
    await expect(sheet).toHaveCount(0);
    await expect.poll(seen).toBeNull();

    // The site finds its pictures by name: "Squat gobelet" renamed sends the one it had (caught here, nothing is saved).
    let sent: { name: string; imageUrl: string | null } | null = null;
    await admin.route("**/api/admin/training/exercises/*", async (r) => { sent = r.request().postDataJSON(); await r.fulfill({ json: {} }); });
    await admin.getByRole("searchbox", { name: "Chercher un exercice" }).fill("squat gobelet");
    await admin.getByRole("row", { name: /Squat gobelet/ }).getByRole("button", { name: "Modifier" }).click();
    await sheet.getByLabel("Nom", { exact: true }).fill("Squat coupe");
    await expect(sheet.locator("img")).toHaveAttribute("src", /\/training\/move-1\.webp$/);
    await sheet.getByRole("button", { name: "Enregistrer" }).click();
    await expect.poll(() => sent).toMatchObject({ name: "Squat coupe", imageUrl: "/training/move-1.webp" });
  } finally {
    await ctx.request.put(`/api/admin/training/exercises/${exercise.id}`, { data: { name, kind: "Strength", muscle: "Glutes", equipment: "None", level: "Beginner", measure: "Reps", met: 3.5, instructions: "", imageUrl: null, isActive: false } });
    await ctx.close();
  }
});

test("aperçu membre : le texte en cours se voit avant d'enregistrer, et rien n'est publié ni écrit", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginAdmin(ctx.request);
  const admin = await ctx.newPage();
  const writes: string[] = [];
  admin.on("request", (r) => { if (r.url().includes("/api/") && r.method() !== "GET") writes.push(`${r.method()} ${new URL(r.url()).pathname}`); });
  for (const [list, field] of [["/admin/entrainement", "Nom"], ["/admin/plans", "Nom"]]) {
    await admin.goto(list);
    await admin.locator(`main a[href^='${list}/']`).first().click();
    await admin.getByRole("textbox", { name: field, exact: true }).fill("Nom pas encore enregistré");
    await admin.getByRole("button", { name: "Aperçu membre" }).click();
    const sheet = admin.getByRole("dialog", { name: "Aperçu membre" });
    await expect(sheet.getByRole("heading", { name: "Nom pas encore enregistré" })).toBeVisible();
    await sheet.getByRole("group", { name: "Journées" }).getByRole("button", { name: "Mercredi" }).click();
    await expect(sheet.getByRole("heading", { name: /^Mercredi · / })).toBeVisible();
    await expectNoOverflow(admin);
    await admin.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  }
  expect(writes).toEqual([]);
  await ctx.close();
});
