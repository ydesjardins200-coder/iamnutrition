import type { Metadata } from "next";
import { FeaturesPage } from "@/components/features/FeaturesPage";

const title = "Nutrition et journal alimentaire";
const description = "Essaie le journal alimentaire, explore les menus et calcule tes besoins nutritionnels.";

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/nutrition" },
  openGraph: { title, description, url: "/nutrition", images: ["/v7/morning.webp"] },
};

export default function Page() {
  return <FeaturesPage page="nutrition" />;
}
