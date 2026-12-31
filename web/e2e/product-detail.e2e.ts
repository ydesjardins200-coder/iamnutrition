import { expect, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin } from "./helpers";
import type { AdminShop } from "../src/lib/api";

test("fiche mobile : étiquette, portion, prix absent et panier", async ({ page }) => {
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
  } finally {
    expect((await api.put(url,{data:product.sheet})).ok()).toBeTruthy();
  }
});
