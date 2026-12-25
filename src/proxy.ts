import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, readSession, staffMay } from "@/lib/session";

const PUBLIC_PATHS = ["/login", "/api/auth/login"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value);

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", req.url);
    return NextResponse.redirect(loginUrl);
  }

  // Staff logins work in Expense Management and nowhere else.
  if (session.role === "staff" && !staffMay(pathname)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ message: "This login can only open Expense Management." }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/expenses", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match everything except:
     * - _next/static, _next/image (build assets)
     * - favicon.ico and other static files in /public
     */
    "/((?!_next/static|_next/image|favicon.ico|assets).*)",
  ],
};
