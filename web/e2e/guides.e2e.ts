import { expect, test } from "@playwright/test";

test("guide : la réponse est dans la page, puis le calculateur; un guide inconnu n'existe pas", async ({ page }) => {
  // Without scripts: what a search engine reads. The figures are the engine's (150 lb, 1.2 to 1.8 g per kg).
  const html = await (await page.request.get("/guides/proteines-par-jour")).text();
  expect(html).toContain("82 à 122 g");
  expect(html).toContain('"@type":"FAQPage"');
  expect(await (await page.request.get("/sitemap.xml")).text()).toContain("/guides/calories-par-jour");
  expect((await page.request.get("/guides/inconnu")).status()).toBe(404);

  await page.goto("/guides/calories-par-jour");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Combien de calories");
  await expect(page.getByRole("table").first().getByRole("row")).toHaveCount(6);
  await page.getByRole("article").getByRole("link", { name: /Et toi, c'est combien/ }).click();
  await expect(page).toHaveURL(/\/calculateur$/);
  await page.getByRole("navigation", { name: "Guides" }).first().getByRole("link", { name: "Comment calculer ses macros?" }).click();
  await expect(page).toHaveURL(/\/guides\/calculer-ses-macros$/);
});
