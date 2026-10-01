// GET /api/integrations/discord/start
//
// Kicks off the Discord OAuth2 Authorization Code flow:
//   1. requires a signed-in Supabase session,
//   2. stores a random `state` in an httpOnly cookie (CSRF guard),
//   3. redirects to Discord's consent screen with scope "identify".
//
// The client secret is never involved here — it is used only by the
// callback route's server-side token exchange.

import { NextResponse } from "next/server";

import {
  buildDiscordAuthorizeUrl,
  generateOAuthState,
  getDiscordOAuthEnv,
  OAUTH_STATE_COOKIE_MAX_AGE_SECONDS,
  OAUTH_STATE_COOKIE_NAME,
  resolveAppBase,
} from "@/lib/discord-oauth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const base = resolveAppBase(new URL(request.url).origin);

  // Account linking is meaningless without a session — send the user
  // to log in and come straight back here.
  let user = null;
  try {
    const supabase = await createSupabaseServerClient();
    ({ data: { user } } = await supabase.auth.getUser());
  } catch {
    user = null; // Supabase not configured (demo mode) — no accounts to link
  }
  if (!user) {
    const loginUrl = new URL(`${base}/login`);
    loginUrl.searchParams.set("next", "/settings/integrations");
    return NextResponse.redirect(loginUrl);
  }

  const oauthEnv = getDiscordOAuthEnv();
  if (!oauthEnv) {
    return NextResponse.redirect(
      `${base}/settings/integrations?discord=not_configured`
    );
  }

  const state = generateOAuthState();
  const authorizeUrl = buildDiscordAuthorizeUrl({
    clientId: oauthEnv.clientId,
    redirectUri: oauthEnv.redirectUri,
    state,
  });

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true, // JavaScript can never read the state
    sameSite: "lax", // survives the top-level redirect back from Discord
    secure: process.env.NODE_ENV === "production",
    maxAge: OAUTH_STATE_COOKIE_MAX_AGE_SECONDS,
    path: "/",
  });
  return response;
}
