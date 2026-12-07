import { describe, expect, it } from "vitest";
import { measured } from "./measure";

describe("où la mesure d'audience peut tourner", () => {
  it("le site public et les pages d'achat", () => {
    for (const p of ["/", "/tarifs", "/boutique", "/boutique/caisse", "/boutique/merci", "/inscription", "/calculateur", "/app/abonnement", "/app/abonnement/paiement", "/app/produits", "/app/produits/caisse", "/application"])
      expect(measured(p), p).toBe(true);
  });
  it("jamais dans l'app, le portail pro ni l'admin, où vivent les données de santé", () => {
    for (const p of ["/app", "/app/journal", "/app/profil", "/app/sante", "/app/progres", "/app/abonnements-autres", "/pro", "/pro/clients/12", "/admin", "/admin/membres"])
      expect(measured(p), p).toBe(false);
  });
});
