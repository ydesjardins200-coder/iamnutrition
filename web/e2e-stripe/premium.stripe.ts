import { expect, test } from "@playwright/test";
import { loginAdmin, member, sql } from "../e2e/helpers";
import { amountToPay, chargesOf, ledger, refundAll, stripe, typeCard } from "./outils";

interface Sub { id: string; status: string; cancel_at_period_end: boolean; cancel_at: number | null; items: { data: { price: { unit_amount: number } }[] } }

test("Premium : durée changée, carte refusée, payé une fois, 1 $ remboursé, annulé dans le portail", async ({ page, browser }) => {
  const email = await member(page.request, "caisse-premium");
  const admin = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
  await loginAdmin(admin.request);
  const before = await ledger(admin.request);
  let customer = "";
  try {
    await test.step("la durée change le montant", async () => {
      await page.goto("/app/abonnement/paiement?forfait=yearly");
      await expect(page.getByRole("button", { name: /^Payer 79,99/ })).toBeEnabled({ timeout: 60_000 });
      await page.getByRole("button", { name: /6 mois/ }).click();
      await expect(page.getByRole("button", { name: /^Payer 49,99/ })).toBeEnabled({ timeout: 60_000 });
      await page.getByRole("button", { name: /12 mois/ }).click();
      await expect(page.getByRole("button", { name: /^Payer 79,99/ })).toBeEnabled({ timeout: 60_000 });
      expect(await amountToPay(page)).toBe(7999);
    });
    customer = sql(`select s."StripeCustomerId" from "Subscriptions" s join "AspNetUsers" u on u."Id" = s."UserId" where u."Email" = '${email}'`);
    expect(customer).toMatch(/^cus_/);

    await test.step("une carte refusée le dit, et ne donne rien", async () => {
      await typeCard(page, "4000000000009995");
      await page.getByRole("button", { name: /^Payer/ }).click();
      await expect(page.locator("main").getByRole("alert").first()).toBeVisible({ timeout: 60_000 });
      console.log("REFUS :", await page.locator("main").getByRole("alert").first().innerText());
      await expect(page).toHaveURL(/paiement/);
      expect((await (await page.request.get("/api/billing/status")).json()).premium).toBe(false);
    });

    await test.step("la bonne carte, sur la même page : Premium", async () => {
      await typeCard(page, "4242424242424242");
      await page.getByRole("button", { name: /^Payer/ }).click();
      await expect(page).toHaveURL(/\/app\/abonnement\?succes=1/, { timeout: 90_000 });
      await expect(page.getByText("Merci! Ton abonnement Premium est actif.")).toBeVisible({ timeout: 60_000 });
      await expect(page.getByText(/Premium · 12 mois/)).toBeVisible();
      await page.screenshot({ path: "test-results/premium-actif.png" });
    });

    await test.step("un seul abonnement et un seul débit chez Stripe", async () => {
      const subs = (await stripe<{ data: Sub[] }>("GET", "subscriptions", { customer, status: "all" })).data;
      expect(subs.filter((s) => ["active", "trialing", "past_due"].includes(s.status))).toHaveLength(1);
      expect((await chargesOf(customer)).filter((c) => c.paid).map((c) => c.amount)).toEqual([7999]);
      // Asking to pay again is refused, on the page too.
      expect((await page.request.post("/api/billing/checkout", { data: { plan: "monthly", elements: true } })).status()).toBe(409);
      await page.goto("/app/abonnement/paiement?forfait=monthly");
      await expect(page.getByText(/déjà un abonnement actif/)).toBeVisible();
    });

    await test.step("l'admin rembourse 1 $ : Stripe, la fiche et le registre disent la même chose", async () => {
      await expect.poll(async () => (await ledger(admin.request)).premium.collectedCents - before.premium.collectedCents, { timeout: 60_000 }).toBe(7999);
      const userId = sql(`select "Id" from "AspNetUsers" where "Email" = '${email}'`);
      await admin.goto(`/admin/membres/${userId}`);
      await admin.getByRole("button", { name: "Rembourser", exact: true }).click();
      await admin.getByLabel(/Montant/).fill("1,00");
      await admin.getByLabel(/Raison/).last().fill("Essai automatique de la caisse");
      await admin.getByRole("checkbox", { name: /Terminer aussi/ }).uncheck();
      await admin.getByRole("button", { name: /^Rembourser 1,00/ }).click();
      await admin.getByRole("button", { name: /^Oui, rembourser 1,00/ }).click();
      await expect(admin.getByText(/Remboursement de 1,00.* envoyé/)).toBeVisible();
      await admin.screenshot({ path: "test-results/admin-rembourse.png", fullPage: true });
      expect((await chargesOf(customer)).find((c) => c.paid)!.amount_refunded).toBe(100);
      await expect.poll(async () => (await ledger(admin.request)).premium.refundedCents - before.premium.refundedCents, { timeout: 60_000 }).toBe(100);
      expect((await (await page.request.get("/api/billing/status")).json()).premium).toBe(true);
    });

    await test.step("annulé dans le portail de Stripe : Premium jusqu'à la date de fin", async () => {
      await page.goto("/app/abonnement");
      await page.getByRole("button", { name: "Gérer l'abonnement" }).click();
      await expect(page).toHaveURL(/billing\.stripe\.com/, { timeout: 60_000 });
      // Stripe's page, not ours: its words are printed, so that a change over there is quick to understand.
      const words = async (step: string) => {
        await page.waitForLoadState("networkidle").catch(() => {});
        console.log(`PORTAIL ${step} :`, new URL(page.url()).pathname.split("/").slice(-1)[0], (await page.locator("a, button").allInnerTexts()).map((x) => x.trim()).filter(Boolean).join(" | "));
      };
      const cancel = page.getByRole("link", { name: /Annuler/i }).or(page.getByRole("button", { name: /Annuler/i })).first();
      const plan = page.getByRole("link", { name: "I AM NUTRITION Premium" }).or(page.getByRole("button", { name: "I AM NUTRITION Premium" })).first();
      await words("accueil");
      // The first page either lists the subscription, or already shows it with its button.
      await expect(cancel.or(plan).first()).toBeVisible();
      if (!(await cancel.isVisible())) await plan.click();
      await page.waitForTimeout(5000);
      console.log("PORTAIL détail :", page.url().replace(/session\/[^/?]+/, "session/…"), "\n" + (await page.locator("body").ariaSnapshot()).split("\n").map((x) => "PORTAIL| " + x).slice(0, 90).join("\n"));
      await expect(cancel).toBeVisible();
      await words("abonnement");
      await cancel.click();
      await page.waitForTimeout(3000);
      await words("annulation");
      await page.screenshot({ path: "test-results/portail.png" });
      await page.getByRole("button", { name: /^Annuler l.abonnement|^Annuler le forfait|^Confirmer/i }).last().click();
      await expect.poll(async () => {
        const s = (await stripe<{ data: Sub[] }>("GET", "subscriptions", { customer })).data[0];
        return s?.status === "active" && (s.cancel_at_period_end || s.cancel_at !== null);
      }, { timeout: 60_000 }).toBe(true);
      await expect.poll(async () => (await (await page.request.get("/api/billing/status")).json()).cancelAtPeriodEnd, { timeout: 60_000 }).toBe(true);
      await page.goto("/app/abonnement");
      await expect(page.getByText("Se termine le")).toBeVisible();
      await expect(page.getByText(/Premium · 12 mois/)).toBeVisible();
    });
  } finally {
    if (customer) {
      for (const c of await chargesOf(customer)) await refundAll(c);
      await stripe("DELETE", `customers/${customer}`);
    }
  }
});
