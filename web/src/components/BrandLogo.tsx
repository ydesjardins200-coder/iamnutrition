/**
 * I AM NUTRITION logo, redrawn as a vector from the official file (leaf + "IAM" + "NUTRITION").
 * - full: original proportions (large sizes: hero, PDF, pages).
 * - compact: same mark, "NUTRITION" enlarged to stay legible at header size.
 */
const SPRUCE = "#15362b";
const LEAF = "#3e8e41";
const VEIN = "#d6ebc4";

export function BrandLogo({
  variant = "compact", light = false, height = 40, className = "", title = "I AM NUTRITION",
}: { variant?: "full" | "compact"; light?: boolean; height?: number; className?: string; title?: string }) {
  const ink = light ? "#ffffff" : SPRUCE;
  const compact = variant === "compact";
  // viewBox cropped to the content; compact = taller NUTRITION text, closer to IAM.
  const vb = compact ? "214 50 1214 760" : "214 50 1214 676";
  const [, , w, h] = vb.split(" ").map(Number);
  return (
    <svg viewBox={vb} height={height} width={(height * w) / h} role="img" aria-label={title} className={`${light ? "" : "brand-ink "}${className}`}>
      <title>{title}</title>
      {/* Leaf */}
      <path d="M226 228C224 128 292 84 378 60 371 170 318 214 226 228Z" fill={LEAF} />
      <path d="M229 226C262 178 300 146 346 113" stroke={VEIN} strokeWidth="11" strokeLinecap="round" fill="none" />
      {/* I */}
      <rect x="224" y="260" width="132" height="320" fill={ink} />
      {/* A */}
      <path fillRule="evenodd" fill={ink}
        d="M444 580 588 260H724L868 580H730L708 522H594L572 580ZM626 422H680L654 342Z" />
      {/* M */}
      <path fill={ink} d="M918 580V260H1058L1168 418 1278 260H1418V580H1288V436L1198 564H1138L1048 436V580Z" />
      {/* NUTRITION */}
      {compact ? (
        <text x="224" y="770" fill={ink} fontFamily="'Hanken Grotesk Variable', 'Hanken Grotesk', Arial, sans-serif" fontWeight="500"
          fontSize="150" textLength="1194" lengthAdjust="spacing">NUTRITION</text>
      ) : (
        <text x="224" y="712" fill={ink} fontFamily="'Hanken Grotesk Variable', 'Hanken Grotesk', Arial, sans-serif" fontWeight="400"
          fontSize="86" textLength="706" lengthAdjust="spacing">NUTRITION</text>
      )}
    </svg>
  );
}

/** Mark alone (favicon, app icon): the leaf on a spruce background. */
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden>
      <rect width="64" height="64" rx="14" fill={SPRUCE} />
      <path d="M16 50C15 30 28 20 50 14 48 37 37 47 16 50Z" fill={LEAF} />
      <path d="M17 49C24 39 32 32 42 25" stroke={VEIN} strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}
