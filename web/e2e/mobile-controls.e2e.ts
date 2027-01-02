import { expect, test } from "@playwright/test";
import { member, expectNoOverflow } from "./helpers";

test("eau : zéro, cible, dépassement et retour, sans perte après rechargement", async ({ page }) => {
  await member(page.request, "cups");
  await page.goto("/app");
  const water = page.getByRole("group", { name: "Eau", exact: true });
  const plus = water.getByRole("button", { name: "Ajouter un verre" });
  const minus = water.getByRole("button", { name: "Retirer un verre" });
  await expect(minus).toBeDisabled();
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 740 });
    for (const btn of [plus, minus]) {
      const box = await btn.boundingBox();
      expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
    }
    await expectNoOverflow(page);
  }
  const target = Number((await water.innerText()).match(/\/\s*(\d+)/)?.[1]);
  expect(target).toBeGreaterThan(0);
  const glasses = water.locator("[data-full]");
  await expect(glasses).toHaveCount(target);
  await glasses.last().click();
  await expect(water.getByText("Objectif atteint !")).toBeVisible();
  await expect(water.locator('[data-full="true"]')).toHaveCount(target);
  await glasses.last().click();
  await expect(water.locator("b")).toHaveText(String(target - 1));
  if (target > 2) await glasses.first().click();
  if (target > 1) await glasses.first().click();
  await expect(minus).toBeDisabled();
  for (let n = 1; n <= target + 1; n++) {
    await plus.click();
    await expect(minus).toBeEnabled();
    await expect(water.locator("b")).toHaveText(String(n));
  }
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await expectNoOverflow(page);
  await minus.click();
  await expect(water).toHaveAttribute("aria-busy", "false");
  await page.reload();
  await expect(water.locator("b")).toHaveText(String(target));
});

test("tous les onglets sont accessibles sans balayage horizontal", async ({ page }) => {
  await member(page.request, "mobile-tabs");
  for (const [path, name] of [["journal", "Volet nutrition"], ["entrainement", "Volet entraînement"]]) {
    await page.goto("/app/" + path);
    const nav = page.getByRole("navigation", { name });
    await expect(nav).toBeVisible();
    for (const width of [320, 375, 390]) {
      await page.setViewportSize({ width, height: 740 });
      await expectNoOverflow(page);
      for (const link of await nav.getByRole("link").all()) {
        await expect.poll(async () => (await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        const box = await link.boundingBox();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      }
    }
  }
});

test("réseau lent : cumuler les verres et les habitudes, revenir au dernier succès en cas de refus", async ({ page }) => {
  await member(page.request, "cups-latency");
  let reject = false;
  let active = 0, maximum = 0;
  await page.route("**/api/habits/*", async route => {
    if (route.request().method() !== "PUT") return route.continue();
    maximum = Math.max(maximum, ++active);
    await new Promise(resolve => setTimeout(resolve, 400));
    const response = reject ? null : await route.fetch();
    active--;
    if (response) await route.fulfill({ response });
    else await route.fulfill({ status: 503, json: {} });
  });
  await page.goto("/app");
  const water = page.getByRole("group", { name: "Eau", exact: true });
  const plus = water.getByRole("button", { name: "Ajouter un verre" });
  const habit = page.locator("#habitudes").getByRole("checkbox").first();
  const idle = () => expect(water).toHaveAttribute("aria-busy", "false");
  for (let n = 1; n <= 4; n++) {
    await plus.click();
    await expect(water.locator("b")).toHaveText(String(n));
    if (n < 4) await page.waitForTimeout(180);
  }
  await idle();
  await page.reload();
  await expect(water.locator("b")).toHaveText("4");
  await plus.click();
  await habit.click();
  await expect(habit).toBeChecked();
  await idle();
  await page.reload();
  await expect(habit).toBeChecked();
  await expect(water.locator("b")).toHaveText("5");
  reject = true;
  await plus.click();
  await expect(water.locator("b")).toHaveText("6");
  await idle();
  await expect(water.locator("b")).toHaveText("5");
  await expect(habit).toBeChecked();
  expect(maximum).toBe(1);
});

test("habitudes : conserver les changements d’un autre écran et signaler les conflits", async ({page})=>{
  await member(page.request, "cups-sync");
  const other = await page.context().newPage();
  await Promise.all([page.goto("/app"), other.goto("/app")]);
  const water = (p: typeof page) => p.getByRole("group", {name:"Eau", exact:true});
  const add = async (p: typeof page) => {
    await water(p).getByRole("button", {name:"Ajouter un verre"}).click();
    await expect(water(p)).toHaveAttribute("aria-busy", "false");
  };
  await expect(water(other).locator("b")).toHaveText("0");
  // The stale screen loses its connection for one write. Its retry must preserve the other screen's water.
  await other.route("**/api/habits/*", route => route.abort("internetdisconnected"), {times:1});
  await add(other);
  await expect(other.getByRole("alert").filter({hasText:"sauvegarde"})).toBeVisible();
  await expect(water(other).locator("b")).toHaveText("0");
  await add(page);
  const habit = other.locator("#habitudes").getByRole("checkbox").first();
  await habit.click();
  await expect(water(other).locator("b")).toHaveText("1");
  await expect(habit).toBeChecked();
  await add(page);
  await add(page);
  await add(other);
  await expect(other.getByRole("alert").filter({hasText:"autre appareil"})).toBeVisible();
  await expect(water(other).locator("b")).toHaveText("3");
  await other.reload();
  await expect(habit).toBeChecked();
  await expect(water(other).locator("b")).toHaveText("3");
});
