import { expect, type APIRequestContext, type Page } from "@playwright/test";

const KEY = process.env.STRIPE_SANDBOX_KEY ?? "";
if (!/^(sk|rk)_test_/.test(KEY)) throw new Error("A Stripe test key is needed. Nothing was sent.");

/** Stripe's own word on what happened: asked directly, not through our API. */
export async function stripe<T = Record<string, unknown>>(method: "GET" | "POST" | "DELETE", path: string, form: Record<string, string> = {}): Promise<T> {
  const body = new URLSearchParams(form).toString();
  const r = await fetch(`https://api.stripe.com/v1/${path}${method === "GET" && body ? `?${body}` : ""}`, {
    method, headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/x-www-form-urlencoded" }, ...(method === "POST" ? { body } : {}),
  });
  const json = await r.json();
  if (!r.ok) throw new Error(`Stripe ${method} ${path.split("/")[0]}: ${json.error?.code ?? r.status} ${json.error?.message ?? ""}`);
  return json as T;
}
export interface Charge { id: string; amount: number; amount_refunded: number; status: string; paid: boolean }
export const chargesOf = async (customer: string) => (await stripe<{ data: Charge[] }>("GET", "charges", { customer, limit: "20" })).data;

/** Gives back what is left of a payment, so that the test-mode sales figures come back to zero. */
export async function refundAll(charge: Charge) {
  if (charge.paid && charge.amount > charge.amount_refunded) await stripe("POST", "refunds", { charge: charge.id });
}

/** Types a card in Stripe's fields, like a customer. */
export async function typeCard(page: Page, number: string) {
  const f = page.getByTestId("paiement-stripe").frameLocator("iframe").first();
  const card = f.locator('[name="number"]');
  const tab = f.locator('[data-value="card"], #card-tab');
  await expect(card.or(tab).first()).toBeVisible({ timeout: 60_000 });
  if (!(await card.isVisible())) await tab.first().click();
  await card.fill(number);
  await f.locator('[name="expiry"]').fill("12 / 34");
  await f.locator('[name="cvc"]').fill("123");
  const country = f.locator('select[name="country"]');
  if (await country.isVisible().catch(() => false)) await country.selectOption("CA");
  const postal = f.locator('[name="postalCode"]');
  if (await postal.isVisible().catch(() => false)) await postal.fill("J2G 1A1");
}

/** Types a delivery address. Stripe shows one search line first on some screens: then the full form is asked for. */
export async function typeAddress(page: Page, name: string) {
  const f = page.getByTestId("adresse-stripe").frameLocator("iframe").first();
  await expect(f.locator('[name="name"]')).toBeVisible({ timeout: 60_000 });
  await f.locator('[name="name"]').fill(name);
  const line = f.locator('[name="addressLine1"]');
  await line.fill("100 rue Principale");
  const city = f.locator('[name="locality"]');
  if (!(await city.isVisible().catch(() => false))) await f.getByText(/manuellement/i).first().click();
  await expect(city).toBeVisible();
  await line.fill("100 rue Principale");
  await city.fill("Granby");
  await f.locator('select[name="administrativeArea"]').selectOption("QC");
  await f.locator('[name="postalCode"]').fill("J2G 2T8");
}

/** The amount on the Pay button, in cents. */
export async function amountToPay(page: Page) {
  const text = await page.getByRole("button", { name: /^Payer/ }).innerText();
  return Math.round(Number(text.replace(/[^\d,]/g, "").replace(",", ".")) * 100);
}

export interface Ledger { collectedCents: number; refundedCents: number; purchases: number; failed: number }
export async function ledger(admin: APIRequestContext) {
  const r = await admin.get("/api/admin/commerce?days=7");
  expect(r.ok()).toBeTruthy();
  return await r.json() as { premium: Ledger; shop: Ledger };
}
