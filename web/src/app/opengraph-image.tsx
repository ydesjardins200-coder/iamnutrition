import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "I AM NUTRITION : Mange. Bouge. Complète. Un seul plan.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Social share image (built once, at build time): the promise of the plan on the left, the photo of the home page on the right.
export default async function OgImage() {
  const photo = await readFile(join(process.cwd(), "src/assets/home/partage-hero.jpg"));
  const src = `data:image/jpeg;base64,${photo.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#12372a", color: "white" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 700, padding: "0 70px" }}>
          <div style={{ display: "flex", fontSize: 30, color: "#d6ebc4", fontWeight: 700, letterSpacing: 4 }}>I AM NUTRITION</div>
          <div style={{ display: "flex", flexDirection: "column", fontSize: 70, fontWeight: 800, lineHeight: 1.06, marginTop: 30 }}>
            <span>Mange. Bouge.</span>
            <span>Complète.</span>
            <span style={{ color: "#a5dc88" }}>Un seul plan.</span>
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#d6ebc4", marginTop: 30, lineHeight: 1.35 }}>Ton assiette, ton entraînement et tes suppléments, au même endroit.</div>
        </div>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- drawn into the share image, not an HTML page */}
        <img src={src} width={500} height={630} style={{ objectFit: "cover" }} />
      </div>
    ),
    size,
  );
}
