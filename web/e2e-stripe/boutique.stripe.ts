import { expect, test, type Page } from "@playwright/test";
import { loginAdmin, member, sql } from "../e2e/helpers";
import { amountToPay, chargesOf, ledger, refundAll, stripe, typeAddress, typeCard, type Charge } from "./outils";

interface Product { id: string; name: string; priceCents: number | null }

async function adminPage(browser: import("@playwright/test").Browser) {
  const admin = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  await loginAdmin(admin.request);
  // Invented prices, only allowed with a Stripe test key.
  expect((await admin.request.put("/api/admin/shop/trial-prices", { data: { on: true } })).ok()).toBeTruthy();
  return admin;
}
const products = async (page: Page) => ((await (await page.request.get("/api/shop/catalog")).json()).products as Product[]).filter((p) => p.priceCents);

test("visiteur : commande payée sans compte, reçue dans Admin, marquée expédiée", async ({ page, browser }) => {
  const admin = await adminPage(browser);
  const before = await ledger(admin.request);
  const buyer = `Essai Visiteur ${Date.now()}`;
  let charge: Charge | null = null;
  try {
    const [p] = await products(page);
    await page.goto("/boutique");
    await page.getByRole("button", { name: `Ajouter ${p.name} au panier`, exact: true }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Passer à la caisse" }).click();
    await expect(page).toHaveURL(/\/boutique\/caisse/);
    await expect(page.getByRole("button", { name: /^Payer/ })).toBeEnabled({ timeout: 60_000 });
    await page.getByLabel("Courriel", { exact: true }).fill("essai-caisse@example.com");
    await typeAddress(page, buyer);
    await typeCard(page, "4242424242424242");
    const cents = await amountToPay(page);
    const catalog = await (await page.request.get("/api/shop/catalog")).json();
    expect(cents).toBe(p.priceCents! + (catalog.freeShippingFromCents !== null && p.priceCents! >= catalog.freeShippingFromCents ? 0 : catalog.shippingCents));
    await page.screenshot({ path: "test-results/caisse-visiteur.png", fullPage: true });
    await page.getByRole("button", { name: /^Payer/ }).click();
    await expect(page).toHaveURL(/\/boutique\/merci/, { timeout: 90_000 });
    await expect(page.getByRole("region", { name: "Ta commande" })).toContainText(p.name);
    await page.screenshot({ path: "test-results/merci.png", fullPage: true });

    const session = await stripe<{ payment_intent: { latest_charge: Charge }; amount_total: number }>("GET", `checkout/sessions/${new URL(page.url()).searchParams.get("session_id")}`, { "expand[]": "payment_intent.latest_charge" });
    charge = session.payment_intent.latest_charge;
    expect([session.amount_total, charge.amount, charge.paid]).toEqual([cents, cents, true]);
    await expect.poll(async () => (await ledger(admin.request)).shop.collectedCents - before.shop.collectedCents, { timeout: 60_000 }).toBeGreaterThan(0);

    await admin.goto("/admin/commandes");
    const order = admin.getByRole("listitem").filter({ hasText: buyer });
    await expect(order).toContainText("Granby");
    await expect(order).toContainText(p.name);
    await order.getByRole("button", { name: "Marquer expédiée" }).click();
    await expect(admin.getByRole("region", { name: "Expédiées" }).getByRole("listitem").filter({ hasText: buyer })).toBeVisible();
  } finally {
    if (charge) await refundAll(charge);
  }
});

test("membre : première commande, suivi, puis achat rapide payé une seule fois et refusé sans commande", async ({ page, browser }) => {
  const admin = await adminPage(browser);
  const before = await ledger(admin.request);
  const email = await member(page.request, "caisse-boutique");
  const buyer = `Essai Membre ${Date.now()}`;
  let customer = "";
  try {
    const [p] = await products(page);
    await test.step("première commande, à la caisse", async () => {
      await page.goto("/app/produits");
      await page.getByRole("button", { name: `Acheter ${p.name}`, exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Passer à la caisse" }).click();
      await expect(page).toHaveURL(/\/app\/produits\/caisse/);
      await expect(page.getByRole("button", { name: /^Payer/ })).toBeEnabled({ timeout: 60_000 });
      await expect(page.locator("main")).toContainText(email);
      await typeAddress(page, buyer);
      await typeCard(page, "4242424242424242");
      await page.getByRole("button", { name: /^Payer/ }).click();
      await expect(page).toHaveURL(/\/app\/produits(\?|$)/, { timeout: 90_000 });
      await expect(page.getByText("Merci pour ta commande! Elle est dans Mes commandes.")).toBeVisible();
    });
    customer = sql(`select s."StripeCustomerId" from "Subscriptions" s join "AspNetUsers" u on u."Id" = s."UserId" where u."Email" = '${email}'`);
    const first = (await chargesOf(customer)).filter((c) => c.paid);
    expect(first).toHaveLength(1);

    await test.step("Mes commandes suit l'expédition", async () => {
      await page.goto("/app/produits/commandes");
      await expect(page.getByText("En préparation")).toHaveCount(1);
      await admin.goto("/admin/commandes");
      await admin.getByRole("listitem").filter({ hasText: buyer }).getByRole("button", { name: "Marquer expédiée" }).click();
      await expect(admin.getByRole("region", { name: "Expédiées" }).getByRole("listitem").filter({ hasText: buyer })).toBeVisible();
      await page.reload();
      await expect(page.getByText(/Expédiée le/)).toHaveCount(1);
    });

    await test.step("achat rapide : le montant est montré, un double appui ne paie qu'une fois", async () => {
      await page.goto("/app/produits");
      const asked: string[] = [];
      page.on("request", (r) => { if (r.url().endsWith("/shop/quick/buy")) asked.push(r.postData()!); });
      await page.getByRole("button", { name: `Acheter ${p.name}`, exact: true }).click();
      const box = page.getByRole("dialog");
      await expect(box).toContainText("se terminant par 4242");
      await expect(box).toContainText("100 rue Principale");
      const confirm = box.getByRole("button", { name: /^Confirmer et payer/ });
      await expect(confirm).toContainText((first[0].amount / 100).toFixed(2).replace(".", ","));
      await confirm.click();
      await expect(box.getByText("Merci pour ta commande!")).toBeVisible({ timeout: 60_000 });
      await page.screenshot({ path: "test-results/achat-rapide.png" });
      // The same request again, as a double tap or a bad network would send it.
      expect(asked).toHaveLength(1);
      expect((await page.request.post("/api/shop/quick/buy", { data: JSON.parse(asked[0]) })).ok()).toBeTruthy();
      expect((await chargesOf(customer)).filter((c) => c.paid)).toHaveLength(2);
    });

    await test.step("achat rapide refusé : le membre le sait, aucune commande", async () => {
      const bad = await stripe<{ id: string }>("POST", "payment_methods/pm_card_chargeCustomerFail/attach", { customer });
      await stripe("POST", `customers/${customer}`, { "invoice_settings[default_payment_method]": bad.id });
      await page.goto("/app/produits");
      await page.getByRole("button", { name: `Acheter ${p.name}`, exact: true }).click();
      const box = page.getByRole("dialog");
      await box.getByRole("button", { name: /^Confirmer et payer/ }).click();
      await expect(box.getByRole("alert")).toBeVisible({ timeout: 60_000 });
      console.log("REFUS :", await box.getByRole("alert").innerText());
      expect((await chargesOf(customer)).filter((c) => c.paid)).toHaveLength(2);
      await page.goto("/app/produits/commandes");
      await expect(page.getByText("Payée", { exact: true })).toHaveCount(2);
    });

    await test.step("le registre compte les deux commandes, puis leur remboursement", async () => {
      const paid = (await chargesOf(customer)).filter((c) => c.paid);
      await expect.poll(async () => (await ledger(admin.request)).shop.purchases - before.shop.purchases, { timeout: 60_000 }).toBe(2);
      const collected = (await ledger(admin.request)).shop.collectedCents - before.shop.collectedCents;
      expect(collected).toBe(paid.reduce((s, c) => s + c.amount, 0));
      for (const c of paid) await refundAll(c);
      await expect.poll(async () => (await ledger(admin.request)).shop.refundedCents - before.shop.refundedCents, { timeout: 90_000 }).toBeGreaterThanOrEqual(collected);
    });
  } finally {
    if (customer) {
      for (const c of await chargesOf(customer)) await refundAll(c);
      await stripe("DELETE", `customers/${customer}`);
    }
  }
});
