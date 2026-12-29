import { expect, request as pwRequest, test } from "@playwright/test";
import { PASSWORD, loginAdmin, sql, uniqueEmail } from "./helpers";

test("portail pro : client, plan et page d'impression", async ({ page, baseURL }) => {
  const email = uniqueEmail("pro");
  expect((await page.request.post("/api/auth/register", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
  sql(`update "AspNetUsers" set "EmailConfirmed" = true where "Email" = '${email}'`); // roles only go to confirmed emails
  const admin = await pwRequest.newContext({ baseURL });
  await loginAdmin(admin);
  expect((await admin.post(`/api/admin/users/${email}/roles`, { data: { role: "pro" } })).ok()).toBeTruthy();
  await admin.dispose();
  expect((await page.request.post("/api/auth/login?useCookies=true", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();

  const client = await (await page.request.post("/api/pro/clients", {
    data: { firstName: "Léa", lastName: "Roy", birthDate: "1991-03-03", sex: "F", heightCm: 165, weightKg: 62, activityLevel: "Active", goal: "Maintain" },
  })).json();
  await page.goto("/pro");
  await expect(page.getByRole("link", { name: /Léa Roy/ })).toBeVisible();
  await page.getByRole("link", { name: /Léa Roy/ }).click();
  await expect(page.getByRole("heading", { name: /Léa/ })).toBeVisible();

  const plan = await (await page.request.post(`/api/pro/clients/${client.id}/meal-plans`, { data: { kind: "Weekly", name: "Semaine de Léa" } })).json();
  await page.goto(`/pro/clients/${client.id}?onglet=plans`);
  await expect(page.getByText("Semaine de Léa").first()).toBeVisible();
  await page.goto(`/pro/clients/${client.id}/plans/${plan.id}/imprimer`);
  await expect(page.getByText("Semaine de Léa").first()).toBeVisible();
});

test("administration : tableau de bord, plans types, équipe, journal", async ({ page }) => {
  await loginAdmin(page.request);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Revenus mensuels (MRR)" })).toBeVisible();
  await page.goto("/admin/plans");
  await expect(page.getByRole("heading", { name: "Plans types" })).toBeVisible();
  await page.goto("/admin/demandes");
  await expect(page.getByRole("heading", { name: "Demandes d'accès" })).toBeVisible();
  await page.goto("/admin/forfaits");
  await expect(page.getByRole("radiogroup", { name: "Accès : Photo du repas" }).getByRole("radio", { name: "Premium" })).toHaveAttribute("aria-checked", "true");

  // Shop: a price set in the admin shows on the site's home page.
  await page.goto("/admin/boutique");
  await expect(page.getByText("La boutique est fermée.")).toBeVisible();
  const proteine = page.getByRole("listitem").filter({ hasText: "Protéine" }).first();
  await proteine.getByRole("button", { name: "Modifier" }).click();
  await proteine.getByLabel(/^Prix avant taxes/).fill("59,99");
  await proteine.getByRole("button", { name: "Enregistrer Protéine" }).click();
  await expect(proteine.getByText("59,99 $")).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("59,99 $").first()).toBeAttached();
  // Back to "prix à venir" (the other tests expect the shop as it was).
  await page.goto("/admin/boutique");
  const again = page.getByRole("listitem").filter({ hasText: "Protéine" }).first();
  await again.getByRole("button", { name: "Modifier" }).click();
  await again.getByLabel(/^Prix avant taxes/).fill("");
  await again.getByRole("button", { name: "Enregistrer Protéine" }).click();
  await expect(again.getByText("prix à venir")).toBeVisible();

  // Notification to all members: the page opens, the preview follows what is typed.
  await page.goto("/admin/notifications");
  await page.getByLabel(/^Titre/).fill("10 nouvelles recettes");
  await expect(page.getByLabel("Aperçu").getByText("10 nouvelles recettes")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Tous les membres/ })).toHaveAttribute("aria-checked", "true");

  // Space switch: from the admin to the pro portal, then back to the admin page that was open (Notifications).
  const spaces = page.getByRole("navigation", { name: "Changer d'espace" });
  await expect(spaces.getByRole("link", { name: "Admin" })).toHaveAttribute("aria-current", "page");
  await spaces.getByRole("link", { name: "Pro" }).click();
  await expect(page).toHaveURL(/\/pro$/);
  await page.getByRole("navigation", { name: "Changer d'espace" }).getByRole("link", { name: "Admin" }).click();
  await expect(page).toHaveURL(/\/admin\/notifications$/);
  await page.getByRole("navigation", { name: "Changer d'espace" }).getByRole("link", { name: "Membre" }).click();
  await expect(page).toHaveURL(/\/app$/);

  // Give the "Contenu" access to a new account, then find it in the log.
  const email = uniqueEmail("contenu");
  expect((await page.request.post("/api/auth/register", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
  sql(`update "AspNetUsers" set "EmailConfirmed" = true where "Email" = '${email}'`);
  await loginAdmin(page.request);
  await page.goto("/admin/equipe");
  await page.getByLabel("Courriel du compte").fill(email);
  await page.getByRole("button", { name: "Donner l'accès" }).click();
  await expect(page.getByRole("group", { name: `Accès de ${email}` }).getByRole("button", { name: "Contenu" })).toHaveAttribute("aria-pressed", "true");
  await page.goto("/admin/journal");
  await expect(page.getByText(email).first()).toBeVisible();

  // Members: find the account, offer Premium for a month.
  await page.goto("/admin/membres");
  await page.getByLabel("Rechercher un membre").fill(email);
  await page.getByRole("link", { name: new RegExp(email) }).click();
  await expect(page.getByRole("heading", { name: "Premium offert" })).toBeVisible();
  await page.getByLabel("Raison (facultatif)").fill("Testeur e2e");
  await page.getByRole("button", { name: "Offrir Premium" }).click();
  await expect(page.getByText("Premium offert.", { exact: true })).toBeVisible();
  await expect(page.getByText("Testeur e2e").first()).toBeVisible();
  // Billing section: this account never paid (and Stripe has no keys in the tests).
  await expect(page.getByRole("heading", { name: "Facturation" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Facturation" }).getByText(/Stripe n'est pas encore configuré|n'a jamais payé/)).toBeVisible();

  // Content: add a food, find it in the list, rewrite a coach tip.
  const foodName = `Galette e2e ${Date.now()}`;
  await page.goto(`/admin/aliments/nouveau?nom=${encodeURIComponent(foodName)}`);
  await expect(page.getByLabel("Nom")).toHaveValue(foodName);
  await page.getByLabel("Calories").fill("120");
  await page.getByLabel("Glucides").fill("25");
  await page.getByRole("button", { name: "Ajouter l'aliment" }).click();
  await expect(page.getByRole("heading", { name: foodName })).toBeVisible();
  await page.goto("/admin/aliments");
  await page.getByLabel("Rechercher un aliment").fill(foodName);
  await expect(page.getByRole("link", { name: new RegExp(foodName) })).toBeVisible();
  // Nobody uses it: it can be deleted, in two steps.
  await page.getByRole("link", { name: new RegExp(foodName) }).click();
  await page.getByRole("button", { name: "Supprimer cet aliment" }).click();
  await page.getByRole("button", { name: "Oui, supprimer" }).click();
  await expect(page).toHaveURL(/\/admin\/aliments$/);
  await page.getByLabel("Rechercher un aliment").fill(foodName);
  await expect(page.getByRole("link", { name: new RegExp(foodName) })).toHaveCount(0);
  await page.goto("/admin/coach");
  const tip = page.getByLabel("Conseil : Belle semaine");
  await tip.fill("Super semaine, continue comme ça !");
  const row = page.getByRole("listitem").filter({ has: tip });
  await row.getByRole("button", { name: "Enregistrer" }).click();
  await expect(row.getByText("Texte de l'équipe")).toBeVisible();
  await row.getByRole("button", { name: "Revenir au texte d'origine" }).click();
  await expect(row.getByText("Texte de l'équipe")).toHaveCount(0);

  // Recipe: written, published, then seen in the member's Recettes.
  const recipeName = `Bol e2e ${Date.now()}`;
  await page.goto("/admin/recettes/nouveau");
  await page.getByLabel("Nom de la recette").fill(recipeName);
  await page.getByLabel("Portions").fill("2");
  await page.getByLabel("Ajouter un ingrédient").fill("riz");
  await page.getByRole("button", { name: /^Riz/ }).first().click();
  await page.getByLabel(/^Étapes/).fill("Cuire le riz.\nServir chaud.");
  // Photo uploaded from the computer: resized in the browser, stored by the API.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGM4UWGDFTEMLQkAQfNfAVTFtrMAAAAASUVORK5CYII=", "base64");
  await page.locator('input[type="file"]').setInputFiles({ name: "bol.png", mimeType: "image/png", buffer: png });
  await expect(page.getByLabel("Chemin de la photo sur le site")).toHaveValue(/^\/api\/images\//);
  await page.getByLabel("Publiée (visible par les membres)").check();
  await page.getByRole("button", { name: "Créer la recette" }).click();
  await expect(page.getByRole("heading", { name: recipeName })).toBeVisible();
  await page.goto("/app/recettes");
  await page.getByRole("link", { name: new RegExp(recipeName) }).click();
  await expect(page.getByRole("heading", { name: "Préparation" })).toBeVisible();
  await expect(page.getByText("Servir chaud.")).toBeVisible();
});

test("code promo d'un pro : lien d'inscription, membre compté, taux réglés par l'admin", async ({ page, browser, baseURL }) => {
  const email = uniqueEmail("promo");
  expect((await page.request.post("/api/auth/register", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
  sql(`update "AspNetUsers" set "EmailConfirmed" = true where "Email" = '${email}'`);
  const admin = await pwRequest.newContext({ baseURL });
  await loginAdmin(admin);
  expect((await admin.post(`/api/admin/users/${email}/roles`, { data: { role: "pro" } })).ok()).toBeTruthy();
  expect((await page.request.post("/api/auth/login?useCookies=true", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();

  // The pro opens the page (a code is created), then picks their own.
  const code = `E2E${Date.now()}`;
  await page.goto("/pro/code-promo");
  await expect(page.getByRole("heading", { name: "Mon code promo" })).toBeVisible();
  await page.getByRole("button", { name: "Changer" }).click();
  await page.getByLabel("Nouveau code").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText(code, { exact: true })).toBeVisible();
  await expect(page.getByText(new RegExp(`/inscription\\?code=${code}$`))).toBeVisible();

  // A new member signs up with the pro's link: the code is recognized and kept on the account.
  const visitor = await browser.newContext({ baseURL });
  const signup = await visitor.newPage();
  await signup.goto(`/inscription?code=${code}`);
  await expect(signup.getByLabel(/Code promo de ton professionnel/)).toHaveValue(code);
  await expect(signup.getByText(/^Code de /)).toBeVisible();
  await signup.getByLabel("Adresse courriel").fill(uniqueEmail("filleul"));
  await signup.getByLabel("Mot de passe", { exact: true }).fill(PASSWORD);
  await signup.getByRole("button", { name: /Créer mon compte/ }).click();
  await expect(signup).toHaveURL(/\/app/);
  await expect.poll(async () => (await (await signup.request.get("/api/account/promo")).json()).code).toBe(code);
  await visitor.close();

  // The pro sees one member; the admin sets the rates and sees the pro.
  await page.reload();
  await expect(page.getByText("Membres inscrits").locator("..").getByText("1", { exact: true })).toBeVisible();
  // A commission already paid out, then the member is refunded: taken off the next payout, on both pages.
  const line = (id: string, cents: number, paid: string, reverses: string) => sql(`insert into "ReferralEarnings" ("Id", "ProUserId", "Kind", "SourceId", "BaseCents", "RatePct", "CommissionCents", "At", "PaidOutAt", "ReversesId")
    select '${id}', "Id", 'Subscription', 'e2e-${id}', ${cents * 5}, 20, ${cents}, now(), ${paid}, ${reverses} from "AspNetUsers" where "Email" = '${email}'`);
  const first = crypto.randomUUID();
  line(first, 1600, "now()", "null");
  line(crypto.randomUUID(), -1600, "null", `'${first}'`);
  await page.reload();
  await expect(page.getByText("À déduire du prochain versement").locator("..").getByText("16,00 $", { exact: true })).toBeVisible();
  await admin.dispose();
  await loginAdmin(page.request);
  await page.goto("/admin/ristournes");
  const row = page.getByRole("listitem").filter({ hasText: code });
  await expect(row).toContainText(/À déduire du prochain versement\s*16,00/);
  await expect(row).toContainText(/retiré après remboursement 16,00/);
  await expect(row.getByRole("button", { name: /Marquer comme versé/ })).toHaveCount(0);
  await page.getByLabel("Abonnements (%)").fill("20");
  await page.getByLabel("Boutique (%)").fill("12,5");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Taux enregistrés")).toBeVisible();
  await expect(page.getByText(new RegExp(code)).first()).toBeVisible();
  const rates = await (await page.request.get("/api/admin/referrals")).json();
  expect([rates.subscriptionRatePct, rates.shopRatePct]).toEqual([20, 12.5]);
});

test("administration : comptes testeurs créés d'un coup, puis supprimés", async ({ page, baseURL }) => {
  await loginAdmin(page.request);
  await page.goto("/admin/membres");
  await page.getByRole("button", { name: "Comptes testeurs" }).click();
  const sheet = page.getByRole("dialog", { name: "Comptes testeurs" });
  await sheet.getByLabel(/Nombre de comptes/).fill("2");
  await sheet.getByRole("button", { name: "Créer les comptes" }).click();
  await expect(sheet.getByRole("heading", { name: "2 comptes créés" })).toBeVisible();
  const first = sheet.getByRole("list", { name: "Comptes créés" }).getByRole("listitem").first();
  const email = (await first.locator("span").first().textContent())!;
  const password = (await first.locator("code").textContent())!;
  expect(email).toMatch(/^testeur-[a-z0-9]{4}@iam\.test$/);

  // The tester signs in with it and has Premium, with nothing in the account yet.
  const tester = await pwRequest.newContext({ baseURL });
  expect((await tester.post("/api/auth/login?useCookies=true", { data: { email, password } })).ok()).toBeTruthy();
  const me = await (await tester.get("/api/me")).json();
  expect(me.premium).toBe(true);
  expect(me.hasProfile).toBe(false);
  await tester.dispose();

  // Labelled in the list, under the "Testeurs" filter.
  await page.keyboard.press("Escape");
  await page.getByRole("group", { name: "Filtrer" }).getByRole("button", { name: "Testeurs" }).click();
  const row = page.getByRole("link", { name: new RegExp(email.replace(".", "\\.")) });
  await expect(row).toBeVisible();
  await expect(row.getByText("Testeur", { exact: true })).toBeVisible();

  // End of the tests: all gone.
  await page.getByRole("button", { name: "Comptes testeurs" }).click();
  await sheet.getByRole("button", { name: "Supprimer tous les comptes testeurs" }).click();
  await sheet.getByRole("button", { name: "Oui, supprimer" }).click();
  await expect(sheet.getByRole("status")).toContainText(/comptes? testeurs? supprimés?/);
  await page.keyboard.press("Escape");
  await expect(row).toBeHidden();
});
