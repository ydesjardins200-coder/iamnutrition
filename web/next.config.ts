import type { NextConfig } from "next";

// All /api/* calls go through Next (same-origin) to the Railway API.
// That way the httpOnly cookie "iam_session" is set on the site's domain (SameSite=Lax, no CORS).
const apiUrl = (process.env.API_URL ?? "http://localhost:5080").replace(/\/$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
  poweredByHeader: false,
};

export default nextConfig;
