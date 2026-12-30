import { expect, test, type Browser, type Page } from "@playwright/test";
import { ADMIN, PASSWORD, expectNoOverflow, makePremium, member, sql, uniqueEmail } from "./helpers";

/** A pro account, signed in on its own browser context. */
async function proPage(browser: Browser): Promise<Page> {
  const email = uniqueEmail("pro-ex");
  const admin = await browser.newContext();
  expect((await admin.request.post("/api/auth/login?useCookies=true", { data: ADMIN })).ok()).toBeTruthy();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  expect((await ctx.request.post("/api/auth/register", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
  sql(`update "AspNetUsers" set "EmailConfirmed" = true where "Email" = '${email}'`); // roles only go to confirmed emails
  expect((await admin.request.post(`/api/admin/users/${email}/roles`, { data: { role: "pro" } })).ok()).toBeTruthy();
  expect((await ctx.request.post("/api/auth/login?useCookies=true", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
  await admin.close();
  return ctx.newPage();
}

const file = async (pro: Page) => (await (await pro.request.post("/api/pro/clients", {
  data: { firstName: "Sophie", lastName: "Martin", birthDate: "1998-04-04", sex: "F", heightCm: 165, weightKg: 70, activityLevel: "Active", goal: "Lose" },
})).json()).id as string;

test("volet Exercice : inviter, prescrire, suivre, et la cliente choisit ce qu'elle partage", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const pro = await proPage(browser);
  const id = await file(pro);

  // The pro follows Sophie for both, and writes her week.
  await pro.goto(`/pro/clients/${id}`);
  const scope = pro.getByRole("group", { name: "Tu le suis pour quoi?" });
  await expect(scope.getByRole("button", { name: /Les deux/ })).toHaveAttribute("aria-pressed", "true");
  await pro.getByRole("button", { name: "Inviter le client" }).click();
  const invite = await pro.getByLabel("Lien d'invitation").inputValue();
  await pro.getByRole("navigation", { name: "Dossier" }).getByRole("button", { name: "Exercice" }).click();
  await pro.getByRole("button", { name: "Monter sa semaine" }).click();
  await pro.getByRole("button", { name: /Semaine vide/ }).click();
  await expect(pro.getByText("Brouillon : Sophie ne le voit pas encore.")).toBeVisible();
  // The week opens on Monday; the plan needs something on today's weekday for the rest of the test.
  const today = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"][(new Date(new Date().toLocaleString("en-US", { timeZone: "America/Toronto" })).getDay() + 6) % 7];
  await pro.getByRole("tab", { name: new RegExp(`^${today}`) }).click();
  await pro.getByRole("button", { name: "Ajouter un exercice" }).click();
  const picker = pro.getByRole("dialog");
  await picker.getByRole("searchbox").fill("squat gobelet");
  await picker.getByRole("button", { name: /Squat gobelet/ }).first().click();
  const load = pro.getByLabel("Charge (lb)");
  await load.fill("35");
  await load.blur();
  await expect(pro.getByText(/3 × 10 à 35 lb/)).toBeVisible();
  await pro.getByLabel("Ton mot pour Sophie").fill("On commence doucement.");
  await pro.getByLabel("Ton mot pour Sophie").blur();
  await pro.getByRole("button", { name: "Envoyer à Sophie" }).click();
  await expect(pro.getByRole("status")).toContainText("dès que son compte sera lié");

  // Sophie: nothing is ticked in advance; she shares nothing for now.
  const email = await member(page.request, "cliente", { firstName: "Sophie", unitSystem: "Imperial" });
  await page.goto(new URL(invite).pathname + new URL(invite).search);
  await expect(page.getByRole("checkbox", { name: /Mes séances/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Mon journal et mes pesées/ })).not.toBeChecked();
  await expect(page.getByText("Tu reçois ses plans, sans rien partager.")).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Accepter et lier mon compte" }).click();
  await expect(page.getByRole("heading", { name: "Ton compte est lié" })).toBeVisible();

  // Free: her plan is ready, with the pro's word, and following it is Premium.
  await page.goto("/app");
  const card = page.getByRole("region", { name: "Plan de ton professionnel" });
  await expect(card.getByText("1 jour par semaine · 1 exercice")).toBeVisible();
  await expect(card.getByRole("link", { name: "Le suivre avec Premium" })).toHaveAttribute("href", /pour=plan-pro/);
  await page.goto("/app/entrainement/partage");
  await expect(page.getByText("On commence doucement.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir les forfaits" })).toBeVisible();
  await expect(page.getByText("Squat gobelet")).toHaveCount(0);
  await expectNoOverflow(page);

  // Premium: she follows it, and it is her session of the day.
  makePremium(email);
  await page.goto("/app/entrainement/partage");
  await page.getByRole("button", { name: "Suivre ce plan" }).click();
  await expect(page.getByRole("button", { name: "Suivi dans ma journée" })).toBeVisible();
  await page.goto("/app/entrainement");
  await expect(page.getByRole("region", { name: "Plan de ton professionnel" })).toHaveCount(0);
  await expect(page.getByText(/3 × 10 à 35 lb/)).toBeVisible();
  await page.getByRole("button", { name: "Fait : Squat gobelet" }).click();
  await expect(page.getByRole("heading", { name: "Séance terminée. Bravo!" })).toBeVisible();

  // The pro sees none of it until she says so, from her account.
  await pro.goto(`/pro/clients/${id}?onglet=seances`);
  await expect(pro.getByText("Sophie ne partage pas ses séances")).toBeVisible();
  await page.goto("/app/compte");
  const share = page.getByRole("switch", { name: "Partager : Mes séances" });
  await expect(share).toHaveAttribute("aria-checked", "false");
  const saved = page.waitForResponse((r) => r.url().includes("/api/account/pros/") && r.request().method() === "PUT");
  await share.click();
  expect((await saved).ok()).toBeTruthy();
  await pro.reload();
  await expect(pro.getByRole("heading", { name: "1 jour sur 1 prévus" })).toBeVisible();
  await expect(pro.getByRole("row", { name: /Squat gobelet/ })).toContainText("35 lb × 10");
  await pro.goto(`/pro/clients/${id}?onglet=journal`);
  await expect(pro.getByText("Ton client ne partage pas son journal.")).toBeVisible();
  // Nor does the list take it for a client who stopped noting.
  await pro.goto("/pro");
  await expect(pro.getByRole("link", { name: /Sophie Martin/ })).toBeVisible();
  await expect(pro.getByText(/Journal : /)).toHaveCount(0);
  await pro.context().close();
});

test("dossier du client sur téléphone : le volet Exercice tient dans l'écran, et les anciens liens ouvrent la bonne vue", async ({ browser }) => {
  const pro = await proPage(browser);
  await pro.setViewportSize({ width: 390, height: 844 });
  const id = await file(pro);
  await pro.request.post(`/api/pro/clients/${id}/training-plans`, { data: { name: "Reprise" } });
  await pro.goto(`/pro/clients/${id}?onglet=exercice`);
  await expect(pro.getByLabel("Nom du plan")).toHaveValue("Reprise");
  await expect(pro.getByText("Sophie n'a pas lié son compte", { exact: false })).toBeVisible();
  await expectNoOverflow(pro);
  for (const [k, on] of [["plans", "Nutrition"], ["journal", "Nutrition"], ["suivi", "Suivi"]]) {
    await pro.goto(`/pro/clients/${id}?onglet=${k}`);
    await expect(pro.getByRole("navigation", { name: "Dossier" }).getByRole("button", { name: on })).toHaveAttribute("aria-current", "page");
    await expectNoOverflow(pro);
  }
  await pro.context().close();
});

test("Mes plans : monté une fois, partagé avec deux clients, chacun reçoit sa partie", async ({ browser }) => {
  const pro = await proPage(browser);
  const both = await file(pro);
  const onlyTraining = (await (await pro.request.post("/api/pro/clients", { data: { firstName: "Karim", lastName: "Benali", birthDate: "1990-04-04", sex: "M", heightCm: 178, weightKg: 82, activityLevel: "Active", goal: "Gain" } })).json()).id;
  expect((await pro.request.post(`/api/pro/clients/${onlyTraining}/invitation`, { data: { nutrition: false, training: true } })).ok()).toBeTruthy();

  await pro.goto("/pro/plans");
  await pro.getByRole("button", { name: "Créer mon premier plan" }).click();
  await pro.getByLabel("Nom du plan").fill("Remise en forme");
  await pro.getByRole("button", { name: "Créer et remplir" }).click();
  await expect(pro.getByRole("heading", { name: "Remise en forme", exact: true })).toBeAttached();
  await pro.getByRole("button", { name: "Ajouter un exercice" }).click();
  await pro.getByRole("dialog").getByRole("searchbox").fill("squat gobelet");
  await pro.getByRole("dialog").getByRole("button", { name: /Squat gobelet/ }).first().click();
  await expect(pro.getByText(/3 × 10/)).toBeVisible();
  // One food on the nutrition side.
  const plan = (await (await pro.request.get("/api/pro/plans")).json())[0];
  const food = (await (await pro.request.get("/api/foods?q=&group=Protein&take=1")).json())[0];
  expect((await pro.request.put(`/api/pro/plan-content/meals/${plan.mealPlanId}/slots`, { data: { dayIndex: 0, meal: "Dinner", isSnack: false, slot: 0, foodId: food.id, quantity: food.portion } })).ok()).toBeTruthy();
  await pro.reload();
  await pro.getByRole("group", { name: "Volets du plan" }).getByRole("button", { name: "Nutrition" }).click();
  await expect(pro.getByRole("heading", { name: "Macros du jour" })).toBeVisible();

  await pro.getByRole("button", { name: "Partager", exact: true }).click();
  const sheet = pro.getByRole("dialog");
  await expect(sheet.getByText("Recevra la partie exercice (quand son compte sera lié)")).toBeVisible();
  await sheet.getByRole("checkbox", { name: /Sophie Martin/ }).check();
  await sheet.getByRole("checkbox", { name: /Karim Benali/ }).check();
  await sheet.getByRole("button", { name: "Partager avec 2 clients" }).click();
  await expect(sheet.getByRole("status")).toContainText("Partagé avec 2 clients");
  await expect(sheet.getByRole("checkbox", { name: /Karim Benali/ })).toBeDisabled();

  // In the files: both sides for Sophie, training alone for Karim. Kept as they are when the plan goes.
  const plans = async (id: string, k: string) => (await (await pro.request.get(`/api/pro/clients/${id}/${k}`)).json()).length;
  expect([await plans(both, "meal-plans"), await plans(both, "training-plans"), await plans(onlyTraining, "meal-plans"), await plans(onlyTraining, "training-plans")]).toEqual([1, 1, 0, 1]);

  // A week written for one client is kept for the others.
  await pro.goto(`/pro/clients/${onlyTraining}?onglet=exercice`);
  await pro.getByRole("button", { name: "Garder dans Mes plans" }).click();
  await expect(pro.getByText("Gardé dans Mes plans.")).toBeVisible();
  await pro.setViewportSize({ width: 390, height: 844 });
  await pro.goto("/pro/plans");
  await expect(pro.getByRole("heading", { name: "Remise en forme" })).toHaveCount(2);
  await expectNoOverflow(pro);
  await pro.goto(`/pro/plans/${plan.id}`);
  await expect(pro.getByLabel("Nom du plan")).toBeVisible();
  await expectNoOverflow(pro);
  await pro.context().close();
});

test("ristourne : annoncée avant d'accepter, et jamais pour un pro réglé « sans ristourne »", async ({ page, browser }) => {
  const pro = await proPage(browser);
  const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  expect((await adminCtx.request.post("/api/auth/login?useCookies=true", { data: ADMIN })).ok()).toBeTruthy();
  const before = await (await adminCtx.request.get("/api/admin/referrals")).json();
  const rates = (a: number, b: number) => adminCtx.request.put("/api/admin/referrals/rates", { data: { subscriptionRatePct: a, shopRatePct: b } });
  expect((await rates(20, 10)).ok()).toBeTruthy();
  try {
    const invite = async (id: string) => { const u = new URL((await (await pro.request.post(`/api/pro/clients/${id}/invitation`, { data: { nutrition: true, training: true } })).json()).link); return u.pathname + u.search; };
    await member(page.request, "ristourne", { firstName: "Sophie" });
    await page.goto(await invite(await file(pro)));
    await expect(page.getByText(/peut recevoir une ristourne/)).toBeVisible();
    await expectNoOverflow(page);

    const { code } = await (await pro.request.get("/api/pro/promo")).json();
    const admin = await adminCtx.newPage();
    await admin.goto("/admin/ristournes");
    const row = admin.getByRole("listitem").filter({ hasText: code });
    await row.getByRole("button", { name: /sans ristourne/ }).click();
    await expect(row.getByText("Sans ristourne", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { name: /t'invite à lier ton compte/ })).toBeVisible();
    await expect(page.getByText(/peut recevoir une ristourne/)).toHaveCount(0);
    await pro.goto("/pro/code-promo");
    await expect(pro.getByText(/Aucune ristourne n'est calculée pour toi/)).toBeVisible();
  } finally { await rates(before.subscriptionRatePct, before.shopRatePct); await adminCtx.close(); await pro.context().close(); }
});

test("ressenti : la cliente dit que c'était trop dur, son pro l'ajuste, et rien ne change sans lui", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const pro = await proPage(browser);
  const id = await file(pro);
  const base = `/api/pro/clients/${id}`;
  const post = async (url: string, data: object = {}) => { const r = await pro.request.post(url, { data }); expect(r.ok()).toBeTruthy(); return r.status() === 204 ? null : r.json(); };
  const local = new Date(new Date().toLocaleString("en-US", { timeZone: "America/Toronto" })), dayIndex = (local.getDay() + 6) % 7;
  const ex = async (name: string) => (await (await pro.request.get(`/api/training/exercises?q=${encodeURIComponent(name)}`)).json())[0].id as number;
  const plan = (await post(`${base}/training-plans`, { name: "Haut du corps" })).plan.id as string;
  const [press, plank] = [await ex("Développé couché aux haltères"), await ex("Planche")];
  await post(`${base}/training-plans/${plan}/items`, { dayIndex, exerciseId: press, sets: 1, amount: 8, weightKg: 11.3, note: "Coudes serrés." });
  await post(`${base}/training-plans/${plan}/items`, { dayIndex, exerciseId: plank, sets: 1, amount: 5 });
  await post(`${base}/training-plans/${plan}/send`);
  const code = new URL((await post(`${base}/invitation`, { nutrition: false, training: true })).link).searchParams.get("code");
  const email = await member(page.request, "ressenti", { firstName: "Sophie", unitSystem: "Imperial" });
  makePremium(email);
  expect((await page.request.post(`/api/invitations/${code}/accept`, { data: { shareJournal: false, shareSessions: true } })).ok()).toBeTruthy();
  expect((await page.request.post(`/api/shared/training/${plan}/follow`)).ok()).toBeTruthy();

  // The load the pro asked for is in the field. At the end of the exercise, during the rest: how was it?
  await page.goto("/app/entrainement/seance");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByLabel("Charge", { exact: true }).getByRole("textbox")).toHaveValue("25");
  await page.getByRole("button", { name: "Série faite" }).click();
  const ask = page.getByRole("group", { name: "C'était comment?" });
  await ask.getByRole("button", { name: "Trop dur" }).click();
  await ask.getByLabel(/Un mot pour/).fill("Je bloque à la 6e.");
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Je suis prêt" }).click();
  await page.getByRole("button", { name: "Démarrer" }).click();
  await expect(page.getByRole("heading", { name: "Bravo!" })).toBeVisible({ timeout: 12_000 });
  // The answer is there again at the end, next to the exercise that had no rest after it.
  await expect(page.getByRole("group", { name: /Développé couché/ }).getByRole("button", { name: "Trop dur" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("group", { name: "Planche" }).getByRole("button", { name: "Correct" }).click();
  await expect.poll(() => sql(`select string_agg(l."Feeling", ',' order by l."CreatedAt") from "WorkoutLog" l join "Profiles" p on p."Id" = l."ProfileId" join "AspNetUsers" u on u."Id" = p."UserId" where u."Email" = '${email}'`)).toBe("Hard,Right");
  await expectNoOverflow(page);

  // By hand too: from the day, she changes the word.
  await page.getByRole("link", { name: "Voir ma journée" }).click();
  await page.getByRole("button", { name: /Dire comment c'était : Développé couché/ }).click();
  await page.getByRole("dialog").getByLabel(/Un mot pour/).fill("Je bloque à la 6e, l'épaule droite travaille fort.");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText(/Trop dur : « Je bloque à la 6e, l'épaule/)).toBeVisible();

  // Once: nothing to look at. The same two days earlier: it is in the list, then in the file.
  await pro.goto("/pro");
  await expect(pro.getByRole("link", { name: /Sophie Martin/ })).toBeVisible();
  await expect(pro.getByText(/Trop dur deux fois/)).toHaveCount(0);
  sql(`update "WorkoutPlans" set "SentAt" = now() - interval '20 days' where "Id" = '${plan}'`);
  sql(`insert into "WorkoutLog" ("Id","ProfileId","Date","ExerciseId","Sets","Amount","WeightKg","Minutes","Kcal","PlanItemId","CreatedAt","Feeling") select gen_random_uuid(), "ProfileId", "Date" - 2, "ExerciseId", "Sets", "Amount", "WeightKg", "Minutes", "Kcal", "PlanItemId", "CreatedAt" - interval '2 days', 'Hard' from "WorkoutLog" where "Feeling" = 'Hard' and "PlanItemId" in (select "Id" from "WorkoutPlanItems" where "WorkoutPlanId" = '${plan}')`);
  await pro.reload();
  await expect(pro.getByText("Trop dur deux fois : Développé couché aux haltères")).toBeVisible();
  await pro.getByRole("link", { name: /Sophie Martin/ }).click();
  const watch = pro.getByRole("region", { name: "À regarder" });
  await expect(watch.getByRole("heading", { name: "Développé couché aux haltères : trop dur, deux fois de suite" })).toBeVisible();
  await expect(watch.getByText(/l'épaule droite travaille fort/)).toBeVisible();
  // Nothing is chosen in advance.
  const change = watch.getByRole("button", { name: "Changer et prévenir Sophie" });
  await expect(change).toBeDisabled();
  await watch.getByRole("button", { name: /Baisser à 20 lb/ }).click();
  await expect(watch.getByLabel(/Un mot pour Sophie/)).toHaveValue("Coudes serrés.");
  await watch.getByLabel(/Un mot pour Sophie/).fill("On baisse un peu, on remonte bientôt.");
  await expectNoOverflow(pro);
  await change.click();
  await expect(watch.getByRole("status")).toHaveText("C'est changé. Sophie le verra à sa prochaine séance.");
  await expect(watch.getByRole("heading", { name: /trop dur/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(/1 × 8 à 20 lb · On baisse un peu/)).toBeVisible();
});

test("portail pro sur téléphone : le menu dit où aller, l'onglet ouvert se voit, et un nouveau client n'est pas à relancer", async ({ browser }) => {
  const pro = await proPage(browser);
  await pro.setViewportSize({ width: 390, height: 844 });
  const id = await file(pro);
  await pro.goto("/pro");
  await expect(pro.getByRole("button", { name: /À relancer/ })).toContainText("0");
  await expect(pro.getByText("Révision à faire")).toHaveCount(0);
  const menu = pro.getByRole("navigation", { name: "Portail pro" });
  for (const label of ["Clients", "Mes plans", "Références", "Code promo"]) await expect(menu.getByRole("link", { name: label })).toBeInViewport();
  await menu.getByRole("link", { name: "Mes plans" }).click();
  await expect(pro.getByRole("heading", { name: "Mes plans" })).toBeVisible();
  await expectNoOverflow(pro);

  // Opened straight on the last tab.
  await pro.goto(`/pro/clients/${id}?onglet=notes`);
  await expect(pro.getByRole("navigation", { name: "Dossier" }).getByRole("button", { name: "Notes" })).toBeInViewport({ ratio: 0.9 });
  // Two months later without a review: now it is time.
  sql(`update "Profiles" set "CreatedAt" = now() - interval '60 days' where "Id" = '${id}'`);
  await pro.goto("/pro");
  await expect(pro.getByText("Révision à faire")).toBeVisible();

  await pro.getByRole("button", { name: "Déconnexion" }).click();
  await expect(pro).toHaveURL(/localhost:3000\/$/);
  await pro.context().close();
});
