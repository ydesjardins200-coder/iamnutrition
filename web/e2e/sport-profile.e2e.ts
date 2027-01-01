import { expect, test } from "@playwright/test";
import { expectNoOverflow, member, PASSWORD } from "./helpers";

test.use({ serviceWorkers: "block" });
test("profil sportif facultatif, gardé avec le compte, lieux distincts et bilan prioritaire", async ({ page, browser }) => {
  const email = await member(page.request, "sport");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app");
  const card = page.getByRole("region", { name: "Profil sportif" });
  await card.getByText("Créer mon profil sportif").click();
  const modal = page.getByRole("dialog", { name: "Ton profil sportif" });
  const choose = (name: string) => modal.getByRole("button", { name, exact: true }).click();
  await choose("À la maison");
  await choose("Haltères");
  await expectNoOverflow(page);
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await expect(modal.getByRole("button", { name: "Haltères" })).toHaveAttribute("aria-pressed","true");
  await expectNoOverflow(page);
  await choose("Au gym");
  await modal.getByRole("group", { name: "Au gym" }).getByRole("button", { name: "Machine", exact: true }).click();
  await choose("Suivant");
  await choose("Force");
  await choose("Suivant");
  await choose("Lun");
  await choose("10 min");
  await choose("Suivant");
  await choose("Yoga");
  // Only what an exercise answers to, and nothing about apps or watches.
  await choose("Boxe");
  await expect(modal.getByRole("button", { name: "Boxe", exact: true })).toHaveAttribute("aria-pressed", "true");
  await choose("Boxe");
  await expect(modal.getByText(/montre|Garmin|Strava/)).toHaveCount(0);
  await choose("Vélo");
  await expectNoOverflow(page);
  await choose("Enregistrer");
  await expect(card).toContainText("10 min");
  // Kept with the account: nothing in this browser, and there on another device.
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toMatch(/Dumbbells|yoga/);
  const phone = await browser.newContext({ baseURL: new URL(page.url()).origin, serviceWorkers: "block" });
  const second = await phone.newPage();
  expect((await second.request.post("/api/auth/login?useCookies=true", { data: { email, password: PASSWORD } })).ok()).toBeTruthy();
  await second.goto("/app/profil");
  await expect(second.getByRole("region", { name: "Profil sportif" })).toContainText("À la maison, Au gym · Débutant · 10 min");
  await phone.close();
  // Hidden on Aujourd'hui, always there in Profil.
  await card.getByRole("button", { name: "Masquer" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Habitudes" })).toBeVisible();
  await expect(card).toHaveCount(0);
  const ex = { kind: "Strength", muscle: "Legs", level: "Beginner", measure: "Reps", met: 3, instructions: null, imageUrl: null };
  await page.route("**/api/training/exercises*", r => r.fulfill({ json: [
    { ...ex, id: 1, equipment: "Dumbbells", name: "Flexion test" },
    { ...ex, id: 2, equipment: "Machine", name: "Presse test" },
  ] }));
  let caution = false;
  let checkedAt: string | null = "2026-12-01";
  await page.route("**/api/health-check", r => r.fulfill({ json: { checkedAt, exerciseCaution: caution, questions: [] } }));
  await page.goto("/app/entrainement?vue=exercices");
  const ideas = page.getByRole("region", { name: "Idées selon ton profil" });
  await expect(ideas).toContainText("Flexion test");
  await expect(ideas).not.toContainText("Presse test");
  await ideas.getByRole("button", { name: "Au gym" }).click();
  await expect(ideas).toContainText("Presse test");
  await expect(ideas).not.toContainText("Flexion test");
  await expectNoOverflow(page);
  caution = true;
  await page.reload();
  await expect(page.getByText(/Selon ton bilan de santé/)).toBeVisible();
  await expect(page.getByText("Flexion test")).toBeVisible();
  await expect(ideas).toHaveCount(0);
  caution = false;
  checkedAt = null;
  await page.reload();
  await expect(page.getByText("Flexion test")).toBeVisible();
  await expect(ideas).toHaveCount(0);
  await page.goto("/app/profil");
  await card.getByText("Modifier mon profil sportif").click();
  page.once("dialog", dialog => dialog.accept());
  await choose("Effacer mon profil sportif");
  await page.reload();
  await expect(card.getByText("Créer mon profil sportif")).toBeVisible();
});

test("profil sportif : un enregistrement refusé le dit et garde les réponses", async ({ page }) => {
  await member(page.request, "sport-panne");
  await page.goto("/app/profil");
  const card = page.getByRole("region", { name: "Profil sportif" });
  await card.getByText("Créer mon profil sportif").click();
  const modal = page.getByRole("dialog", { name: "Ton profil sportif" });
  await modal.getByRole("button", { name: "Dehors", exact: true }).click();
  for (let i = 0; i < 3; i++) await modal.getByRole("button", { name: "Suivant" }).click();
  await page.route("**/api/preferences/sport", r => r.fulfill({ status: 503, json: {} }), { times: 1 });
  await modal.getByRole("button", { name: "Enregistrer" }).click();
  await expect(modal.getByRole("alert")).toContainText("Ce n’est pas enregistré");
  await modal.getByRole("button", { name: "Enregistrer" }).click();
  await expect(modal).toHaveCount(0);
  await expect(card).toContainText("Dehors");
});

test("idées avec la vraie bibliothèque : rien d'impossible à la maison, le vélo dehors", async ({ page }) => {
  await member(page.request, "sport-vrai");
  const sport = { places: ["Home", "Outdoor"], gear: {}, level: "Advanced", goal: "Cardio", minutes: 60, days: [], interests: ["velo", "natation", "randonnee"] };
  expect((await page.request.put("/api/preferences/sport", { data: sport })).ok()).toBeTruthy();
  await page.route("**/api/health-check", r => r.fulfill({ json: { checkedAt: "2026-12-01", exerciseCaution: false, questions: [] } }));
  await page.goto("/app/entrainement?vue=exercices");
  const ideas = page.getByRole("region", { name: "Idées selon ton profil" });
  await expect(ideas).toContainText("Sans matériel");
  await expect(ideas).not.toContainText(/Vélo|Natation|Randonnée|Ski/);
  await ideas.getByRole("button", { name: "Dehors" }).click();
  await expect(ideas).toContainText("Sur un vélo");
});

test("intérêts alimentaires indépendants du sport, modifiables et effaçables", async ({ page }) => {
  await member(page.request, "topics");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/profil");
  const card = page.getByRole("region", { name: "Intérêts alimentaires" });
  const modal = page.getByRole("dialog", { name: "Dans ton assiette" });
  const choose = (name: string) => modal.getByRole("button", { name, exact: true }).click();
  await card.getByText("Choisir mes intérêts alimentaires").click();
  await choose("Végane");
  await choose("Keto");
  await choose("Repas rapides");
  await expectNoOverflow(page);
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await expectNoOverflow(page);
  await choose("Enregistrer");
  await page.reload();
  await expect(card).toContainText("Keto · Végane · Repas rapides");
  await card.getByText("Modifier mes intérêts alimentaires").click();
  await choose("Keto");
  await choose("Annuler");
  await expect(card).toContainText("Keto");
  await card.getByText("Modifier mes intérêts alimentaires").click();
  await choose("Effacer mes intérêts alimentaires");
  await page.reload();
  await expect(card.getByText("Choisir mes intérêts alimentaires")).toBeVisible();
  await expect(page.getByText("Créer mon profil sportif")).toBeVisible();
});
