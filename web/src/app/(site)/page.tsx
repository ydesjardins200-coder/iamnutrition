import type { Metadata } from "next";
import { FinalStepSection } from "@/components/FinalStepSection";
import { HeroCarousel } from "@/components/hero/HeroCarousel";
import { JourneySection } from "@/components/JourneySection";
import { PricingSection } from "@/components/PricingSection";
import { PocketFeaturesSection } from "@/components/PocketFeaturesSection";
import { SupplementsSection } from "@/components/SupplementsSection";
import { PLANS } from "@/lib/format";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/** Structured data for search engines: the organization, the site and the app with its real prices (no ratings). */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${SITE.url}/#org`, name: SITE.name, url: SITE.url, logo: `${SITE.url}/icons/icon-512.png` },
    { "@type": "WebSite", "@id": `${SITE.url}/#site`, name: SITE.name, url: SITE.url, inLanguage: "fr-CA", publisher: { "@id": `${SITE.url}/#org` } },
    {
      "@type": "SoftwareApplication", name: SITE.name, url: SITE.url, applicationCategory: "HealthApplication", operatingSystem: "Web, iOS, Android",
      inLanguage: "fr-CA", description: SITE.description, publisher: { "@id": `${SITE.url}/#org` },
      offers: [
        { "@type": "Offer", name: "Gratuit", price: "0", priceCurrency: "CAD" },
        ...PLANS.map((p) => ({ "@type": "Offer", name: `Premium ${p.label}`, price: p.price.replace(/[^\d,]/g, "").replace(",", "."), priceCurrency: "CAD" })),
      ],
    },
  ],
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <HeroCarousel />

      {/* Below the fold: the browser skips layout and paint until they come near the screen (same HTML for search engines). */}
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_1100px]"><PocketFeaturesSection /></div>
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_1400px]"><JourneySection /></div>
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_900px]"><SupplementsSection /></div>
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_900px]"><PricingSection /></div>
      <div className="[content-visibility:auto] [contain-intrinsic-size:auto_600px]"><FinalStepSection /></div>
    </>
  );
}
