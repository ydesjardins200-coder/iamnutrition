import { expect, test } from "@playwright/test";
import { expectNoOverflow, member, sql } from "./helpers";

const TZ = "America/Toronto";
const torontoToday = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });

test("progrès, première semaine : le bilan compte depuis l'arrivée du membre, pas sept jours d'avant le compte", async ({ page }) => {
  const email = await member(page.request, "debut");

  // Day one: one day to count, not "0 / 7".
  await page.goto("/app/progres");
  await expect(page.getByRole("heading", { name: "Bilan de ta première journée" })).toBeVisible();
  await expect(page.getByText("0 / 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Ton bilan commence aujourd'hui.")).toBeVisible();
  await expect(page.getByText("0 / 7", { exact: true })).toHaveCount(0);
  const strip = page.getByRole("list", { name: "Jours comptés dans le bilan" });
  await expect(strip.getByRole("button", { name: /avant ton inscription/ })).toHaveCount(6);
  await expectNoOverflow(page);

  // A food today: the day is logged, out of one.
  const food = (await (await page.request.get("/api/foods?q=pomme&take=1")).json())[0];
  expect((await page.request.post("/api/journal", { data: { date: torontoToday(), meal: "Lunch", foodId: food.id, quantity: 1 } })).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByText("1 / 1", { exact: true })).toBeVisible();

  // The same member three days later (the account made three days older): four days count, and they can be picked.
  sql(`update "AspNetUsers" set "CreatedAt" = "CreatedAt" - interval '3 days' where "Email" = '${email}'`);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Bilan de tes 4 premiers jours" })).toBeVisible();
  await expect(page.getByText("1 / 4", { exact: true })).toBeVisible();
  await expect(strip.getByRole("button", { name: /avant ton inscription/ })).toHaveCount(3);
  // A day from before the account does nothing when touched; a counted day comes out of the averages.
  await strip.getByRole("button", { name: /avant ton inscription/ }).first().click({ force: true }); // marked disabled: a tap still lands on it
  await expect(page.getByRole("heading", { name: "Bilan de tes 4 premiers jours" })).toBeVisible();
  await strip.getByRole("button", { name: /, non noté$/ }).first().click();
  await expect(page.getByRole("heading", { name: "Bilan de 3 jours sur 4" })).toBeVisible();
  await expect(page.getByText("1 / 3", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Toute la semaine" }).click();
  await expect(page.getByText("1 / 4", { exact: true })).toBeVisible();
});
