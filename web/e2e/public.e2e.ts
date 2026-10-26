import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./helpers";

test.describe("Site public", () => {
  for (const path of ["/", "/fonctionnalites", "/tarifs", "/professionnels", "/calculateur", "/connexion", "/inscription"]) {
    test(`${path} s'affiche sans débordement`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBeLessThan(400);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoOverflow(page);
    });
  }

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
