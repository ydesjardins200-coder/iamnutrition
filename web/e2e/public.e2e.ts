import { expect, test } from "@playwright/test";
import { expectNoOverflow } from "./helpers";

test.describe("Site public", () => {
  for (const path of ["/", "/nutrition", "/exercice", "/objectifs", "/tarifs", "/professionnels", "/boutique", "/calculateur", "/connexion", "/inscription",
    "/guides/calories-par-jour", "/guides/proteines-par-jour", "/guides/calculer-ses-macros"]) {
    test(`${path} s'affiche sans débordement`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBeLessThan(400);
      await expect(page.locator("h1").first()).toBeVisible();
      await expectNoOverflow(page);
    });
  }

  test("accueil : menu flottant, objectifs, journée, forfaits", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Ton objectif,\s*dans ton\s*assiette\./);
    // Floating menu: the links fold behind the round button, Escape closes it.
    await page.getByRole("button", { name: "Ouvrir le menu" }).click();
    await expect(page.locator("#menu-site").getByRole("link", { name: "Tarifs" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#menu-site")).toHaveCount(0);
    // Keep direct access to free registration.
    await expect(page.getByRole("link", { name: /Commence gratuitement/ }).first()).toHaveAttribute("href", "/inscription");
    // The day: one card at a time on a phone, picked with the time tabs.
    await page.getByRole("group", { name: "Moments de la journée" }).getByRole("button", { name: "17 h" }).click();
    await expect(page.getByText(/J'ai marché 30 min/)).toBeVisible();
    await expect(page.getByText(/copie du repas d'hier/)).toBeHidden();
    // Plans: the Premium price follows the period.
    await page.getByRole("group", { name: "Durée de l'abonnement" }).getByRole("button", { name: "12 mois" }).click();
    await expect(page.getByText("Facturé 79,99 $ tous les 12 mois")).toBeVisible();
    await expectNoOverflow(page);
  });

  test("boutique : filtre par marque, ajout au panier, quantité", async ({ page }) => {
    await page.goto("/boutique");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Nos suppléments");
    // The brand chips come from the products; the count follows.
    const filters = page.getByRole("group", { name: "Filtrer par marque" });
    await filters.getByRole("button", { name: "XPN" }).click();
    await expect(filters.getByText(/^\d+ produits?$/)).toBeVisible();
    await expect(page.getByRole("heading", { name: "Créatine" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "GREENS" })).toHaveCount(0);
    // Adding opens the cart; back on the card, the button became a quantity control.
    await page.getByRole("button", { name: "Ajouter Créatine au panier" }).click();
    const cart = page.getByRole("dialog");
    await expect(cart.getByRole("listitem").getByText("Créatine", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    const qty = page.getByRole("group", { name: "Quantité de Créatine" });
    await qty.getByRole("button", { name: "Ajouter un Créatine" }).click();
    await expect(qty).toContainText("2");
    await qty.getByRole("button", { name: "Retirer un Créatine" }).click();
    await qty.getByRole("button", { name: "Retirer un Créatine" }).click();
    await expect(page.getByRole("button", { name: "Ajouter Créatine au panier" })).toBeVisible();
    await expectNoOverflow(page);
  });

  test("forfait choisi sans compte : l'inscription garde le forfait et mène à son paiement", async ({ page }) => {
    await page.goto("/tarifs");
    await page.getByRole("button", { name: /Choisir 12 mois/ }).click();
    await expect(page).toHaveURL(/\/inscription\?suivant=%2Fapp%2Fabonnement%2Fpaiement%3Fforfait%3Dyearly$/);
    // The sign-up page says what was chosen and what comes next.
    const choice = page.getByRole("region", { name: "Ton choix" });
    await expect(choice).toContainText("Premium · 12 mois");
    await expect(choice).toContainText("79,99");
    await expect(choice).toContainText("Étape 1 de 2");
    await expect(page.getByText("Gratuit, sans carte.")).toHaveCount(0);
    await expectNoOverflow(page);
    // Already a member: the login page keeps the same choice.
    await page.getByRole("link", { name: /Me connecter/ }).click();
    await expect(page).toHaveURL(/\/connexion\?suivant=%2Fapp%2Fabonnement%2Fpaiement%3Fforfait%3Dyearly$/);
    await expect(page.getByRole("region", { name: "Ton choix" })).toContainText("Premium · 12 mois");
    await page.goBack();
    // Signing up leads straight to the payment page, the plan still selected. (This API has no Stripe key: the
    // request for a payment is left unanswered so the page stays as it opens.)
    await page.route("**/api/billing/checkout", () => {});
    await page.getByLabel("Adresse courriel").fill(`e2e-forfait-${Date.now()}@test.local`);
    await page.getByLabel("Mot de passe", { exact: true }).fill("Password123");
    await page.getByRole("button", { name: "Créer mon compte et continuer" }).click();
    await expect(page).toHaveURL(/\/app\/abonnement\/paiement\?forfait=yearly$/);
    await expect(page.getByRole("heading", { name: "Passe à Premium" })).toBeVisible();
    await expect(page.getByRole("group", { name: "Durée de l'abonnement" }).getByRole("button", { name: /12 mois/ })).toHaveAttribute("aria-pressed", "true");
  });

  test("merci : la commande payée est rappelée, puis une invitation à essayer l'app", async ({ page }) => {
    // Stripe's session is answered here: 59,99 $ + 12 $ de livraison + taxes.
    await page.route("**/api/shop/receipt?session=cs_test_merci", (r) => r.fulfill({ json: { lines: [{ name: "Protéine", qty: 1 }], subtotalCents: 5999, shippingCents: 1200, taxCents: 1078, totalCents: 8277, email: "v•••@exemple.com", receiptUrl: null, confirmationByEmail: false } }));
    await page.goto("/boutique/merci?session_id=cs_test_merci");
    await expect(page.getByRole("heading", { name: "Merci pour ta commande!" })).toBeVisible();
    const recap = page.getByRole("region", { name: "Ta commande" });
    await expect(recap).toContainText("Protéine");
    await expect(recap).toContainText("82,77");
    // No email provider: no promise of a confirmation by email.
    await expect(page.getByText(/confirmation est en route/)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Créer mon compte gratuit" })).toHaveAttribute("href", "/inscription");
    await expectNoOverflow(page);
    // A link without its session: the page stands, without the recap.
    await page.goto("/boutique/merci");
    await expect(page.getByRole("heading", { name: "Merci pour ta commande!" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Ta commande" })).toHaveCount(0);
  });

  test("calculateur : le bilan par courriel, offert seulement quand l'envoi est possible", async ({ page }) => {
    const form = { age: "34", sex: "F", weightKg: 80, heightCm: 172, imperial: false, level: "Active", exerciseOn: false, goal: "Lose", pace: null, special: false };
    // The calculator's own saved form, put in place before the page's scripts run.
    await page.addInitScript((f) => sessionStorage.setItem("iam_calc_form_v1", JSON.stringify(f)), form);
    const calculate = async () => {
      await page.goto("/calculateur");
      await expect(page.getByRole("spinbutton", { name: "Âge" })).toHaveValue("34"); // the saved answers are back in the form
      await page.getByRole("button", { name: /Suivant/ }).click();
      await page.getByRole("button", { name: /Suivant/ }).click();
      await page.getByRole("button", { name: /Calculer mes besoins/ }).first().click();
      await expect(page.getByRole("heading", { name: "Suis tes progrès au quotidien" })).toBeVisible();
      await expect(page.getByText(/Ton profil utilisera le rythme recommandé/)).toHaveCount(0);
    };
    // This API cannot send emails: the offer does not show.
    await calculate();
    await expect(page.getByRole("button", { name: /reçois ton bilan par courriel/ })).toHaveCount(0);

    // With an email provider (answers simulated): the address and the consent, then one request with the answers.
    let sent: Record<string, unknown> | null = null;
    await page.route("**/api/calc/email", (r) => {
      if (r.request().method() === "GET") return r.fulfill({ json: { available: true } });
      sent = r.request().postDataJSON();
      return r.fulfill({ status: 204 });
    });
    await calculate();
    await page.getByRole("button", { name: /reçois ton bilan par courriel/ }).click();
    await page.getByLabel("Ton courriel").fill("visiteur@exemple.com");
    await page.getByRole("button", { name: "Envoyer" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Coche la case" })).toBeVisible();
    expect(sent).toBeNull();
    await page.getByRole("checkbox", { name: /J'accepte de recevoir mon bilan/ }).check();
    await expectNoOverflow(page);
    await page.getByRole("button", { name: "Envoyer" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Ton bilan est en route vers visiteur@exemple.com." })).toBeVisible();
    expect(sent).toMatchObject({ email: "visiteur@exemple.com", consent: true, website: "", answers: { age: 34, sex: "F", weightKg: 80, heightCm: 172, activityLevel: "Active", goal: "Lose" } });
  });

  test("désabonnement des rappels : un bouton, sans connexion", async ({ page }) => {
    await page.goto("/desabonnement");
    await expect(page.getByRole("heading", { name: "Ce lien est incomplet" })).toBeVisible();
    await page.goto("/desabonnement?jeton=un-jeton-de-courriel-quelconque-0123456789");
    await expect(page.getByRole("heading", { name: "Ne plus recevoir de rappels?" })).toBeVisible();
    await expectNoOverflow(page);
    await page.getByRole("button", { name: "Arrêter les rappels" }).click();
    await expect(page.getByRole("heading", { name: "C'est fait" })).toBeVisible();
  });

  test("l'espace membre exige une connexion", async ({ page }) => {
    await page.goto("/app/journal");
    await expect(page).toHaveURL(/\/connexion\?suivant=%2Fapp%2Fjournal/);
    // A payment page reached without a session keeps its chosen duration through the login.
    await page.goto("/app/abonnement/paiement?forfait=monthly");
    await expect(page).toHaveURL(/\/connexion\?suivant=%2Fapp%2Fabonnement%2Fpaiement%3Fforfait%3Dmonthly$/);
    await expect(page.getByRole("region", { name: "Ton choix" })).toContainText("Premium · 1 mois");
  });

  test("en-têtes de sécurité", async ({ request }) => {
    const res = await request.get("/");
    const csp = res.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers()["x-content-type-options"]).toBe("nosniff");
    expect(res.headers()["permissions-policy"]).toContain("camera=(self)");
    const api = await request.get("/api/meta/activity-levels");
    expect(api.headers()["cache-control"]).toContain("no-store");
    // With the shared secret set on both sides, the API sees the visitor and not the relay.
    if (process.env.IAM_PROXY_SECRET) expect((await (await request.get("/api/meta/rate-key")).json()).via).toBe("proxy");
  });

  test("le manifeste et le service worker sont servis", async ({ request }) => {
    const m = await (await request.get("/manifest.webmanifest")).json();
    expect(m.start_url).toBe("/app");
    expect(m.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBeTruthy();
    expect((await request.get("/sw.js")).ok()).toBeTruthy();
    expect((await request.get("/hors-ligne")).ok()).toBeTruthy();
  });
});

test("tablette paysage : chaque téléphone reste à côté de son texte", async ({ page }) => {
  await page.setViewportSize({ width: 1210, height: 740 });
  for (const path of ["/nutrition", "/exercice"]) {
    await page.goto(path);
    const stories = page.locator(".fv-story");
    await expect(stories).toHaveCount(path === "/nutrition" ? 3 : 2);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    for (const story of await stories.all()) {
      const copy = await story.locator(".fv-copy").boundingBox();
      const scene = await story.locator(".fv-scene").boundingBox();
      if (!copy || !scene) throw new Error("Section incomplète sur " + path);
      expect(Math.abs(copy.y + copy.height / 2 - scene.y - scene.height / 2)).toBeLessThan(20);
      expect(Math.abs(copy.x - scene.x)).toBeGreaterThan(400);
    }
  }
});

test("muscles : rotation, choix et sélection temporaire", async ({ page }) => {
  await page.goto("/exercice#muscles");
  const demo = page.locator("#muscles");
  const button = (name: string) => demo.getByRole("button", {name,exact:true});
  await expect(button("Squat")).toBeVisible();
  await button("▶ Voir le mouvement").click();
  await expect(button("Pause")).toBeVisible();
  await button("Retour").click();
  await button("Fente arrière").click();
  await button("+ Ajouter à ma sélection").click();
  await button("Tourner à droite").click();
  await expect(button("Afficher les muscles")).toBeVisible();
  await demo.locator(".atlas-switch").getByText("Dos").click();
  await button("Cibler Dos").click();
  await expect(button("Tirage à un bras")).toBeVisible();
  await expect(demo.getByText("Ma sélection (1)")).toBeVisible();
  await button("Fente arrière : augmenter sér.").click();
  await expect(demo.getByText(/6 séries par semaine/)).toBeVisible();
  await button("Retirer Fente arrière").click();
  await expect(demo.getByText("Ma sélection (0)")).toBeVisible();
  await expectNoOverflow(page);
});

test("objectifs : profil, période et semaine d’essai", async ({page})=>{
  await page.goto("/objectifs");
  await page.locator("#objectif").getByRole("button",{name:"Prendre de la masse"}).click();
  await expect(page.locator("#progres")).toContainText("gain de muscle");
  await page.getByRole("button",{name:"4 sem.",exact:true}).click();
  await expect(page.getByRole("slider",{name:"Explorer les semaines"})).toHaveAttribute("min","9");
  await page.getByRole("button",{name:"Musculation mardi"}).click();
  await page.getByRole("button",{name:"45 min",exact:true}).click();
  await expect(page.locator("#plan")).toContainText("180 min");
  await page.getByRole("button",{name:"8 semaines",exact:true}).click();
  await expect(page.locator(".og-preview")).toContainText("24 h d’activité en 32 séances");
  await page.getByRole("button",{name:"Effacer les jours"}).click();
  await expect(page.locator(".og-preview")).toContainText("0 min d’activité en 0 séance et");
  await expectNoOverflow(page);
});

test("tarifs : les durées, menus et simulations restent reliés",async({page})=>{
 await page.goto("/tarifs");
 const clickOption=async(name:string)=>page.getByRole("button",{name,exact:true}).click();
 await clickOption("6 mois");
 await expect(page.locator(".t-paid")).toContainText("49,99");
 await clickOption("1 mois");
 await expect(page.locator(".t-paid")).toContainText("9,99");
 await clickOption("Remplacer le repas · Dîner");
 await expect(page.locator(".t-meal")).toContainText("Wrap au poulet");
 await clickOption("Maison");
 await clickOption("4 jours");
 await clickOption("30 min");
 await clickOption("8 semaines");
 await expect(page.locator(".t-progress")).toContainText("32 séances · 16 h");
 await expect(page.locator(".t-review")).toContainText("Wrap au poulet");
 await page.getByText("Comparer toutes les fonctionnalités").click();
 const comparison = page.locator(".t-compare");
 const ownPlan = comparison.getByRole("row", { name: /Créer tes propres plans d’entraînement/ });
 await expect(ownPlan.getByRole("cell")).toHaveText(["Oui", "Oui"]);
 await expect(comparison.getByRole("row", { name: /Liste d’épicerie/ }).getByRole("cell")).toHaveText(["—", "Oui"]);
 await expect(page.locator(".t4")).not.toContainText(/rappels|analyses avancées|coaching personnalisé|recettes exclusives/i);
 await expect(page.locator(".t4 a[href='/fonctionnalites']")).toHaveCount(0);
 await page.getByText("Qu’est-ce que Premium ajoute pour l’entraînement?").click();
 await expect(page.locator(".t-faq")).toContainText("tes propres plans gratuitement");
 await expectNoOverflow(page);
});

test("montres : la page Exercice ne promet aucune marque tant que rien n'est décidé", async ({ page }) => {
  await page.goto("/exercice");
  await expect(page.getByRole("heading", { name: "Tu portes une montre?" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Strava|Garmin|Fitbit|Oura/);
});

test("accueil : charger les assiettes à la demande et garder le dernier choix", async ({page})=>{
  await page.goto("/");
  const orbit=page.locator(".iam5 .orbit");
  await expect(orbit.locator("img")).toHaveCount(1);
  await expect(orbit.locator("img")).toHaveAttribute("srcset", /b0\.webp/);
  const goals=page.getByRole("group",{name:"Ton objectif",exact:true}).getByRole("button");
  for (const i of [1,2,0,2]) {
    await goals.nth(i).click();
    await expect(goals.nth(i)).toHaveAttribute("aria-pressed","true");
  }
  await expect(orbit.locator("img.on")).toHaveAttribute("src", /b2\.webp/);
  await expect.poll(()=>orbit.locator("img.on").evaluate((img: HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
});
