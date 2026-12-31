import { expect, test } from "vitest";
import { portionCost, productText } from "./productDetail";

test("prix par portion seulement si le nombre est explicite", () => {
  expect(portionCost("900 g · 30 portions", 4999)).toBe(167);
  expect(portionCost("1,5 kg, 50 portions", 5000)).toBe(100);
  for (const format of [null, "300 g", "60 capsules", "20 à 30 portions", "0 portions", "2,5 portions"]) {
    expect(portionCost(format, 3000)).toBeNull();
  }
  expect(portionCost("30 portions", null)).toBeNull();
});
test("seule une rubrique explicite sépare la description des valeurs", () => {
  expect(productText("Un texte\r\nValeur nutritive :\r\nPar portion\r\nExemple")).toEqual({description:"Un texte",nutrition:"Par portion\r\nExemple"});
  expect(productText("Voir la valeur nutritive.").nutrition).toBe("");
  expect(productText("Valeur nutritive").description).toBe("Valeur nutritive");
});
