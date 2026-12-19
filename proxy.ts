import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/jwt";

/**
 * Route protection (Next.js 16 "proxy", formerly middleware).
 * Fast cookie/JWT gate only — pages re-check the live DB user (status, onboarding, maintenance).
 */
const PROTECTED = ["/lobby", "/chat", "/matches", "/onboarding", "/profile", "/admin"];
const AUTH_PAGES = ["/login", "/signup"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (PROTECTED.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    if (!session) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    if (pathname.startsWith("/admin") && session.role !== "ADMIN") {
      return NextResponse.redirect(new URL("/lobby", req.url));
    }
  }

  if (session && AUTH_PAGES.includes(pathname)) {
    return NextResponse.redirect(new URL(session.role === "ADMIN" ? "/admin" : "/lobby", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|socket.io).*)"],
};
