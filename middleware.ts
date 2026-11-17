import { NextResponse, type NextRequest } from "next/server";

// Lightweight gate: pages need a session cookie. Full session validation
// (database lookup, roles, scopes) happens in every page and API handler.
export function middleware(req: NextRequest) {
  const hasSession = req.cookies.has("ihhn_session");
  if (!hasSession) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    if (req.nextUrl.pathname !== "/") url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|login|_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
