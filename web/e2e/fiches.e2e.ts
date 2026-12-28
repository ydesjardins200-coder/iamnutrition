import { expect, test } from "@playwright/test";
import { expectNoOverflow, loginAdmin } from "./helpers";

const EMPTY = { description: null, ingredients: null, directions: null, warnings: null, npn: null, on: false };

test("fiche produit : rien sur le site tant qu'elle est vide, puis une vraie page", async ({ page, browser }) => {
  const visitor = await (await browser.newContext()).newPage();
  const url = "/boutique/cool-down";
  expect((await visitor.goto(url))!.status()).toBe(404);
  await visitor.goto("/boutique");
  await expect(visitor.getByRole("heading", { name: "Cool Down" })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Voir la fiche de Cool Down" })).toHaveCount(0);
  expect(await (await visitor.request.get("/sitemap.xml")).text()).not.toContain(url);

  await loginAdmin(page.request);
  try {
    await page.goto("/admin/boutique");
    const row = page.getByRole("listitem").filter({ hasText: "Cool Down" }).first();
    await row.getByRole("button", { name: "Modifier" }).click();
    const form = page.getByRole("form", { name: "Fiche de Cool Down" });
    await expectNoOverflow(page);
    await expect(form.getByRole("checkbox", { name: "Afficher la fiche sur le site" })).toBeDisabled();
    await form.getByLabel("Description").fill("Texte d'essai.\nDeuxième ligne <b>sans balise</b>.");
    // Saving the price does not lose the text being written.
    await row.getByRole("button", { name: "Enregistrer Cool Down" }).click();
    await expect(row.getByRole("button", { name: "Enregistrer Cool Down" })).toBeEnabled();
    await expect(form.getByLabel("Description")).toHaveValue(/Deuxième ligne/);
    await form.getByLabel("Ingrédients").fill("Ingrédient d'essai");
    await form.getByLabel(/^NPN/).fill("80001234");
    await form.getByRole("checkbox", { name: "Afficher la fiche sur le site" }).check();
    await form.getByRole("button", { name: "Enregistrer la fiche" }).click();
    await expect(form.getByText("Fiche enregistrée")).toBeVisible();

    await visitor.goto("/boutique");
    await visitor.getByRole("link", { name: "Voir la fiche de Cool Down" }).click();
    await expect(visitor).toHaveURL(new RegExp(`${url}$`));
    await expect(visitor.getByRole("heading", { level: 1, name: "Cool Down" })).toBeVisible();
    await expectNoOverflow(visitor);
    await expect(visitor.getByText("<b>sans balise</b>")).toBeVisible();
    await expect(visitor.getByRole("heading", { name: "Ingrédients" })).toBeVisible();
    await expect(visitor.getByRole("heading", { name: "Mises en garde" })).toHaveCount(0);
    await visitor.getByRole("button", { name: "Ajouter au panier" }).click();
    await expect(visitor.getByRole("dialog", { name: "Nos suppléments" }).getByText("1 article dans ton panier")).toBeVisible();
    // Search engines get the text in the page itself, and the address in the site map.
    const html = await (await visitor.request.get(url)).text();
    expect(html).toContain("Texte d&#x27;essai.");
    expect(await (await visitor.request.get("/sitemap.xml")).text()).toContain(url);
  } finally {
    await page.request.put("/api/admin/shop/products/cool-down/sheet", { data: EMPTY });
  }
  expect((await visitor.goto(url))!.status()).toBe(404);
});

test("témoignages : section absente tant que rien n'est publié, accord obligatoire", async ({ page, browser }) => {
  const visitor = await (await browser.newContext()).newPage();
  const section = visitor.getByRole("region", { name: "Ce qu'ils en disent." });
  const answered = visitor.waitForResponse("**/api/testimonials");
  await visitor.goto("/");
  await answered;
  await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(section).toHaveCount(0);

  await loginAdmin(page.request);
  await page.goto("/admin/temoignages");
  await expect(page.getByText("Aucun témoignage publié")).toBeVisible();
  await page.getByRole("button", { name: "Ajouter un témoignage" }).click();
  await page.getByLabel("Nom affiché").fill("Personne Essai");
  await page.getByLabel("Témoignage", { exact: true }).fill("Phrase d'essai pour le test.");
  const publish = page.getByRole("checkbox", { name: "Publier sur la page d'accueil" });
  await expect(publish).toBeDisabled();
  await page.getByRole("checkbox", { name: /l'accord écrit/ }).check();
  await publish.check();
  await page.getByRole("button", { name: "Ajouter le témoignage" }).click();
  await expectNoOverflow(page);
  await expect(page.getByText("1 témoignage sur la page d'accueil.")).toBeVisible();

  await visitor.goto("/");
  await expect(section.getByText("Personne Essai")).toBeAttached();

  await page.getByRole("button", { name: "Modifier" }).click();
  await page.getByRole("button", { name: "Supprimer" }).click();
  await page.getByRole("button", { name: "Oui, supprimer pour de bon" }).click();
  await expect(page.getByText("Aucun témoignage publié")).toBeVisible();
});
