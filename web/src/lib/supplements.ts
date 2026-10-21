import type { StaticImageData } from "next/image";
import proteine from "@/assets/supplements/proteine.png";

/**
 * Products shown on the home page. Only the Protéine photo is final (HD, transparent PNG).
 * The others temporarily use the same jar with the "Photo à venir" mention:
 * when a photo is received, add it to src/assets/supplements/ (transparent PNG, ~900 px tall),
 * import it here and remove `photoPending`.
 */
export const SUPPLEMENT_PRODUCTS: { name: string; brand: string; image: StaticImageData; photoPending?: boolean }[] = [
  { name: "Protéine", brand: "I AM NUTRITION", image: proteine },
  { name: "GREENS", brand: "I AM NUTRITION", image: proteine, photoPending: true },
  { name: "Électrolytes", brand: "I AM NUTRITION", image: proteine, photoPending: true },
  { name: "Pré-entraînement", brand: "I AM NUTRITION", image: proteine, photoPending: true },
  { name: "Créatine", brand: "XPN", image: proteine, photoPending: true },
  { name: "Esto Control", brand: "XPN", image: proteine, photoPending: true },
  { name: "Probio 7", brand: "XPN", image: proteine, photoPending: true },
  { name: "Cool Down", brand: "XPN", image: proteine, photoPending: true },
  { name: "Synermag", brand: "XPN", image: proteine, photoPending: true },
];
