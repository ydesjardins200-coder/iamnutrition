import { NextResponse, type NextRequest } from "next/server";

// Quick guard: no session cookie → login page. The API checks the session and roles on every call.
export function middleware(req: NextRequest) {
  if (!req.cookies.has("iam_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/connexion";
    url.searchParams.set("suivant", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/app/:path*", "/pro/:path*"] };
