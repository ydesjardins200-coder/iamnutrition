import Image from "next/image";
import Link from "next/link";
import landscape from "@/assets/home/hero_paysage.jpg";
import { Faq } from "@/components/Faq";
import { HeroCarousel } from "@/components/hero/HeroCarousel";
import { JourneySection } from "@/components/JourneySection";
import { PocketFeaturesSection } from "@/components/PocketFeaturesSection";
import { PlanCards } from "@/components/PlanCards";
import { SupplementsSection } from "@/components/SupplementsSection";

export default function Home() {
  return (
    <>
      <HeroCarousel />

      <PocketFeaturesSection />

      <JourneySection />

      <SupplementsSection />

      {/* Pricing */}
      <section className="container-site pt-20" aria-labelledby="forfaits">
        <h2 id="forfaits" className="text-3xl font-bold sm:text-4xl">Des forfaits qui s&apos;adaptent à tes objectifs</h2>
        <div className="mt-8"><PlanCards withFree /></div>
      </section>

      {/* FAQ + closing photo */}
      <section className="container-site mt-16 grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div className="rounded-[28px] bg-spruce p-6 text-white sm:p-8" aria-labelledby="faq">
          <h2 id="faq" className="mb-3 text-2xl font-bold">Questions fréquentes</h2>
          <Faq dark />
        </div>
        <div className="relative min-h-80 overflow-hidden rounded-[28px]">
          <Image src={landscape} alt="Randonneuse qui contemple les montagnes" fill sizes="(min-width:1024px) 50vw, 100vw" className="scale-110 object-cover blur-[2px]" />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(18,55,42,0.05)_0%,rgba(18,55,42,0.85)_100%)]" />
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-4 p-6 text-white sm:p-8">
            <h2 className="text-3xl font-bold">Tes besoins en deux minutes. Gratuitement.</h2>
            <Link href="/calculateur" className="btn-light !px-6 !py-3">Calculer mes besoins</Link>
          </div>
        </div>
      </section>
    </>
  );
}
