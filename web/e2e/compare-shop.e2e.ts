import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./helpers";

test("boutique : comparer entre collections et ajouter seulement le produit choisi", async ({ page }) => {
  const products = [
    {id:"greens",name:"Greens",brand:"I AM NUTRITION",format:null,priceCents:null,imageUrl:null},
    {id:"creatine",name:"Créatine",brand:"XPN",format:"300 g",priceCents:2999,imageUrl:null,hasSheet:true},
    {id:"autre",name:"Autre produit",brand:"XPN",format:null,priceCents:2000,imageUrl:null},
  ];
  await page.route("**/api/shop/catalog", r => r.fulfill({json:{products,shippingCents:0,freeShippingFromCents:null,maxQty:5}}));
  await page.goto("/boutique");
  const paths = page.getByRole("group",{ name:"Explorer la boutique" });
  await expect(page.getByText("Autre produit",{exact:true})).toBeVisible();
  await paths.getByRole("button",{name:"Nutrition",exact:true}).click();
  await expect(page.locator("#produits article")).toHaveCount(1);
  await page.getByRole("button",{name:"Comparer Greens"}).click();
  await paths.getByRole("button",{name:"Entraînement"}).click();
  await page.getByRole("button",{name:"Comparer Créatine"}).click();
  const open = page.getByRole("button",{name:"Comparer",exact:true});
  await open.click();
  const dialog = page.getByRole("dialog",{name:"Comparer les produits"});
  await expect(dialog.getByText("Prix à venir")).toBeVisible();
  await expect(dialog.getByText("300 g")).toBeVisible();
  await expect(dialog.getByText(/29,99/)).toBeVisible();
  await expect(dialog.getByRole("button",{name:/Ajouter Greens/})).toBeDisabled();
  await expect(dialog.getByRole("link")).toHaveAttribute("href","/boutique/creatine");
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expectNoOverflow(page);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await open.click();
  await dialog.getByRole("button",{name:/Ajouter Créatine/}).click();
  await expect(page.getByRole("dialog").getByRole("listitem").filter({hasText:"Créatine"})).toBeVisible();
});
