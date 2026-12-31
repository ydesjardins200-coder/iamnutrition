import { expect, test } from "@playwright/test";
import { expectNoOverflow, member } from "./helpers";

test("invitations Premium : aperçu local, retour et refus réversible", async ({ page }) => {
  await member(page.request, "premium-exemples");
  const events: string[] = [];
  let attempts = 0;
  await page.route("**/api/prompts/preference", r => {
    if (r.request().method() !== "PUT") return r.continue();
    attempts++;
    return attempts === 1 ? r.fulfill({ status: 400, json: {} }) : r.fulfill({ json: { on: false, enabled: true } });
  });
  await page.route("**/api/prompts/*/*?*", r => {
    events.push(new URL(r.request().url()).pathname);
    return r.fulfill({ status: 204 });
  });
  const cases = [
    ["first-meal","plans","/app/plans","Souper","Saumon"],
    ["first-activity","programme","/app/entrainement","Séance 2","Fentes"],
    ["seven-days","vitamines","/app/progres","Minéraux","Calcium"],
    ["three-days","plans","/app/plans","Mon épicerie","375 g"],
  ];
  let active = cases[0];
  await page.route("**/api/prompts/next?*", r => r.fulfill({ json: { key: active[0], text: "Découvre Premium", wanted: active[1], back: active[2] } }));
  const card = page.locator("[data-prompt]");
  for (const item of cases) {
    active = item;
    const [key,wanted,back,tab,value] = item;
    await page.goto("/app");
    await expect(card).toHaveAttribute("data-prompt",key);
    await card.evaluate(el => el.scrollIntoView({ block: "center" }));
    await expect.poll(() => events.filter(x => x.endsWith(key + "/view")).length).toBe(1);
    await card.getByRole("button",{ name:tab }).click();
    await expect(card.getByText(value,{ exact:true })).toBeVisible();
    await expect(card.getByRole("link",{ name:"Voir Premium" })).toHaveAttribute("href", "/app/abonnement?pour=" + wanted + "&retour=" + encodeURIComponent(back));
    await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
    await expectNoOverflow(page);
    if (key !== "three-days") {
      await card.getByRole("button",{ name:"Fermer cette suggestion" }).click();
      await expect(card).toHaveCount(0);
    }
  }
  expect(events.some(x => x.endsWith("/click"))).toBe(false);
  const stop = card.getByRole("button",{ name:"Ne plus me proposer" });
  await stop.click();
  await expect(card.getByRole("alert")).toBeVisible();
  expect(events.some(x => x.endsWith("three-days/dismiss"))).toBe(false);
  await stop.click();
  await expect(page.getByText(/Suggestions désactivées/)).toBeVisible();
  await expect.poll(() => events.filter(x => x.endsWith("three-days/dismiss")).length).toBe(1);
});
