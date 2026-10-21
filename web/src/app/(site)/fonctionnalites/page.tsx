import type { Metadata } from "next";
import { FeaturesPage } from "@/components/features/FeaturesPage";

const description = "Calcul de tes besoins, journal alimentaire avec les aliments de Santé Canada, activité physique, plans de repas et suivi des progrès. Essaie les écrans interactifs.";

export const metadata: Metadata = {
  title: "Fonctionnalités",
  description,
  alternates: { canonical: "/fonctionnalites" },
  openGraph: { title: "Fonctionnalités | I AM NUTRITION", description, url: "/fonctionnalites" },
};

export default function Page() {
  return <FeaturesPage />;
}
