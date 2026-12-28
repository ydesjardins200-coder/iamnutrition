import type { StaticImageData } from "next/image";
import proteine from "@/assets/supplements/proteine.png";

/**
 * Shop products as shown before the catalog from the API arrives (and if it cannot be reached).
 * Names, prices, formats, photos and order are managed in Admin › Boutique: the API is the authority.
 * Only the Protéine jar has a photo in the site's own files; a product without an uploaded photo shows this jar
 * with the "Photo à venir" mention.
 */
export interface Product {
  /** Stable identifier (kept in carts and in the pros' recommendations). */
  id: string;
  name: string;
  brand: string;
  /** Price in cents (CAD, before tax). null = price to come (shown "Prix à venir", checkout blocked). */
  priceCents: number | null;
  /** Format sold (e.g. "1 kg, 30 portions"). null = not set. */
  format: string | null;
  /** Photo uploaded in the admin (/api/images/…). null = the site's own jar. */
  imageUrl: string | null;
  /** The product has its own page (/boutique/{id}), written and shown by the team. */
  hasSheet?: boolean;
}

const p = (id: string, name: string, brand: string): Product => ({ id, name, brand, priceCents: null, format: null, imageUrl: null });

export const SUPPLEMENT_PRODUCTS: Product[] = [
  p("proteine", "Protéine", "I AM NUTRITION"), p("greens", "GREENS", "I AM NUTRITION"), p("electrolytes", "Électrolytes", "I AM NUTRITION"),
  p("pre-entrainement", "Pré-entraînement", "I AM NUTRITION"), p("creatine", "Créatine", "XPN"), p("esto-control", "Esto Control", "XPN"),
  p("probio-7", "Probio 7", "XPN"), p("cool-down", "Cool Down", "XPN"), p("synermag", "Synermag", "XPN"),
];

/** The jar shown when no photo was uploaded. */
export const FALLBACK_JAR: StaticImageData = proteine;
/** True when the product shows the temporary jar (no uploaded photo, and not the Protéine itself). */
export const photoPending = (x: Product) => !x.imageUrl && x.id !== "proteine";
