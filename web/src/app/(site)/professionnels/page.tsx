import type { Metadata } from "next";
import { ProPage } from "@/components/pro/ProPage";

const description = "Le portail pro I AM NUTRITION, en préparation : dossiers clients, évaluation, calcul des besoins, plans de repas et suivi. Demande ton accès.";

export const metadata: Metadata = {
  title: "Professionnels",
  description,
  alternates: { canonical: "/professionnels" },
  openGraph: { title: "Portail professionnel | I AM NUTRITION", description, url: "/professionnels" },
};

export default function Page() {
  return <ProPage />;
}
