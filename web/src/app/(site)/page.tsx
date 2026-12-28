import type { Metadata } from "next";
import { DaySection } from "@/components/home/DaySection";
import { HomeFaq, HomePricing } from "@/components/home/HomeClosing";
import { HomeV5 } from "@/components/home/v5/HomeV5";
import { HomeMotion } from "@/components/home/HomeMotion";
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
      <HomeMotion>
        <HomeV5
          shop={<><DaySection /><SupplementsSection /></>}
          plans={<><Testimonials /><HomePricing /></>}
          faq={<HomeFaq />}
        />
      </HomeMotion>
    </>
  );
}
