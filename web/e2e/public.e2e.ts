import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./helpers";

test.describe("Site public", () => {
  for (const path of ["/", "/fonctionnalites", "/tarifs", "/professionnels", "/boutique", "/calculateur", "/connexion", "/inscription"]) {
    test(`${path} s'affiche sans débordement`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBeLessThan(400);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoOverflow(page);
    });
  }

  test("accueil : menu flottant, 4 boîtes, journée, forfaits", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Un seul plan.");
    // Floating menu: the links fold behind the round button, Escape closes it.
    await page.getByRole("button", { name: "Ouvrir le menu" }).click();
    await expect(page.locator("#menu-site").getByRole("link", { name: "Tarifs" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#menu-site")).toHaveCount(0);
    // The fourth box is the free start.
    await expect(page.getByRole("link", { name: /Commence gratuitement/ }).first()).toHaveAttribute("href", "/inscription");
    // The day: one card at a time on a phone, picked with the time tabs.
    await page.getByRole("group", { name: "Moments de la journée" }).getByRole("button", { name: "17 h" }).click();
    await expect(page.getByText(/J'ai marché 30 min/)).toBeVisible();
    await expect(page.getByText(/copie du repas d'hier/)).toBeHidden();
    // Plans: the Premium price follows the period.
    await page.getByRole("group", { name: "Durée de l'abonnement" }).getByRole("button", { name: "12 mois" }).click();
    await expect(page.getByText("Facturé 79,99 $ tous les 12 mois")).toBeVisible();
    await expectNoOverflow(page);
  });

  test("boutique : filtre par marque, ajout au panier, quantité", async ({ page }) => {
    await page.goto("/boutique");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Nos suppléments");
    // The brand chips come from the products; the count follows.
    const filters = page.getByRole("group", { name: "Filtrer par marque" });
    await filters.getByRole("button", { name: "XPN" }).click();
    await expect(filters.getByText(/^\d+ produits?$/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Créatine" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "GREENS" })).toHaveCount(0);
    // Adding opens the cart; back on the card, the button became a quantity control.
    await page.getByRole("button", { name: "Ajouter Créatine au panier" }).click();
    const cart = page.getByRole("dialog");
    await expect(cart.getByText("Créatine")).toBeVisible();
    await page.keyboard.press("Escape");
    const qty = page.getByRole("group", { name: "Quantité de Créatine" });
    await qty.getByRole("button", { name: "Ajouter un Créatine" }).click();
    await expect(qty).toContainText("2");
    await qty.getByRole("button", { name: "Retirer un Créatine" }).click();
    await qty.getByRole("button", { name: "Retirer un Créatine" }).click();
    await expect(page.getByRole("button", { name: "Ajouter Créatine au panier" })).toBeVisible();
    await expectNoOverflow(page);
  });

  test("l'espace membre exige une connexion", async ({ page }) => {
    await page.goto("/app/journal");
    await expect(page).toHaveURL(/\/connexion\?suivant=%2Fapp%2Fjournal/);
  });

  test("en-têtes de sécurité", async ({ request }) => {
    const res = await request.get("/");
    const csp = res.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["permissions-policy"]).toContain("camera=(self)");
    const api = await request.get("/api/meta/activity-levels");
    expect(api.headers()["cache-control"]).toContain("no-store");
    // With the shared secret set on both sides, the API sees the visitor and not the relay.
    if (process.env.IAM_PROXY_SECRET) expect((await (await request.get("/api/meta/rate-key")).json()).via).toBe("proxy");
  });

  test("le manifeste et le service worker sont servis", async ({ request }) => {
    const m = await (await request.get("/manifest.webmanifest")).json();
    expect(m.start_url).toBe("/app");
    expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBeTruthy();
    expect((await request.get("/sw.js")).ok()).toBeTruthy();
    expect((await request.get("/hors-ligne")).ok()).toBeTruthy();
  });
});
