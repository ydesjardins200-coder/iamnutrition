import type { Metadata } from "next";
import { FeaturesPage } from "@/components/features/FeaturesPage";

const title = "Exercice et suivi des activités";
const description = "Crée une séance, estime ta dépense et simule ta semaine d’activité physique.";

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/exercice" },
  openGraph: { title, description, url: "/exercice", images: ["/v5/trail.webp"] },
};

export default function Page() {
  return <FeaturesPage page="exercice" />;
}
