import { expect, request as pwRequest, test } from "@playwright/test";
import { PASSWORD, loginAdmin, sql, uniqueEmail } from "./helpers";

test("portail pro : client, plan et page d'impression", async ({ page, baseURL }) => {
  const email = uniqueEmail("pro");
  expect((await page.request.post("/api/auth/register", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
  sql(`update "AspNetUsers" set "EmailConfirmed" = true where "Email" = '${email}'`); // roles only go to confirmed emails
  const admin = await pwRequest.newContext({ baseURL });
  await loginAdmin(admin);
  expect((await admin.post(`/api/admin/users/${email}/roles`, { data: { role: "pro" } })).ok()).toBeTruthy();
  await admin.dispose();
  expect((await page.request.post("/api/auth/login?useCookies=true", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();

  const client = await (await page.request.post("/api/pro/clients", {
    data: { firstName: "Léa", lastName: "Roy", birthDate: "1991-03-03", sex: "F", heightCm: 165, weightKg: 62, activityLevel: "Active", goal: "Maintain" },
  })).json();
  await page.goto("/pro");
  await expect(page.getByRole("link", { name: /Léa Roy/ })).toBeVisible();
  await page.getByRole("link", { name: /Léa Roy/ }).click();
  await expect(page.getByRole("heading", { name: /Léa/ })).toBeVisible();

  const plan = await (await page.request.post(`/api/pro/clients/${client.id}/meal-plans`, { data: { kind: "Weekly", name: "Semaine de Léa" } })).json();
  await page.goto(`/pro/clients/${client.id}?onglet=plans`);
  await expect(page.getByText("Semaine de Léa").first()).toBeVisible();
  await page.goto(`/pro/clients/${client.id}/plans/${plan.id}/imprimer`);
  await expect(page.getByText("Semaine de Léa").first()).toBeVisible();
});

test("admin : liste des plans types et demandes d'accès", async ({ page }) => {
  await loginAdmin(page.request);
  await page.goto("/pro/modeles");
  await expect(page.getByRole("heading", { name: "Plans types" })).toBeVisible();
  await page.goto("/pro/demandes");
  await expect(page.getByRole("heading", { name: "Demandes d'accès" })).toBeVisible();
});
