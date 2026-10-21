import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: "I AM NUTRITION : mange selon tes besoins", template: "%s | I AM NUTRITION" },
  description: SITE.description,
  openGraph: { type: "website", locale: "fr_CA", siteName: "I AM NUTRITION", url: SITE.url },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/icon.svg" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "I AM NUTRITION", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#12372a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr-CA">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
