import { expect, test } from "@playwright/test";
import { member, sql } from "../e2e/helpers";
import { chargesOf, refundAll, stripe, typeCard } from "./outils";

test("ordinateur, thème sombre : Premium payé au mois", async ({ page }) => {
  const email = await member(page.request, "caisse-ordi");
  await page.emulateMedia({ colorScheme: "dark" });
  let customer = "";
  try {
    await page.goto("/app/abonnement/paiement?forfait=monthly");
    const pay = page.getByRole("button", { name: /^Payer 9,99/ });
    await expect(pay).toBeEnabled({ timeout: 60_000 });
    customer = sql(`select s."StripeCustomerId" from "Subscriptions" s join "AspNetUsers" u on u."Id" = s."UserId" where u."Email" = '${email}'`);
    await typeCard(page, "4242424242424242");
    await page.screenshot({ path: "test-results/ordinateur-sombre.png", fullPage: true });
    await pay.click();
    await expect(page.getByText("Merci! Ton abonnement Premium est actif.")).toBeVisible({ timeout: 90_000 });
    expect((await chargesOf(customer)).filter((c) => c.paid).map((c) => c.amount)).toEqual([999]);
  } finally {
    if (customer) {
      for (const c of await chargesOf(customer)) await refundAll(c);
      await stripe("DELETE", `customers/${customer}`);
    }
  }
});
