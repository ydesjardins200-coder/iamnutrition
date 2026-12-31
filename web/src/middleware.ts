import { NextResponse, type NextRequest } from "next/server";

const SECRET = process.env.IAM_PROXY_SECRET ?? "";
/** The API's address, written at build time (next.config.ts). */
const API = process.env.API_ORIGIN ?? "";

export function middleware(req: NextRequest) {
  // /api is relayed to the API: tell it who the visitor is (rate limits), with a secret it trusts.
  // Whatever the visitor sent in these headers is dropped first.
  if (req.nextUrl.pathname.startsWith("/api/")) {
    const headers = new Headers(req.headers);
    headers.delete("x-iam-proxy-secret");
    headers.delete("x-iam-client-ip");
    if (SECRET) {
      const ip = req.headers.get("x-nf-client-connection-ip") ?? req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
      if (ip) { headers.set("x-iam-proxy-secret", SECRET); headers.set("x-iam-client-ip", ip); }
    }
    // Straight to the API from here. Left to next.config.ts, the call goes through a server function first: a second and a half more
    // when it was asleep, which is what the first call of the day meets.
    if (API) return NextResponse.rewrite(new URL(req.nextUrl.pathname + req.nextUrl.search, API), { request: { headers }, headers: { "x-iam-relay": "edge" } });
    return NextResponse.next({ request: { headers } });
  }

  // Quick guard: no session cookie → login page. The API checks the session and roles on every call.
  if (!req.cookies.has("iam_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = ""; // the page's own parameters travel inside "suivant", not next to it
    url.searchParams.set("suivant", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*", "/pro/:path*", "/api/:path*"] };
