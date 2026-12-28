import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE } from "@/lib/site";
import { Measure } from "@/components/Measure";
import { ErrorWatch } from "@/components/ErrorWatch";
import { PwaRegister } from "@/components/Pwa";
import { THEME_BOOT } from "@/lib/theme";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: "I AM NUTRITION : mange selon tes besoins", template: "%s | I AM NUTRITION" },
  description: SITE.description,
  openGraph: { type: "website", locale: "fr_CA", siteName: "I AM NUTRITION", url: SITE.url },
  twitter: { card: "summary_large_image" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "I AM", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#12372a", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr-CA" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} /></head>
      <body className="min-h-dvh">{children}<ErrorWatch /><PwaRegister /><Measure /></body>
    </html>
  );
}
