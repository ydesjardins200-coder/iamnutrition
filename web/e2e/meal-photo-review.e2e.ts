import { expect, test } from "@playwright/test";
import { makePremium, member } from "./helpers";

test("photo : corriger le repas avant confirmation et conserver les identifiants à la reprise", async ({ page }) => {
  makePremium(await member(page.request, "photo-review"));
  const food = { id: 1, name: "Riz", group: "Carb", unit: "Gram", portion: 100, kcal: 130, proteinG: 3, carbG: 28, fatG: 1 };
  const added = { ...food, id: 2, name: "Banane" };
  const writes: string[] = [];
  await page.route("**/api/journal/photo/status", r => r.fulfill({ json: { enabled: true, consented: true, remainingToday: 2, dailyLimit: 3 } }));
  await page.route("**/api/journal/photo", r => r.fulfill({ json: { remainingToday: 1, items: [
    { label: "Riz", grams: 100, quantity: 100, confidence: 0.4, foodId: 1, candidates: [food] },
  ] } }));
  await page.route("**/api/foods?q=ban*", r => r.fulfill({ json: [added] }));
  await page.route("**/api/journal", r => {
    if (r.request().method() !== "POST") return r.continue();
    const x = r.request().postDataJSON();
    writes.push(x.clientId);
    if (writes.length === 2) return r.fulfill({ status: 400, json: {} });
    return r.fulfill({ json: { ...x, id: String(writes.length), food } });
  });
  await page.goto("/app/journal?repas=Dinner&ajouter=1&mode=photo");
  const d = page.getByRole("dialog");
  await expect(d.getByRole("button", { name: "Prendre une photo" })).toBeVisible();
  await page.locator("input[accept='image/jpeg,image/png,image/webp']").setInputFiles({
    name: "repas.png", mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"),
  });
  await expect(d.getByAltText("Ta photo du repas")).toBeVisible();
  await d.getByRole("button", { name: "Oui", exact: true }).click();
  await expect(d.getByText(/Tu confirmes/)).toHaveCount(0);
  const rice = d.getByLabel("Quantité de Riz");
  for (const [name, value] of [["Trois quarts", "75"], ["La moitié", "50"], ["Toute l’assiette", "100"]]) {
    await d.getByRole("button", { name }).click();
    await expect(rice).toHaveValue(value);
  }
  await d.getByRole("button", { name: "Augmenter la portion de Riz" }).click();
  await expect(d.getByLabel("Quantité de Riz")).toHaveValue("110");
  await d.getByRole("button", { name: "Un quart", exact: true }).click();
  await expect(rice).toHaveValue("110");
  await d.getByText("Revenir à la portion estimée").click();
  await expect(rice).toHaveValue("25");
  await d.getByText("Ajouter un aliment oublié").click();
  await d.getByRole("searchbox").fill("ban");
  await d.getByRole("button", { name: /Banane/ }).click();
  await d.getByLabel("Quantité de Riz").fill("0");
  await expect(d.getByRole("button", { name: /Ajouter 1 aliment au souper/ })).toBeDisabled();
  await d.getByLabel("Quantité de Riz").fill("150");
  await expect(d.getByText("325 kcal", { exact: true }).first()).toBeVisible();
  expect(writes).toHaveLength(0);
  const submit = d.getByRole("button", { name: /Ajouter 2 aliments au souper/ });
  await submit.click();
  await expect(d.getByRole("alert")).toBeVisible();
  await expect(rice).toBeDisabled();
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(d).toHaveCount(0);
  expect(writes).toHaveLength(4);
  expect(writes.slice(2)).toEqual(writes.slice(0, 2));
  expect(new Set(writes).size).toBe(2);
});
