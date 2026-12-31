import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./helpers";

test("panier : seuil de livraison, retrait, annulation et prix manquant", async ({ page }) => {
  await page.setViewportSize({width:390,height:844});
  const products = [
    {id:"greens",name:"Greens",brand:"I AM NUTRITION",priceCents:null,format:null,imageUrl:null},
    {id:"creatine",name:"Créatine",brand:"XPN",priceCents:3000,format:"300 g",imageUrl:null},
  ];
  await page.route("**/api/shop/catalog", r => r.fulfill({json:{products,shippingCents:800,freeShippingFromCents:6000,maxQty:5}}));
  await page.goto("/boutique");
  await expect(page.locator("#produits article")).toHaveCount(2);
  await page.getByRole("button",{name:"Ajouter Créatine au panier",exact:true}).click();
  const cart = page.getByRole("dialog",{name:"Nos suppléments"});
  await expect(cart.getByRole("listitem").first()).toContainText("Créatine");
  await expect(cart.getByText(/Plus que 30,00/)).toBeVisible();
  await expect(cart.getByText(/38,00/)).toBeVisible();
  await cart.getByRole("button",{name:"Augmenter Créatine"}).click();
  await expect(cart.getByText("Livraison gratuite obtenue")).toBeVisible();
  await expect(cart.getByText(/2 × 30,00/)).toBeVisible();
  await cart.getByRole("button",{name:"Diminuer Créatine"}).click();
  await cart.getByRole("button",{name:"Retirer Créatine"}).click();
  const pay = cart.getByRole("button",{name:"Passer à la caisse"});
  await expect(pay).toBeDisabled();
  await cart.getByRole("button",{name:"Annuler",exact:true}).click();
  await expect(pay).toBeEnabled();
  await cart.getByRole("button",{name:"Ajouter Greens au panier"}).click();
  await expect(pay).toBeDisabled();
  await expect(cart.getByText(/Prix à venir pour Greens/)).toBeVisible();
  await expectNoOverflow(page);
  await page.setViewportSize({width:360,height:600});
  await expectNoOverflow(page);
});
