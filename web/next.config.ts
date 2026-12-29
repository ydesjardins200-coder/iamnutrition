import type { NextConfig } from "next";

// All /api/* calls go through Next (same-origin) to the Railway API.
// That way the httpOnly cookie "iam_session" is set on the site's domain (SameSite=Lax, no CORS).
const apiUrl = (process.env.API_URL ?? "http://localhost:5080").replace(/\/$/, "");
const dev = process.env.NODE_ENV !== "production";

// Content Security Policy: only our own scripts, styles, images and API. Next.js needs inline scripts and styles.
// The one outside party is Stripe, for the payment fields shown inside our pages (Stripe.js, its frames, Link):
// the list is the one Stripe documents (docs.stripe.com/security/guide#content-security-policy). It includes
// maps.googleapis.com, which Stripe's address field uses to complete a delivery address as it is typed.
const stripeJs = "https://js.stripe.com https://*.js.stripe.com";
// Audience measurement (Google Tag Manager, Analytics, Ads): allowed only when a container is configured for this
// build. It still loads only after the visitor's consent, and never in the member's app (see src/lib/measure.ts).
const gtm = /^GTM-[A-Z0-9]+$/.test((process.env.NEXT_PUBLIC_GTM_ID ?? "").trim());
const google = { script: " https://www.googletagmanager.com https://*.googleadservices.com https://*.google.com https://googleads.g.doubleclick.net",
  img: " https://www.googletagmanager.com https://*.google-analytics.com https://*.g.doubleclick.net https://*.google.com https://*.google.ca",
  connect: " https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.g.doubleclick.net https://*.google.com https://pagead2.googlesyndication.com",
  frame: " https://td.doubleclick.net https://www.googletagmanager.com" };
// Signing in with Google or Apple: their sign-in script and window, only when the provider is configured for this build.
const withGoogle = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "").trim().length > 0;
const withApple = (process.env.NEXT_PUBLIC_APPLE_SERVICES_ID ?? "").trim().length > 0;
const social = { script: `${withGoogle ? " https://accounts.google.com/gsi/client" : ""}${withApple ? " https://appleid.cdn-apple.com" : ""}`,
  connect: `${withGoogle ? " https://accounts.google.com/gsi/" : ""}${withApple ? " https://appleid.apple.com" : ""}`,
  frame: `${withGoogle ? " https://accounts.google.com/gsi/" : ""}${withApple ? " https://appleid.apple.com" : ""}` };
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""} ${stripeJs} https://checkout.stripe.com https://maps.googleapis.com${gtm ? google.script : ""}${social.script}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://*.stripe.com https://*.link.com${gtm ? google.img : ""}`,
  "font-src 'self' data:",
  `connect-src 'self' https://api.stripe.com https://checkout.stripe.com https://maps.googleapis.com https://link.com https://*.link.com${gtm ? google.connect : ""}${social.connect}`,
  "media-src 'self' blob:",
  "worker-src 'self'",
  "manifest-src 'self'",
  `frame-src ${stripeJs} https://hooks.stripe.com https://checkout.stripe.com https://link.com https://*.link.com${gtm ? google.frame : ""}${social.frame}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Camera: barcode scan and meal photo; microphone: « Dis-le en une phrase » (dictation). Our own pages only.
  // payment: Apple Pay and Google Pay in Stripe's payment page.
  { key: "Permissions-Policy", value: 'camera=(self), microphone=(self), geolocation=(), payment=(self "https://js.stripe.com" "https://checkout.stripe.com"), usb=(), interest-cohort=()' },
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // The commit Netlify builds: an error report says which version of the site broke.
  // API_ORIGIN: the address used above, for the pages the server writes itself (lib/server.ts).
  env: { NEXT_PUBLIC_RELEASE: (process.env.COMMIT_REF ?? "").slice(0, 7), API_ORIGIN: apiUrl },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
  // The features page repeated Nutrition and Exercice: one address per subject for search engines.
  async redirects() {
    return [{ source: "/fonctionnalites", destination: "/nutrition", permanent: true }];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/aliments/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/recettes/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
  poweredByHeader: false,
};

export default nextConfig;
