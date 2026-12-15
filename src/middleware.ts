import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/** Provide navigation context only. Data access and API handlers enforce auth. */
export function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", request.nextUrl.pathname);
  // Preserve the selected host when returning to a finding after login.
  const host = request.nextUrl.searchParams.get("host");
  requestHeaders.set("x-return-path", request.nextUrl.pathname +
    (host ? `?host=${encodeURIComponent(host)}` : ""));

  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static files and images.
     */
    "/((?!api/imports/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
