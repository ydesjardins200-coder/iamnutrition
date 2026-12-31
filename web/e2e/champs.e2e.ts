import { expect, test, type Page } from "@playwright/test";
import { expectNoOverflow, loginAdmin, makePremium, member } from "./helpers";

/** Safari on iPhone zooms in when a field under 16 px takes the focus. Returns the fields below that floor. */
const smallFields = (page: Page) => page.evaluate(() =>
  [...document.querySelectorAll<HTMLElement>("input, select, textarea")]
    .filter((e) => !["checkbox", "radio", "range", "file", "hidden"].includes(e.getAttribute("type") ?? "") && e.getClientRects().length > 0)
    .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
    .map((e) => `${location.pathname} ${e.tagName} ${e.getAttribute("aria-label") ?? e.getAttribute("placeholder") ?? e.closest("label")?.textContent?.slice(0, 40) ?? ""} ${getComputedStyle(e).fontSize}`));

async function check(page: Page, paths: string[]) {
  for (const path of paths) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await smallFields(page)).toEqual([]);
    await expectNoOverflow(page);
  }
}

test("champs du site public : 16 px au moins, l'iPhone ne zoome pas", async ({ page }) => {
  await check(page, ["/", "/calculateur", "/nutrition", "/exercice", "/objectifs", "/boutique", "/professionnels", "/inscription", "/connexion", "/mot-de-passe-oublie"]);
  await page.goto("/nutrition");
  await expect(page.getByPlaceholder("Essaie « poulet »")).toHaveCSS("font-size", "16px");
});

test("champs de l'app : 16 px au moins, du profil à la recherche d'aliments", async ({ page }) => {
  makePremium(await member(page.request, "champs"));
  await check(page, ["/app", "/app/profil", "/app/compte", "/app/progres", "/app/entrainement", "/app/plans", "/app/aliments", "/app/recettes", "/app/produits"]);
  await page.goto("/app/profil");
  await expect(page.locator("main input, main select").first()).toBeVisible();
  expect(await smallFields(page)).toEqual([]);
});

test("champs de l'admin : 16 px au moins", async ({ page }) => {
  await loginAdmin(page.request);
  await check(page, ["/admin/boutique", "/admin/forfaits", "/admin/membres", "/admin/coach", "/admin/temoignages", "/admin/notifications"]);
});
