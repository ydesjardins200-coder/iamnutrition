import { productText } from "@/lib/productDetail";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ProductPage } from "@/components/shop/ProductPage";
import { productSheet } from "@/lib/server";
import { SITE } from "@/lib/site";

type Props = { params: Promise<{ id: string }> };
/** Read once per visit, shared by the page and its metadata. */
const sheet = cache(productSheet);

/** Always from the API: the text, the price and the "shown" switch of Admin › Boutique apply at once. */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await sheet((await params).id);
  if (!p) return { title: "Produit introuvable", robots: { index: false } };
  const text = productText(p.description).description.replace(/\s+/g, " ").trim();
  return {
    title: `${p.name}, ${p.brand}`,
    description: text.length > 155 ? `${text.slice(0, 154).replace(/\s+\S*$/, "")}…` : text || undefined,
    alternates: { canonical: `/boutique/${p.id}` },
  };
}

/** A product's own page. Exists only when the team wrote it and switched it on; otherwise "not found". */
export default async function Page({ params }: Props) {
  const p = await sheet((await params).id);
  if (!p) notFound();
  // Structured data: what is on the page, nothing more (no ratings, no claim). The offer only with a price.
  const jsonLd = {
    "@context": "https://schema.org", "@type": "Product", name: p.name, brand: { "@type": "Brand", name: p.brand }, description: productText(p.description).description || undefined,
    url: `${SITE.url}/boutique/${p.id}`, ...(p.imageUrl ? { image: `${SITE.url}${p.imageUrl}` } : {}),
    ...(p.priceCents != null ? { offers: { "@type": "Offer", price: (p.priceCents / 100).toFixed(2), priceCurrency: "CAD", url: `${SITE.url}/boutique/${p.id}` } } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <ProductPage p={p} />
    </>
  );
}
