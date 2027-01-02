import { expect, test } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

const TZ = "America/Toronto";
const torontoToday = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });
const shift = (ymd: string, days: number) => { const t = new Date(`${ymd}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + days); return t.toISOString().slice(0, 10); };

test("retour après une absence : un mot de bienvenue, qui s'efface dès qu'on note quelque chose", async ({ page }) => {
  await member(page.request, "retour");
  // A new member who never logged anything is not "back".
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Julie.");
  await expect(page.getByRole("region", { name: "Défi protéines" })).toBeVisible();
  await expect(page.getByText(/Bon retour/)).toHaveCount(0);

  // Let the first visit record its baseline before earning the first badge.
  await page.waitForFunction(() => localStorage.getItem("iam:badges:seen") !== null);

  // Last day logged five days ago: the streak is gone, the page welcomes the member back.
  const today = torontoToday();
  const food = (await (await page.request.get("/api/foods?q=poitrine%20poulet&take=1")).json())[0];
  expect((await page.request.post("/api/journal", { data: { date: shift(today, -5), meal: "Dinner", foodId: food.id, quantity: 150 } })).ok()).toBeTruthy();
  await page.reload();
  const badge = page.getByRole("dialog", { name: "Premier pas!" });
  await expect(badge).toBeVisible();
  await badge.getByRole("button", { name: "Continuer" }).click();
  const note = page.getByRole("status").filter({ hasText: "Bon retour, Julie." });
  await expect(note).toContainText("Ta dernière journée notée, c'était il y a 5 jours.");
  await expect(note).toContainText("ta série redémarre");
  await expectNoOverflow(page);

  // Something logged today: no more welcome, the streak starts again.
  expect((await page.request.post("/api/journal", { data: { date: today, meal: "Lunch", foodId: food.id, quantity: 150 } })).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByTitle(/^Ta série/).getByText("1 jour")).toBeVisible();
  await expect(page.getByText(/Bon retour/)).toHaveCount(0);
});

test("rappels : offerts aussi dans un onglet du navigateur, au-dessus des habitudes; « Plus tard » les range", async ({ page }) => {
  // A browser tab that can receive reminders and has not been asked yet (Chrome on Android, a computer). Declared
  // here rather than left to the test browser: the headless one used in CI has no notifications at all.
  await page.addInitScript(() => {
    class TestNotification { static permission = "default"; static requestPermission = async () => "default"; }
    Object.defineProperty(window, "Notification", { value: TestNotification, configurable: true, writable: true });
    if (!("PushManager" in window)) Object.defineProperty(window, "PushManager", { value: class {}, configurable: true });
    if (!("serviceWorker" in navigator)) Object.defineProperty(navigator, "serviceWorker", { value: { getRegistration: async () => undefined }, configurable: true });
  });
  await member(page.request, "rappels");
  // This API has no push keys: answer as a server that has them.
  await page.route("**/api/notifications", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), enabled: true, publicKey: "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U", devices: 0 } });
  });
  await page.goto("/app");
  const card = page.getByText("Active tes rappels");
  await expect(card).toBeVisible();
  await expect(page.getByRole("button", { name: "Activer les rappels" })).toBeVisible();
  // Before the habits, not at the very bottom of the page.
  const y = async (text: string) => (await page.getByText(text, { exact: true }).first().boundingBox())?.y ?? 0;
  expect(await y("Active tes rappels")).toBeLessThan(await y("Habitudes"));
  await expectNoOverflow(page);

  await page.getByRole("button", { name: "Plus tard" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("region", { name: "Défi protéines" })).toBeVisible();
  await expect(page.getByText("Active tes rappels")).toHaveCount(0); // put off for 30 days on this device
});
