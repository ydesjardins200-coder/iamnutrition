import { expect, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin, member } from "./helpers";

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

test("le parcours des nouveaux membres est réservé à l'administration", async ({ page }) => {
  await member(page.request, "curieux");
  expect((await page.request.get("/api/admin/funnel")).status()).toBe(403);
});
