// Route protection + Supabase session refresh. In Next.js 16 this file
// is the Proxy (formerly "Middleware") — it runs before every matched
// request.
//
//   • Signed-out users hitting app pages are redirected to /login
//     (with ?next= so login can bring them back).
//   • Signed-in users hitting /login or /register are sent to /.
//   • /auth/callback is excluded — it exchanges its own code.
//   • Without Supabase credentials (pure frontend demo) nothing is
//     protected OUTSIDE production: login would be impossible, so the
//     app stays browsable. A production build missing its env vars
//     fails closed instead — app pages redirect to /login rather than
//     silently becoming public (data is RLS-safe either way).

import { NextResponse, type NextRequest } from "next/server";

import { buildCsp, createNonce } from "@/lib/csp";
import { getSupabaseEnv, isSupabaseConfigured } from "@/lib/supabase/env";
import { updateSession } from "@/lib/supabase/server";

/** App pages that require a signed-in user. */
const PROTECTED_EXACT = ["/"];
const PROTECTED_PREFIXES = [
  "/expenses",
  "/incomes",
  "/bills",
  "/budgets",
  "/pending",
  "/settings",
  "/design-system",
  "/statements",
  "/accounts",
  "/balance-review",
];

/** Pages meant only for signed-out users. */
const AUTH_PAGES = ["/login", "/register", "/forgot-password"];

function matches(pathname: string, exact: string[], prefixes: string[]): boolean {
  return (
    exact.includes(pathname) ||
    prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  );
}

/** Login redirect that remembers where the user was headed. */
function redirectToLogin(request: NextRequest, pathname: string): NextResponse {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  if (pathname !== "/" || request.nextUrl.search) loginUrl.searchParams.set("next", pathname + request.nextUrl.search);
  return NextResponse.redirect(loginUrl);
}

export async function proxy(request: NextRequest) {
  const csp = buildCsp({
    nonce: createNonce(),
    supabaseUrl: getSupabaseEnv()?.url ?? null,
    isDev: process.env.NODE_ENV === "development",
  });
  // Next reads the nonce from the request's CSP header and stamps it
  // on its own scripts; the browser enforces the response header.
  const { response, user } = await updateSession(request, {
    "Content-Security-Policy": csp,
  });
  response.headers.set("Content-Security-Policy", csp);

  if (!isSupabaseConfigured) {
    if (process.env.NODE_ENV !== "production") return response;
    // Production without credentials: fail closed. The login page
    // renders its "Supabase not configured" notice instead.
    const { pathname } = request.nextUrl;
    if (matches(pathname, PROTECTED_EXACT, PROTECTED_PREFIXES)) {
      return redirectToLogin(request, pathname);
    }
    return response;
  }

  const { pathname } = request.nextUrl;
  const isProtected = matches(pathname, PROTECTED_EXACT, PROTECTED_PREFIXES);
  const isAuthPage = matches(pathname, AUTH_PAGES, []);

  // Not signed in → go log in first, remembering where they were headed.
  if (isProtected && !user) {
    return redirectToLogin(request, pathname);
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
