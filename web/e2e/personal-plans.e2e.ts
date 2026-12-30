import { expect, test } from "@playwright/test";
import { expectNoOverflow, makePremium, member } from "./helpers";

for (const sport of [false, true]) {
  test(`mes plans ${sport ? "sport" : "nutrition"} : renommer, échec et nouvelle tentative`, async ({ page }) => {
    makePremium(await member(page.request, sport ? "manage-sport" : "manage-food"));
    const path = sport ? "/api/training/plans" : "/api/meal-plans";
    for (const name of ["Mon premier plan", "Plan à trier"]) {
      const r = await page.request.post(path, { data: sport ? { name } : { name, kind: "Weekly" } });
      expect(r.ok()).toBeTruthy();
    }
    await page.goto(sport ? "/app/entrainement?vue=plans" : "/app/plans");
    await expect(page.getByText("2 / 10 plans")).toBeVisible();
    await page.getByRole("button", { name: "Brouillons", exact: true }).click();
    await page.getByRole("button", { name: "Actions pour Plan à trier" }).click();
    const d = page.getByRole("dialog");
    await d.getByRole("button", { name: "Renommer" }).click();
    await d.getByRole("textbox").fill("Plan renommé");
    await d.getByRole("button", { name: "Enregistrer" }).click();
    await page.getByRole("button", { name: "Actions pour Plan renommé" }).click();
    await d.getByRole("button", { name: "Supprimer", exact: true }).click();
    await page.route("**" + path + "/*", r => r.fulfill({ status: 409, json: {} }), { times: 1 });
    await d.getByText("Confirmer la suppression").click();
    await expect(d.getByRole("alert")).toBeVisible();
    await expect(page.getByText("2 / 10 plans")).toBeVisible();
    await d.getByText("Confirmer la suppression").click();
    await expect(page.getByText("1 / 10 plans")).toBeVisible();
    expect(await (await page.request.get(path)).json()).toHaveLength(1);
    await expectNoOverflow(page);
  });
}
