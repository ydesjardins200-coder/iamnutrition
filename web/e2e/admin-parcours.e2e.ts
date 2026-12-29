import { expect, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin, makePremium, member, sql } from "./helpers";

const nf = new Intl.NumberFormat("fr-CA", { maximumFractionDigits: 0 });

test("administration : le parcours des nouveaux membres compte un compte de plus, étape par étape", async ({ page }) => {
  await loginAdmin(page.request);
  const funnel = async (days = 30) => (await page.request.get(`/api/admin/funnel?days=${days}`)).json();
  const before = await funnel();

  // A new member with a profile and a first food (then back to the admin's session).
  await member(page.request, "parcours");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const food = (await (await page.request.get("/api/foods?q=pomme&take=1")).json())[0];
  expect((await page.request.post("/api/journal", { data: { date: today, meal: "Lunch", foodId: food.id, quantity: 1 } })).ok()).toBeTruthy();
  await loginAdmin(page.request);
  const after = await funnel();
  expect(after.signedUp).toBe(before.signedUp + 1);
  expect(after.profile).toBe(before.profile + 1);
  expect(after.firstFood).toBe(before.firstFood + 1);
  expect(after.secondDay).toBe(before.secondDay);
  expect(after.premium).toBe(before.premium);

  await page.goto("/admin");
  const section = page.getByRole("region", { name: "Parcours des nouveaux membres" });
  await expect(section).toBeVisible();
  const row = (label: string) => section.getByRole("listitem").filter({ hasText: label });
  await expect(row("Comptes créés")).toContainText(nf.format(after.signedUp));
  await expect(row("Profil complété")).toContainText(nf.format(after.profile));
  await expect(row("Premier aliment noté")).toContainText(nf.format(after.firstFood));
  await expect(row("Actif un deuxième jour")).toContainText(nf.format(after.secondDay));
  await expect(row("Devenus Premium")).toContainText(nf.format(after.premium));
  await expect(row("Profil complété")).toContainText(`${Math.round((after.profile / after.signedUp) * 100)} %`);
  await expect(section.getByText("De retour en 2e semaine :")).toBeVisible();
  await expect(section.getByRole("button", { name: "30 jours" })).toHaveAttribute("aria-pressed", "true");
  await expectNoOverflow(page);

  // Another period: the numbers are those of that period.
  const week = await funnel(7);
  await section.getByRole("button", { name: "7 jours" }).click();
  await expect(section.getByRole("button", { name: "7 jours" })).toHaveAttribute("aria-pressed", "true");
  await expect(row("Comptes créés")).toContainText(nf.format(week.signedUp));
  await expect(section.getByText(/pas encore mesurable/)).toBeVisible(); // no account of 14 days in a 7-day period
});

test("administration : ventes, Premium et la boutique séparés, montants avant taxes", async ({ page }) => {
  const email = await member(page.request, "ventes");
  makePremium(email);
  await loginAdmin(page.request);
  const sales = async () => (await page.request.get("/api/admin/commerce?days=30")).json();
  const before = await sales();
  const tag = Date.now();
  sql(`insert into "CommerceEvents" ("Id","Key","Name","UserId","Source","Shop","Plan","AmountCents","TaxCents","At","Pending","Live","Internal")
       select gen_random_uuid(), x.k || '${tag}', x.n, u."Id", 'src_${tag}', x.s, x.p, x.a, x.t, now(), false, false, false
       from "AspNetUsers" u, (values ('a','premium_checkout_started',false,'yearly',0,0), ('b','premium_purchase',false,'yearly',9197,1198), ('c','shop_checkout_started',true,null,0,0)) x(k,n,s,p,a,t)
       where u."Email" = '${email}'`);
  const after = await sales();
  expect(after.premium.collectedCents).toBe(before.premium.collectedCents + 7999);
  expect(after.premium.started).toBe(before.premium.started + 1);
  expect(after.shop.started).toBe(before.shop.started + 1);
  expect(after.shop.collectedCents).toBe(before.shop.collectedCents);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  const section = page.getByRole("region", { name: "Ventes et abonnements" });
  await expect(section.getByRole("heading", { name: "Premium" })).toBeVisible();
  await expect(section.getByRole("heading", { name: "Boutique" })).toBeVisible();
  await expect(section.getByText("Compté depuis le")).toBeVisible();
  await expect(section.getByRole("heading", { name: "Attrition" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Parcours des nouveaux membres" }).getByText("Paiement Premium ouvert")).toBeVisible();
  await expectNoOverflow(page);
  await section.getByRole("button", { name: "7 jours" }).click();
  await expect(section.getByRole("button", { name: "7 jours" })).toHaveAttribute("aria-pressed", "true");
});

test("le parcours des nouveaux membres est réservé à l'administration", async ({ page }) => {
  await member(page.request, "curieux");
  expect((await page.request.get("/api/admin/funnel")).status()).toBe(403);
});
