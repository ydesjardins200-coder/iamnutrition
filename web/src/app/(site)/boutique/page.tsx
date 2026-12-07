import type { Metadata } from "next";
import { ShopPage } from "@/components/shop/ShopPage";

export const metadata: Metadata = {
  title: "Boutique",
  description: "Les suppléments I AM NUTRITION et XPN choisis par l'équipe : protéine, greens, électrolytes, créatine et plus. Paiement sécurisé, livraison au Canada.",
  alternates: { canonical: "/boutique" },
};

/** The shop on the public site: products from Admin › Boutique, cart and checkout with or without an account. */
export default function BoutiquePage() {
  return <ShopPage />;
}
