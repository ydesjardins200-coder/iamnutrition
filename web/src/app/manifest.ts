import type { MetadataRoute } from "next";

// PWA: installable to the home screen (app icon, full screen, opens on "Aujourd'hui").
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: "I AM NUTRITION",
    short_name: "I AM",
    description: "Ton journal, tes plans de repas et tes progrès, selon tes besoins.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#f4f7f1",
    theme_color: "#12372a",
    lang: "fr-CA",
    categories: ["health", "food", "fitness"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Ajouter un aliment", short_name: "Ajouter", url: "/app/journal?ajouter=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Ajouter une pesée", short_name: "Pesée", url: "/app/progres?pesee=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Plans de repas", short_name: "Plans", url: "/app/plans", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
