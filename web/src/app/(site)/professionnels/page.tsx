import type { Metadata } from "next";
import { ProPage } from "@/components/pro/ProPage";

export const metadata: Metadata = {
  title: "Professionnels",
  description: "Le portail pro I AM NUTRITION, bientôt : dossiers clients, évaluation, calcul des besoins, plans de repas et suivi. Demande ton accès.",
};

export default function Page() {
  return <ProPage />;
}
