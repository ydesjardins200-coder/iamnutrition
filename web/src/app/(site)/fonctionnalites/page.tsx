import type { Metadata } from "next";
import { FeaturesPage } from "@/components/features/FeaturesPage";

export const metadata: Metadata = {
  title: "Fonctionnalités",
  description: "Calcul des besoins, recherche d'aliments de Santé Canada, dépense selon l'activité, et ce qui arrive bientôt : journal, plans de repas, suivi du poids.",
};

export default function Page() {
  return <FeaturesPage />;
}
