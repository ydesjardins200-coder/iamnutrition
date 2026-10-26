import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    // "/pro/" and "/pro$" (portal), never "/pro" alone: it would also block /professionnels.
    rules: [{ userAgent: "*", allow: "/", disallow: ["/app", "/pro/", "/pro$", "/api/", "/hors-ligne", "/confirmer-courriel", "/reinitialiser", "/boutique/merci"] }],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
