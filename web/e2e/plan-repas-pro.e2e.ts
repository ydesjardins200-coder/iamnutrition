import { expect, test } from "@playwright/test";
import { ADMIN, expectNoOverflow, makePremium, member, sql } from "./helpers";

test("plan de repas d'un pro : le suivre, le voir dans sa journée, et le perdre avec Premium", async ({ page, browser }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 844 });
  // The admin account can open the pro portal: it plays the pro.
  const pro = await (await browser.newContext()).newPage();
  expect((await pro.request.post("/api/auth/login?useCookies=true", { data: ADMIN })).ok()).toBeTruthy();
  const client = (await (await pro.request.post("/api/pro/clients", {
    data: { firstName: "Julie", lastName: "Roy", birthDate: "1990-04-04", sex: "F", heightCm: 165, weightKg: 70, activityLevel: "Active", goal: "Lose" },
  })).json()).id as string;
  const plans = `/api/pro/clients/${client}/meal-plans`;
  const plan = (await (await pro.request.post(plans, { data: { kind: "Weekly", name: "Semaine équilibrée" } })).json()).id as string;
  const food = sql(`select "Id" from "Foods" where "Group" = 'Protein' and "IsActive" and "OwnerProfileId" is null order by "Id" limit 1`);
  for (let dayIndex = 0; dayIndex < 7; dayIndex++)
    expect((await pro.request.put(`${plans}/${plan}/slots`, { data: { dayIndex, meal: "Dinner", isSnack: false, slot: 0, foodId: Number(food), quantity: 120 } })).ok()).toBeTruthy();
  const { link } = await (await pro.request.post(`/api/pro/clients/${client}/invitation`, { data: { nutrition: true, training: false } })).json();
  const email = await member(page.request, "plan-pro");
  makePremium(email);
  const code = new URL(link).searchParams.get("code");
  expect((await page.request.post(`/api/invitations/${code}/accept`, { data: { shareJournal: false, shareSessions: false } })).ok()).toBeTruthy();

  // Aujourd'hui says it is ready; one touch and it is in the day.
  await page.goto("/app");
  const ready = page.getByRole("region", { name: "Plan de ton professionnel" });
  await expect(ready).toContainText("Semaine équilibrée");
  await ready.getByRole("link", { name: "Voir mon plan" }).click();
  await page.getByRole("button", { name: "Suivre ce plan" }).click();
  await expect(page.getByRole("button", { name: "Suivi dans ma journée" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Mes repas et mes entraînements" })).toHaveCount(1);
  await expectNoOverflow(page);
  await page.goto("/app/journal");
  await expect(page.getByText(/0 sur 1 aliments prévus notés/)).toBeVisible();
  await expect(page.getByText(/^Préparé par .* · Semaine équilibrée$/)).toBeVisible();
  await page.goto("/app");
  await expect(ready).toHaveCount(0);

  // Plans: the card of the plan followed names the pro, and its links open the pro's plan.
  await page.goto("/app/plans");
  const current = page.getByRole("region", { name: "Semaine équilibrée" });
  await expect(current).toContainText("Préparé par");
  await current.getByRole("link", { name: "Voir le plan" }).click();
  await expect(page).toHaveURL(new RegExp(`/app/plans/partage\\?id=${plan}`));
  await expect(page.getByRole("button", { name: "Suivi dans ma journée" })).toBeVisible();

  // Premium over: nothing planned any more, the journal stays.
  sql(`update "Subscriptions" set "Status" = 'canceled' where "UserId" = (select "Id" from "AspNetUsers" where "Email" = '${email}')`);
  await page.goto("/app/journal");
  await expect(page.getByRole("heading", { name: "Souper" }).or(page.getByText("Souper", { exact: true })).first()).toBeVisible();
  await expect(page.getByText(/aliments prévus notés/)).toHaveCount(0);
  await pro.context().close();
});
