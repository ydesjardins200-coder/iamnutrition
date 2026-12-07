import { ShopCheckout } from "@/components/checkout/ShopCheckout";

/** The shop's checkout, in the app: the member pays without leaving it. */
export default function AppCheckoutPage() {
  return <ShopCheckout member back="/app/produits" backLabel="Retour aux produits" home="/app" homeLabel="I AM NUTRITION, retour à mon espace" />;
}
