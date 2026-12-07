import type { Metadata } from "next";
import { AvisLegal } from "@/components/AvisLegal";
import { LegalPage } from "@/components/marketing/LegalPage";

export const metadata: Metadata = {
  title: "Avis légal",
  description: "I AM NUTRITION ne remplace pas l'expertise et le jugement d'un professionnel de la santé.",
  alternates: { canonical: "/avis-legal" },
};

export default function AvisLegalPage() {
  return (
    <LegalPage title="Avis légal" current="/avis-legal"><AvisLegal /></LegalPage>
  );
}
