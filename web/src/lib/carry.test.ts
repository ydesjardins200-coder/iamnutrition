import { describe, expect, it } from "vitest";
import { keepWanted, upgradeHref } from "./carry";

describe("la fonction Premium voulue (verrou → Abonnement → retour)", () => {
  it("l'adresse du verrou nomme la fonction et la page de retour", () => {
    expect(upgradeHref("photo", "/app/journal?ajouter=1&mode=photo")).toBe("/app/abonnement?pour=photo&retour=%2Fapp%2Fjournal%3Fajouter%3D1%26mode%3Dphoto");
  });
  it("garde une fonction connue et un retour dans l'app", () => {
    expect(keepWanted("plans", "/app/plans")).toEqual({ key: "plans", back: "/app/plans" });
  });
  it("ignore une fonction inconnue ou un retour hors de l'app", () => {
    expect(keepWanted("autre", "/app/plans")).toBeNull();
    expect(keepWanted("plans", null)).toBeNull();
    for (const back of ["https://exemple.com", "//exemple.com", "/tarifs", "/app//exemple.com", "/app/\\exemple.com"]) expect(keepWanted("plans", back)).toBeNull();
  });
});
