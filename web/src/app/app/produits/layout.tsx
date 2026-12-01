import { CartDrawer } from "@/components/shop/CartDrawer";
import { CartProvider } from "@/components/shop/CartProvider";

/** Volet Produits: the same cart and checkout as the site's shop. */
export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return <CartProvider>{children}<CartDrawer /></CartProvider>;
}
