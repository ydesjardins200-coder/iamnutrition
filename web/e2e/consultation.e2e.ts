import { expect, test } from "@playwright/test";
import { expectNoOverflow, makePremium, member } from "./helpers";

test("consultation : le membre montre son bilan depuis le plan partagé, sans rien envoyer au pro", async ({ page }) => {
  const email = await member(page.request, "consultation");
  makePremium(email);
  // A real plan of this member stands for the one a pro would share: same shape, no pro account needed.
  const plan = await (await page.request.post("/api/meal-plans", { data: { name: "Semaine équilibrée", kind: "Weekly" } })).json();
  await page.route("**/api/shared/plans", (r) => r.fulfill({ json: [{ id: plan.id, name: plan.name, kind: plan.kind, proName: "Marie Roy", updatedAt: new Date().toISOString() }] }));
  await page.route(`**/api/shared/plans/${plan.id}`, (r) => r.fulfill({ json: plan }));
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
  const walk = (await (await page.request.get("/api/training/exercises?q=marche&kind=Cardio")).json())[0];
  expect((await page.request.post("/api/training/entries", { data: { date: today, exerciseId: walk.id, minutes: 30 } })).ok()).toBeTruthy();

  const sent: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET" && r.url().includes("/api/")) sent.push(r.url()); });
  await page.goto("/app/plans/partage");
  const card = page.getByRole("region", { name: "Préparer ma consultation" });
  await card.getByRole("button", { name: "Voir mes 7 derniers jours" }).click();
  await expect(card.getByText("Jours avec exercices notés · 1/7 (30 min)")).toBeVisible();
  // Dates as people read them, not 2026-12-29.
  await expect(card.getByText(/^Du \d/)).not.toContainText(/\d{4}-\d{2}/);
  await expectNoOverflow(page);
  expect(sent).toEqual([]);
});
