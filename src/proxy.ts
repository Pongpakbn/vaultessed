// Route protection + CSP. In Next.js 16 this file is the Proxy (formerly "Middleware").
//
//   • Every page needs a Workspace session (@pongpakbn/auth). Signed-out requests go to /auth/login, which sends the
//     person to the Workspace sign-in page and back to where they were headed.
//   • /auth/* and the old sign-in URLs stay public (the old ones redirect to /auth/login).
//   • WDS_AUTH_* not set: development stays open (browsable on sample data); production answers 503 (fail closed).
//   • The CSP nonce is made here and sent on the request (Next stamps its own scripts) and the response (browser enforces).

import { NextResponse, type NextRequest } from "next/server";
import { applyAuthCookies, authProxy, proxyPolicy } from "@pongpakbn/auth/next";
import type { ProjectAuthConfig } from "@pongpakbn/auth/config";

import { buildCsp, createNonce } from "@/lib/csp";
import { withRenewedCookies } from "@/lib/renewed-cookies";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { isLocalDevAuth } from "@/lib/local-dev-auth";
import { getAuthConfig } from "@/lib/workspace-auth";

export async function proxy(request: NextRequest) {
  const nonce = createNonce();
  const csp = buildCsp({
    nonce,
    supabaseUrl: getSupabaseEnv()?.url ?? null,
    isDev: process.env.NODE_ENV === "development",
  });
  // The API docs page ships its own policy (its viewer loads from a CDN); the nonce policy would block it.
  const ownsCsp = request.nextUrl.pathname === "/api/v1/docs";
  const withCsp = (response: NextResponse) => {
    if (!ownsCsp) response.headers.set("Content-Security-Policy", csp);
    return response;
  };
  const pass = (renewedCookies: readonly string[] = []) => {
    const headers = new Headers(request.headers);
    // The page rendered by this request must see the renewed token too, or it would send a signed-in person to sign in.
    if (renewedCookies.length) headers.set("cookie", withRenewedCookies(headers.get("cookie"), renewedCookies));
    if (!ownsCsp) headers.set("Content-Security-Policy", csp);
    return withCsp(NextResponse.next({ request: { headers } }));
  };
  const unavailable = () =>
    withCsp(new NextResponse("Sign-in is unavailable. Try again in a moment.", { status: 503, headers: { "Cache-Control": "no-store" } }));

  // Local testing switch (see local-dev-auth.ts): no hub sign-in, only ever against a Supabase on this machine.
  if (isLocalDevAuth()) return pass();

  let config: ProjectAuthConfig | null = null;
  try {
    config = getAuthConfig();
  } catch {
    return unavailable(); // set but invalid: never fall back to open
  }

  const mode = proxyPolicy(config, process.env.NODE_ENV);
  if (mode === "open") return pass();
  if (mode === "misconfigured" || !config) return unavailable();

  const result = await authProxy(request, config);
  switch (result.type) {
    case "next":
      return applyAuthCookies(pass(result.cookies), result.cookies) as NextResponse;
    case "redirect":
      return applyAuthCookies(withCsp(NextResponse.redirect(result.location!)), result.cookies) as NextResponse;
    case "deny":
      return applyAuthCookies(
        withCsp(new NextResponse("This account does not have access to vaultessed.", { status: 403, headers: { "Cache-Control": "no-store" } })),
        result.cookies,
      ) as NextResponse;
    default:
      return unavailable();
  }
}

// Everything except Next internals and static assets.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
