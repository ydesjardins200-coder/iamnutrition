import { expect, test } from "@playwright/test";
import { expectNoOverflow, member, sql } from "./helpers";

// Found on the tour of the app of 29 December 2026: what the other tests did not look at.

test("menu du bas et onglets : le même nom que la page, et l'onglet ouvert est toujours visible", async ({ page }) => {
  await member(page.request, "onglets");
  await page.goto("/app/entrainement?vue=exercices");
  const dock = page.getByRole("navigation", { name: "Mon espace" }).filter({ visible: true });
  await expect(dock.getByRole("link", { name: "Entraînement" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "Volet entraînement" }).getByRole("link", { name: "Exercices" })).toBeInViewport({ ratio: 1 });
  await page.goto("/app/aliments");
  await expect(page.getByRole("navigation", { name: "Volet nutrition" }).getByRole("link", { name: "Mes aliments" })).toBeInViewport({ ratio: 1 });
  for (const width of [320, 390]) { await page.setViewportSize({ width, height: 740 }); await expectNoOverflow(page); }
});

test("abonnement : un Premium offert n'est pas un accès professionnel, et tout ce qui est inclus est nommé", async ({ page }) => {
  const email = await member(page.request, "offert");
  sql(`update "AspNetUsers" set "OfferedPremiumUntil" = now() + interval '10 days' where "Email" = '${email}'`);
  await page.goto("/app/abonnement");
  await expect(page.getByText("Premium offert")).toBeVisible();
  await expect(page.getByText("Accès professionnel")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Inclus dans ton forfait" }).getByRole("link", { name: /Séance guidée/ })).toBeVisible();
});

test("invitation sans code : le bon message, sans se croire hors ligne", async ({ page }) => {
  await member(page.request, "sanscode");
  await page.goto("/app/invitation");
  await expect(page.getByRole("heading", { name: /Invitation expirée/ })).toBeVisible();
  await expect(page.getByText("Hors ligne.")).toHaveCount(0);
});

test("plan de repas : le choix d'une protéine commence par les aliments de tous les jours", async ({ page }) => {
  const foods: { name: string }[] = await (async () => { await member(page.request, "proteines"); return (await page.request.get("/api/foods?q=&group=Protein&take=20")).json(); })();
  expect(foods[0].name).toMatch(/^Poulet à griller, poitrine/);
  expect(foods.map((f) => f.name).join()).not.toMatch(/Castor|Ours|Cheval/);
});
