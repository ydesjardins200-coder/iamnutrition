import { execFileSync } from "node:child_process";
import { expect, type APIRequestContext, type Page } from "@playwright/test";

/** Postgres of the API under test (psql must be installed). */
const PG = process.env.E2E_PG ?? "postgresql://postgres:dev@localhost:5432/iam";
export const ADMIN = { email: process.env.E2E_ADMIN_EMAIL ?? "admin@local.test", password: process.env.E2E_ADMIN_PASSWORD ?? "AdminPass123" };
export const PASSWORD = "Password123";

export function sql(query: string) {
  return execFileSync("psql", [PG, "-At", "-v", "ON_ERROR_STOP=1", "-c", query], { encoding: "utf8" }).trim();
}

export const uniqueEmail = (tag: string) => `e2e-${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@test.local`;

/** Account + complete profile through the API (the page shares the cookies). */
export async function member(request: APIRequestContext, tag: string, profile: Partial<Record<string, unknown>> = {}) {
  const email = uniqueEmail(tag);
  expect((await request.post("/api/auth/register", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
  expect((await request.post("/api/auth/login?useCookies=true", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
  const r = await request.put("/api/profile", {
    data: { firstName: "Julie", birthDate: "1990-04-04", sex: "F", heightCm: 165, weightKg: 70, activityLevel: "Active", goal: "Lose", unitSystem: "Metric", exercises: [], ...profile },
  });
  expect(r.ok()).toBeTruthy();
  return email;
}

/** Active subscription without Stripe (test database only). */
export function makePremium(email: string) {
  sql(`insert into "Subscriptions" ("Id","UserId","StripeCustomerId","Status","CurrentPeriodEnd","CancelAtPeriodEnd","UpdatedAt")
       select gen_random_uuid(), "Id", 'cus_e2e_' || substr(md5(random()::text), 1, 10), 'active', now() + interval '30 days', false, now()
       from "AspNetUsers" where "Email" = '${email.replace(/'/g, "''")}'`);
}

export async function loginAdmin(request: APIRequestContext) {
  expect((await request.post("/api/auth/login?useCookies=true", { data: ADMIN })).ok()).toBeTruthy();
}

/** No horizontal scroll at the current viewport. */
export async function expectNoOverflow(page: Page) {
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(w[0], "débordement horizontal").toBeLessThanOrEqual(w[1] + 1);
}
