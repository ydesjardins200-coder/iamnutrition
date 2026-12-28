import type { Product } from "./supplements";

/**
 * Reads the API from the server, for the public pages search engines must find already written. Never imported by a
 * browser component: the browser goes through /api on our own domain.
 */
const get = (path: string) => fetch(`${process.env.API_ORIGIN}/api${path}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });

/** The page of a product (Admin › Boutique › Fiche). */
export interface ProductSheet extends Omit<Product, "hasSheet"> { description: string; ingredients: string | null; directions: string | null; warnings: string | null; npn: string | null }

/** null = no page for this product. An API that does not answer throws: "not found" would tell search engines to forget the page. */
export async function productSheet(id: string): Promise<ProductSheet | null> {
  if (!/^[a-z0-9-]{1,40}$/.test(id)) return null;
  const r = await get(`/shop/products/${id}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Fiche produit : réponse ${r.status}`);
  return r.json();
}

/** Identifiers of the products that have a page. Empty when the API does not answer (the site map keeps the other pages). */
export async function productsWithSheet(): Promise<string[]> {
  try {
    const r = await get("/shop/catalog");
    return r.ok ? ((await r.json()).products as Product[]).filter((p) => p.hasSheet).map((p) => p.id) : [];
  } catch { return []; }
}
