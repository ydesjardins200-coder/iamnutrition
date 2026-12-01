import type { Metadata } from "next";
import { AvisLegal } from "@/components/AvisLegal";

export const metadata: Metadata = {
  title: "Avis légal",
  description: "I AM NUTRITION ne remplace pas l'expertise et le jugement d'un professionnel de la santé.",
  alternates: { canonical: "/avis-legal" },
};

export default function AvisLegalPage() {
  return (
    <article className="container-site pb-10 pt-14 sm:pt-20">
      <h1 className="text-5xl font-extrabold">Avis légal</h1>
      <div className="prose-iam mt-10"><AvisLegal /></div>
    </article>
  );
}
