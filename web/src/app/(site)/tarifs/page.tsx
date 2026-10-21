import type { Metadata } from "next";
import { Suspense } from "react";
import { TarifsPage } from "@/components/tarifs/TarifsPage";
import { CancelNotice } from "./CancelNotice";

export const metadata: Metadata = {
  title: "Tarifs",
  description: "Gratuit pour commencer. Premium à 9,99 $ par mois, 49,99 $ pour 6 mois ou 79,99 $ pour 12 mois, taxes en sus. Annulable en tout temps.",
};

export default function PricingPage() {
  return <TarifsPage notice={<Suspense><CancelNotice /></Suspense>} />;
}
