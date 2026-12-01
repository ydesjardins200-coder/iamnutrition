import { CartDrawer } from "@/components/shop/CartDrawer";
import { CartProvider } from "@/components/shop/CartProvider";
import { QuickBuyProvider } from "@/components/shop/QuickBuy";

/** Volet Produits: the same cart as the site's shop, plus the one-click purchase of the app. */
export default function ProductsLayout({ children }: { children: React.ReactNode }) {
  return <CartProvider><QuickBuyProvider>{children}<CartDrawer /></QuickBuyProvider></CartProvider>;
}
