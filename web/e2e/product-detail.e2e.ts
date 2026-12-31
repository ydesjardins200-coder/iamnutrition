import { expect, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin, member } from "./helpers";
import type { AdminShop } from "../src/lib/api";

test("fiche mobile : étiquette, portion, prix absent et panier", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const api = page.request;
  await loginAdmin(api);
  const shop: AdminShop = await (await api.get("/api/admin/shop")).json();
  const product = shop.products.find(p => p.id === "greens")!;
  const url = "/api/admin/shop/products/greens/sheet";
  const data = { ...product.sheet, on:true, description:"Exemple de fiche.\nValeur nutritive\nDonnées de test", ingredients:"Exemple d’ingrédient" };
  try {
    expect((await api.put(url,{data})).ok()).toBeTruthy();
    let priceCents: number | null = null;
    await page.route("**/api/shop/catalog", r => r.fulfill({json:{
      products:[{...product,priceCents,format:"900 g · 30 portions",hasSheet:true}],
      shippingCents:800,freeShippingFromCents:6000,maxQty:5,
    }}));
    await page.goto("/boutique/greens");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "Exemple de fiche.");
    const products = await page.locator('script[type="application/ld+json"]').evaluateAll(nodes =>
      nodes.map(node => JSON.parse(node.textContent ?? "null")).filter(data => data?.["@type"] === "Product")
    );
    expect(products).toHaveLength(1);
    expect(products[0].description).toBe("Exemple de fiche.");
    await expect(page.getByText("Données de test",{exact:true})).toBeVisible();
    await expect(page.getByText("Exemple d’ingrédient")).toBeVisible();
    const bar = page.locator(".pd-mobile");
    await expect(page.getByText("Prix à venir", {exact:true})).toBeVisible();
    await expect(page.getByText(/Tu peux garder ce produit/)).toBeVisible();
    await expect(bar.getByRole("button",{name:"Ajouter au panier"})).toBeEnabled();
    priceCents = 4500;
    await page.reload();
    await expect(page.getByText(/1,50.*par portion/)).toBeVisible();
    await expect(page.getByText(/il manquera 15,00/)).toBeVisible();
    await expectNoOverflow(page);
    await expect(bar).toBeInViewport();
    await bar.getByRole("button",{name:"Ajouter au panier"}).click();
    await expect(page.getByRole("dialog").getByRole("listitem").filter({hasText:product.name})).toBeVisible();
    const context = await browser.newContext();
    try {
      await member(context.request, "fiche-nutrition");
      const app = await context.newPage();
      await app.goto("/app/produits");
      await app.getByRole("button", { name: "Voir la fiche de " + product.name }).click();
      const sheet = app.getByRole("dialog");
      await expect(sheet.getByText("Exemple de fiche.", { exact: true })).toBeVisible();
      await expect(sheet.getByText("Données de test")).toBeHidden();
      await sheet.getByText("Valeur nutritive", { exact: true }).click();
      await expect(sheet.getByText("Données de test")).toBeVisible();
    } finally {
      await context.close();
    }
  } finally {
    expect((await api.put(url,{data:product.sheet})).ok()).toBeTruthy();
  }
});
