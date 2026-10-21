import { FinalStepSection } from "@/components/FinalStepSection";
import { HeroCarousel } from "@/components/hero/HeroCarousel";
import { JourneySection } from "@/components/JourneySection";
import { PricingSection } from "@/components/PricingSection";
import { PocketFeaturesSection } from "@/components/PocketFeaturesSection";
import { SupplementsSection } from "@/components/SupplementsSection";

export default function Home() {
  return (
    <>
      <HeroCarousel />

      <PocketFeaturesSection />

      <JourneySection />

      <SupplementsSection />

      <PricingSection />

      <FinalStepSection />
    </>
  );
}
