import type { MetadataRoute } from "next";

// PWA: installable to the home screen (needed for Web Push on iPhone).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "I AM NUTRITION",
    short_name: "I AM",
    start_url: "/app",
    display: "standalone",
    background_color: "#f7f8f5",
    theme_color: "#2e7d32",
    lang: "fr-CA",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
