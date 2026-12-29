import { expect, test, type Page } from "@playwright/test";
import { expectNoOverflow, loginAdmin, member, sql } from "./helpers";

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
const setEnabled = async (page: Page, enabled: boolean) => {
  await loginAdmin(page.request);
  expect((await page.request.put("/api/admin/prompts", { data: { enabled, gapDays: 3, pauseDays: 30 } })).ok()).toBeTruthy();
};
const meal = async (page: Page) => {
  const food = (await (await page.request.get("/api/foods?q=pomme&take=1")).json())[0];
  expect((await page.request.post("/api/journal", { data: { date: today(), meal: "Lunch", foodId: food.id, quantity: 1 } })).ok()).toBeTruthy();
};

test.describe("invitations à Premium", () => {
  // The other tests expect the app as it is delivered: switched off.
  test.afterEach(async ({ page }) => { await setEnabled(page, false); });

  test("après le premier repas : la carte mène à Premium et ramène à la fonction voulue", async ({ page }) => {
    await setEnabled(page, true);
    const email = await member(page.request, "invite");
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: /^Bon/ })).toBeVisible();
    await expect(page.locator("[data-prompt]")).toHaveCount(0); // nothing noted yet
    await meal(page);
    await page.goto("/app");
    const card = page.locator("[data-prompt=first-meal]");
    await expect(card).toContainText("Et si tes prochains repas étaient déjà planifiés?");
    await expectNoOverflow(page);
    // The first food also earns a badge, shown in a window. The invitation is a card in the page, under it.
    await page.getByRole("dialog", { name: "Premier pas!" }).getByRole("button", { name: "Continuer" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await card.scrollIntoViewIfNeeded();
    const seen = () => sql(`select "DaysShown" from "PremiumPrompts" p join "AspNetUsers" u on u."Id" = p."UserId" where u."Email" = '${email}' and p."Key" = 'first-meal'`);
    await expect.poll(seen).toBe("1");
    await card.getByRole("link", { name: "Voir Premium" }).click();
    await expect(page).toHaveURL(/\/app\/abonnement\?pour=plans&retour=%2Fapp%2Fplans/);
    await expect(page.getByText("les plans de repas et la liste d'épicerie").first()).toBeVisible();
    // Followed: it does not come back.
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: /^Bon/ })).toBeVisible();
    await expect(page.locator("[data-prompt]")).toHaveCount(0);
  });

  test("« Ne plus me proposer » est respecté, et se défait dans Compte", async ({ page }) => {
    await setEnabled(page, true);
    await member(page.request, "refus");
    await meal(page);
    await page.goto("/app");
    await page.locator("[data-prompt]").getByRole("button", { name: "Ne plus me proposer" }).click();
    await expect(page.getByText("C'est noté.")).toBeVisible();
    await page.goto("/app/compte");
    const choice = page.getByRole("switch", { name: "Suggestions Premium" });
    await expect(choice).toHaveAttribute("aria-checked", "false");
    await choice.click();
    await expect(choice).toHaveAttribute("aria-checked", "true");
    await expectNoOverflow(page);
  });

  test("administration : allumer, régler le rythme, voir les résultats", async ({ page }) => {
    await loginAdmin(page.request);
    await page.goto("/admin/forfaits");
    const section = page.getByRole("region", { name: "Invitations à Premium" });
    await expect(section.getByText("Éteintes")).toBeVisible();
    await section.getByRole("switch", { name: "Invitations à Premium" }).click();
    await expect(section.getByText("Allumées.")).toBeVisible();
    await section.getByLabel("Jours entre deux").fill("5");
    await section.getByRole("button", { name: "Enregistrer" }).click();
    await expect(section.getByText("Enregistré")).toBeVisible();
    expect((await (await page.request.get("/api/admin/prompts")).json()).gapDays).toBe(5);
    await expect(section.getByRole("row")).toHaveCount(8);
    await expectNoOverflow(page);
  });
});
