import { ImageResponse } from "next/og";

export const alt = "I AM NUTRITION : mange selon tes besoins, pas selon une diète.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Social share image: the macro plate + the promise.
export default function OgImage() {
  const r = 140, c = 2 * Math.PI * r;
  const seg = [["#3e8e41", 0.23], ["#e9a23b", 0.5], ["#b993c2", 0.27]] as const;
  let off = 0;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#12372a", color: "white", padding: 80, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 640 }}>
          <div style={{ fontSize: 34, color: "#d6ebc4", fontWeight: 700 }}>I AM nutrition</div>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, marginTop: 28 }}>Mange selon tes besoins, pas selon une diète.</div>
          <div style={{ fontSize: 30, color: "#d6ebc4", marginTop: 28 }}>Calories, macros et plan de repas, calculés pour toi.</div>
        </div>
        <svg width="340" height="340" viewBox="0 0 340 340">
          {seg.map(([color, f]) => {
            const len = f * c - 6;
            const el = <circle key={color} cx="170" cy="170" r={r} fill="none" stroke={color} strokeWidth="44" strokeDasharray={`${len} ${c}`} strokeDashoffset={-off} transform="rotate(-90 170 170)" />;
            off += f * c;
            return el;
          })}
        </svg>
      </div>
    ),
    size,
  );
}
