import { test, expect } from "@playwright/test";
import { member, PASSWORD } from "./helpers";

test("suppression confirmée seulement : effacer les données locales du membre", async ({ page }) => {
  await member(page.request, "remove-local");
  const { id } = await (await page.request.get("/api/me")).json();
  await page.goto("/app/compte");
  await page.getByRole("button", { name: /Supprimer mon compte/ }).click();
  await page.evaluate(uid => {
    localStorage.setItem("iam.off.test", "1");
    localStorage.setItem("iam-theme", "light");
    sessionStorage.setItem("iam_onboarding_v1", JSON.stringify({ account: uid }));
  }, id);
  const password = page.getByLabel("Confirme avec ton mot de passe");
  const remove = page.getByRole("button", { name: "Supprimer définitivement" });
  await password.fill("incorrect");
  await remove.click();
  await expect(page.getByText(/Mot de passe incorrect/i)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("iam.off.test"))).toBe("1");
  await password.fill(PASSWORD);
  await remove.click();
  await expect(page).toHaveURL(/compte=supprime/);
  expect(await page.evaluate(() => [
    Object.keys(localStorage).some(k => k.startsWith("iam.off.")),
    localStorage.getItem("iam_membre"),
    sessionStorage.getItem("iam_onboarding_v1"),
    localStorage.getItem("iam-theme"),
  ])).toEqual([false, null, null, "light"]);
});
