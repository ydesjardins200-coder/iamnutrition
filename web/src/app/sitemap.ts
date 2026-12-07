import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

const PAGES = ["", "/fonctionnalites", "/professionnels", "/tarifs", "/boutique", "/calculateur", "/a-propos", "/contact", "/confidentialite", "/conditions", "/avis-legal"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({ url: `${SITE.url}${p}`, changeFrequency: "monthly", priority: p === "" ? 1 : 0.7 }));
}
