// Route protection + Supabase session refresh. In Next.js 16 this file
// is the Proxy (formerly "Middleware") — it runs before every matched
// request.
//
//   • Signed-out users hitting app pages are redirected to /login
//     (with ?next= so login can bring them back).
//   • Signed-in users hitting /login or /register are sent to /.
//   • /auth/callback is excluded — it exchanges its own code.
//   • Without Supabase credentials (pure frontend demo) nothing is
//     protected: login would be impossible, so the app stays browsable.

import { NextResponse, type NextRequest } from "next/server";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import { updateSession } from "@/lib/supabase/server";

/** App pages that require a signed-in user. */
const PROTECTED_EXACT = ["/"];
const PROTECTED_PREFIXES = [
  "/expenses",
  "/incomes",
  "/bills",
  "/budgets",
  "/settings",
];

/** Pages meant only for signed-out users. */
const AUTH_PAGES = ["/login", "/register"];

function matches(pathname: string, exact: string[], prefixes: string[]): boolean {
  return (
    exact.includes(pathname) ||
    prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  );
}

export async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request);

  if (!isSupabaseConfigured) return response;

  const { pathname } = request.nextUrl;
  const isProtected = matches(pathname, PROTECTED_EXACT, PROTECTED_PREFIXES);
  const isAuthPage = matches(pathname, AUTH_PAGES, []);

  // Not signed in → go log in first, remembering where they were headed.
  if (isProtected && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    if (pathname !== "/") loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Already signed in → auth pages have nothing to offer.
  if (isAuthPage && user) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return NextResponse.redirect(homeUrl);
  }

  return response;
}

// Everything except Next internals, static assets, the auth callback
// route (it manages its own code exchange), and the LINE webhook (it
// authenticates via LINE's HMAC signature, not a user session).
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|auth/callback|api/line/webhook|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
