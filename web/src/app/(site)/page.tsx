import type { Metadata } from "next";
import { DaySection } from "@/components/home/DaySection";
import { GoalsSection } from "@/components/home/GoalsSection";
import { FinalCta, HomeFaq, HomePricing, MethodSection } from "@/components/home/HomeClosing";
import { HomeHero } from "@/components/home/HomeHero";
import { PillarBar, TrustRow } from "@/components/home/HomeIntro";
import { HomeMotion } from "@/components/home/HomeMotion";
import { Pillars } from "@/components/home/Pillars";
import { Testimonials } from "@/components/home/Testimonials";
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
      {/* Order of the page: hero and its four boxes, the three parts of the plan, a day, the shop, goals, method, plans, questions. */}
      <HomeMotion>
        <HomeHero />
        <PillarBar />
        <TrustRow />
        <Pillars />
        <DaySection />
        {/* Below the fold: the browser skips layout and paint until it comes near the screen (same HTML for search engines). */}
        <div className="[content-visibility:auto] [contain-intrinsic-size:auto_900px]"><SupplementsSection /></div>
        <GoalsSection />
        <MethodSection />
        <Testimonials />
        <HomePricing />
        <HomeFaq />
        <FinalCta />
      </HomeMotion>
    </>
  );
}
