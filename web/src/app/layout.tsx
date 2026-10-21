import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "I AM NUTRITION", template: "%s · I AM NUTRITION" },
  description: "Nutrition, entraînement, habitudes et motivation. Un plan 100 % personnalisé, basé sur la science.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "I AM NUTRITION", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#2e7d32", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr-CA">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
