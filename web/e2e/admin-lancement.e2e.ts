import { expect, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin } from "./helpers";

test("administration : la liste de lancement dit ce qui manque, et suit ce qu'on remplit", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAdmin(page.request);
  const before = (await (await page.request.get("/api/admin/shop")).json()).products.find((p: { id: string }) => p.id === "synermag");
  await page.goto("/admin/boutique");
  const list = page.locator("details", { has: page.getByRole("heading", { name: "Prêt pour le lancement" }) });
  await expect(list).toContainText(/\d+ à compléter/);
  await list.locator("summary").click();
  await expect(list.getByText("Stripe en mode réel")).toBeVisible();
  await expect(list.getByText("Politique de remboursement")).toBeVisible();
  const row = list.getByRole("listitem").filter({ hasText: "Synermag" });
  await expect(row).toContainText("format");
  await expect(list.getByText(/Sans NPN :/)).toBeVisible();
  await expectNoOverflow(page);
  const edit = (format: string | null) => page.request.put("/api/admin/shop/products/synermag", { data: { name: before.name, brand: before.brand, format, priceCents: before.priceCents, imageUrl: before.imageUrl, isActive: true } });
  try {
    expect((await edit("90 capsules")).ok()).toBeTruthy();
    await page.reload();
    await list.locator("summary").click();
    await expect(row).toContainText("Il manque");
    await expect(row).not.toContainText("format");
  } finally { await edit(before.format); }
});
