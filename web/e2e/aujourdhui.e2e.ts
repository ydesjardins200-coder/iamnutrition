import { expect, test, type Page } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

const TZ = "America/Toronto";
/** Today's date in Toronto (the browser under test lives there, whatever the machine running the tests). */
const torontoToday = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const shift = (ymd: string, days: number) => { const t = new Date(`${ymd}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + days); return t.toISOString().slice(0, 10); };
/** The instant when Toronto's clocks show that hour on that day (standard or daylight time). */
function at(ymd: string, hour: number, min = 0) {
  const hh = String(hour).padStart(2, "0"), mm = String(min).padStart(2, "0");
  for (const offset of ["-05:00", "-04:00"]) {
    const d = new Date(`${ymd}T${hh}:${mm}:00${offset}`);
    if (Number(new Intl.DateTimeFormat("en-CA", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(d)) === hour) return d;
  }
  throw new Error(`No Toronto time for ${ymd} ${hh}:${mm}`);
}
const meals = (page: Page) => page.getByRole("region", { name: "Repas" }).getByRole("listitem");

test("aujourd'hui suit l'heure : le soir, on part du souper, et un repas passé n'est jamais « le prochain »", async ({ page }) => {
  await member(page.request, "heure");
  const today = torontoToday();

  // First visit of the day at 19 h 30: supper, not breakfast.
  await page.clock.install({ time: at(today, 19, 30) });
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bonsoir, Julie.");
  await expect(page.getByText("Note ton souper, on s'occupe du reste.")).toBeVisible();
  await expect(page.getByText(/Commence par ton déjeuner/)).toHaveCount(0);
  await expect(meals(page).filter({ hasText: "À venir" })).toHaveCount(1);
  await expect(meals(page).filter({ hasText: "À venir" })).toContainText("Souper");
  // The supper card must fit without horizontal scrolling.
  await expect.poll(async () => {
    const box = await meals(page).filter({ hasText: "À venir" }).boundingBox();
    return !!box && box.x >= 0 && box.x + box.width <= (page.viewportSize()?.width ?? 0);
  }).toBe(true);
  await expectNoOverflow(page);

  // Supper logged: nothing is "next" any more; the page asks for the meals of earlier in the day.
  const food = (await (await page.request.get("/api/foods?q=poitrine%20poulet&take=1")).json())[0];
  expect((await page.request.post("/api/journal", { data: { date: today, meal: "Dinner", foodId: food.id, quantity: 150 } })).ok()).toBeTruthy();
  await page.reload();
  const badge = page.getByRole("dialog", { name: "Premier pas!" });
  await expect(badge).toBeVisible();
  await badge.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByText("Pour un bilan juste, note aussi ton déjeuner et ton dîner.")).toBeVisible();
  await expect(page.getByText(/Prochain repas/)).toHaveCount(0);
  await expect(meals(page).filter({ hasText: "À venir" })).toHaveCount(0);
});

test("aujourd'hui, le matin : on part du déjeuner, comme avant", async ({ page }) => {
  await member(page.request, "matin");
  await page.clock.install({ time: at(torontoToday(), 8) });
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bon matin, Julie.");
  await expect(page.getByText("Commence par ton déjeuner, on s'occupe du reste.")).toBeVisible();
  await expect(meals(page).filter({ hasText: "À venir" })).toContainText("Déjeuner");
});

test("« Ta semaine est prête » ne s'affiche que si la semaine a quelque chose à montrer", async ({ page }) => {
  await member(page.request, "story");
  // A Monday morning (the story card shows from Sunday evening to Tuesday): the last Monday, today included.
  const today = torontoToday();
  const monday = shift(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  await page.clock.install({ time: at(monday, 9) });

  // Nothing logged last week: no card promising a story.
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Julie.");
  await expect(page.getByRole("region", { name: "Défi protéines" })).toBeVisible(); // the page has finished loading
  await expect(page.getByText("Ta semaine est prête")).toHaveCount(0);

  // One food on the Sunday of that week: the card is back and leads to the story.
  const sunday = shift(monday, -1);
  const food = (await (await page.request.get("/api/foods?q=poitrine%20poulet&take=1")).json())[0];
  expect((await page.request.post("/api/journal", { data: { date: sunday, meal: "Dinner", foodId: food.id, quantity: 150 } })).ok()).toBeTruthy();
  await page.reload();
  const dialog = page.getByRole("dialog");
  if (await dialog.getByRole("button", { name: "Continuer" }).isVisible().catch(() => false)) await dialog.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("link", { name: /Ta semaine est prête/ })).toBeVisible();
  await expectNoOverflow(page);
});

test("le résumé conserve le journal si l’entraînement est indisponible", async ({page}) => {
  await member(page.request, "resume");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/training/day/**", route => route.fulfill({ status: 503, json: {} }));
  await page.goto("/app");
  const summary = page.getByRole("region", { name: "Calories, macronutriments et activité" });
  await expect(summary).toContainText("Indisponible");
  await expect(summary.getByRole("link", { name: "Journal alimentaire" })).toHaveAttribute("href", "/app/journal");
  await expect(page.getByRole("link", { name: "Ouvrir mes entraînements" })).toBeVisible();
  await expectNoOverflow(page);
});

test("historique du membre : sélection datée et retour à aujourd’hui", async ({page}) => {
  await member(page.request, "historique");
  await page.route("**/api/first-week?*", route => route.fulfill({status:204}));
  await page.goto("/app");
  const card = page.getByRole("region", {name:"Mes 7 derniers jours"});
  const days = card.getByRole("button");
  await expect(days).toHaveCount(7);
  const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"));
  await days.nth(2).click();
  const journal = card.getByRole("link", {name:"Journal du jour"});
  await expect(journal).toHaveAttribute("href", "/app/journal?date=" + shift(today,-4));
  await days.last().click();
  await expect(journal).toHaveAttribute("href", "/app/journal?date=" + today);
  await expectNoOverflow(page);
});
