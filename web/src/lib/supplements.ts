import type { StaticImageData } from "next/image";
import proteine from "@/assets/supplements/proteine.png";

/**
 * Products shown on the home page. Only the Protéine photo is final (HD, transparent PNG).
 * The others temporarily use the same jar with the "Photo à venir" mention:
 * when a photo is received, add it to src/assets/supplements/ (transparent PNG, ~900 px tall),
 * import it here and remove `photoPending`.
 */
export interface Product {
  /** Stable identifier: must match the key in api appsettings (Shop:Products). */
  id: string;
  name: string;
  brand: string;
  image: StaticImageData;
  photoPending?: boolean;
  /** Price in cents (CAD, before tax). null = price to be confirmed (shown "Prix à venir", checkout blocked). */
  priceCents: number | null;
  /** Format sold (e.g. "1 kg, 30 portions"). null = to be confirmed. */
  format: string | null;
}

/** Display catalog. The API stays the price authority at checkout (it refuses a different price). */
export const SUPPLEMENT_PRODUCTS: Product[] = [
  { id: "proteine", name: "Protéine", brand: "I AM NUTRITION", image: proteine, priceCents: null, format: null },
  { id: "greens", name: "GREENS", brand: "I AM NUTRITION", image: proteine, photoPending: true, priceCents: null, format: null },
  { id: "electrolytes", name: "Électrolytes", brand: "I AM NUTRITION", image: proteine, photoPending: true, priceCents: null, format: null },
  { id: "pre-entrainement", name: "Pré-entraînement", brand: "I AM NUTRITION", image: proteine, photoPending: true, priceCents: null, format: null },
  { id: "creatine", name: "Créatine", brand: "XPN", image: proteine, photoPending: true, priceCents: null, format: null },
  { id: "esto-control", name: "Esto Control", brand: "XPN", image: proteine, photoPending: true, priceCents: null, format: null },
  { id: "probio-7", name: "Probio 7", brand: "XPN", image: proteine, photoPending: true, priceCents: null, format: null },
  { id: "cool-down", name: "Cool Down", brand: "XPN", image: proteine, photoPending: true, priceCents: null, format: null },
  { id: "synermag", name: "Synermag", brand: "XPN", image: proteine, photoPending: true, priceCents: null, format: null },
];
