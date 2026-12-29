import type { MetadataRoute } from "next";
import { GUIDES } from "@/lib/guides";
import { productsWithSheet } from "@/lib/server";
import { SITE } from "@/lib/site";

const PAGES = ["", "/fonctionnalites", "/nutrition", "/exercice", "/objectifs", "/professionnels", "/tarifs", "/boutique", "/calculateur", "/a-propos", "/contact", "/confidentialite", "/conditions", "/avis-legal"];

/** Written on request: a product page enters it when the team shows it, and leaves it when they hide it. */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = (await productsWithSheet()).map((id) => `/boutique/${id}`);
  return [...PAGES, ...GUIDES.map((g) => `/guides/${g.slug}`), ...products].map((p) => ({ url: `${SITE.url}${p}`, changeFrequency: "monthly", priority: p === "" ? 1 : 0.7 }));
}
