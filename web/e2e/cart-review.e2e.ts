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

test("petit écran : total et caisse restent visibles pendant le défilement", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 553 });
  const products = Array.from({ length: 9 }, (_, i) => ({
    id: "test-" + i, name: "Article " + i, brand: "XPN", priceCents: 3000, format: "300 g", imageUrl: null,
  }));
  await page.route("**/api/shop/catalog", r => r.fulfill({ json: { products, shippingCents: 800, freeShippingFromCents: 6000, maxQty: 5 } }));
  await page.goto("/boutique");
  await page.getByRole("button", { name: "Ajouter Article 0 au panier" }).click();
  const cart = page.getByRole("dialog", { name: "Nos suppléments" });
  const pay = cart.getByRole("button", { name: "Passer à la caisse" });
  await expect(cart.getByRole("listitem")).toHaveCount(9);
  await expect(pay).toBeEnabled();
  for (const fraction of [0, 0.5, 1]) {
    const top = await cart.evaluate((el, ratio) => {
      el.scrollTop = ratio * (el.scrollHeight - el.clientHeight);
      return el.scrollTop;
    }, fraction);
    if (fraction) expect(top).toBeGreaterThan(0);
    await expect(cart.getByText("Total avant taxes")).toBeInViewport({ ratio: 1 });
    await expect(cart.getByText(/38,00/)).toBeInViewport({ ratio: 1 });
    await expect(pay).toBeInViewport({ ratio: 1 });
  }
  await expectNoOverflow(page);
});

test("retour depuis la caisse : le panier restauré permet de modifier puis de repartir", async ({ page }) => {
  const products = [{ id:"creatine", name:"Créatine", brand:"XPN", priceCents:3000, format:"300 g", imageUrl:null }];
  await page.route("**/api/shop/catalog", r => r.fulfill({ json: { products, shippingCents: 800, freeShippingFromCents: 6000, maxQty: 5 } }));
  await page.route("**/api/billing/config", r => r.fulfill({ json: { publishableKey: "pk_test_e2e", testMode: true } }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/boutique");
  await expect(page.locator("#produits article")).toHaveCount(1);
  await page.getByRole("button", { name: "Ajouter Créatine au panier" }).click();
  const cart = page.getByRole("dialog", { name: "Nos suppléments" });
  const pay = cart.getByRole("button", { name: "Passer à la caisse" });
  // Playwright normally disables BFCache. Keep this exact document alive after the
  // real checkout handoff writes the order, then deliver the browser's restore event.
  await page.evaluate(() => {
    const navigation = Reflect.get(window, "navigation") as EventTarget;
    navigation.addEventListener("navigate", e => {
      const destination = (e as Event & { destination: { url: string } }).destination;
      if (new URL(destination.url).pathname === "/boutique/caisse") e.preventDefault();
    });
  });
  const leave = async (quantity: number) => {
    await expect(pay).toBeInViewport({ ratio: 1 });
    await pay.click();
    await expect(cart.getByRole("button", { name: /Ouverture du paiement/ })).toBeDisabled();
    await expect.poll(() => page.evaluate(() => {
      const order = sessionStorage.getItem("iam_caisse_v1");
      return order && JSON.parse(order).items[0].qty;
    })).toBe(quantity);
  };
  await leave(1);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
  await expect(pay).toBeEnabled();
  await cart.getByRole("button", { name: "Augmenter Créatine" }).click();
  await expect(cart.getByText("2 articles dans ton panier")).toBeVisible();
  await leave(2);
});
