// GET /api/integrations/discord/callback
//
// Discord sends the user back here after the consent screen. Steps:
//   1. handle explicit cancellation (?error=access_denied),
//   2. verify `state` against the httpOnly cookie set by /start (CSRF),
//   3. require a signed-in session,
//   4. exchange code → access token (client secret, server-side only),
//   5. fetch the Discord identity, link it to the signed-in user's
//      profile (duplicate ids rejected by the DB's unique index),
//   6. redirect back to /settings/integrations with a result flag.
//
// The authorization code and tokens are never logged and never sent to
// the browser — only the final result flag is.

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";

import { isDiscordConnectionError, linkDiscordAccount } from "@/lib/data/discord-connection";
import {
  exchangeDiscordCode,
  fetchDiscordUserProfile,
  getDiscordOAuthEnv,
  OAUTH_STATE_COOKIE_NAME,
  resolveAppBase,
} from "@/lib/discord-oauth";
import { captureException } from "@/lib/monitoring";
import { getSupabaseServiceRoleClient } from "@/lib/supabase/service-role";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Result flags surfaced on /settings/integrations (Thai banners there). */
type CallbackFlag =
  | "linked"
  | "cancelled"
  | "invalid"
  | "state_mismatch"
  | "not_configured"
  | "already_used"
  | "error";

export async function GET(request: Request) {
  const base = resolveAppBase(new URL(request.url).origin);
  const { searchParams } = new URL(request.url);

  /** Redirects home with a flag and always clears the state cookie. */
  const backWith = (flag: CallbackFlag): NextResponse => {
    const response = NextResponse.redirect(
      `${base}/settings/integrations?discord=${flag}`
    );
    response.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    return response;
  };

  // The user pressed "Cancel" on Discord's consent screen.
  if (searchParams.get("error") === "access_denied") {
    return backWith("cancelled");
  }

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  if (!code || !state) {
    return backWith("invalid");
  }

  // CSRF guard: the state must match the httpOnly cookie from /start.
  const cookieStore = await cookies();
  const expectedState = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  if (!expectedState || expectedState !== state) {
    return backWith("state_mismatch");
  }

  const oauthEnv = getDiscordOAuthEnv();
  if (!oauthEnv) {
    return backWith("not_configured");
  }

  // Identity columns are server-managed (012 revokes them from the
  // authenticated role), so the link write runs on the service-role
  // client — checked up front, before the single-use code is spent.
  let service: SupabaseClient;
  try {
    service = getSupabaseServiceRoleClient();
  } catch {
    return backWith("not_configured");
  }

  // The link is written as the signed-in user — session required.
  let user: User | null = null;
  let supabase = null;
  try {
    supabase = await createSupabaseServerClient();
    ({ data: { user } } = await supabase.auth.getUser());
  } catch {
    user = null;
  }
  if (!user || !supabase) {
    const loginUrl = new URL(`${base}/login`);
    loginUrl.searchParams.set("next", "/settings/integrations");
    return NextResponse.redirect(loginUrl);
  }

  try {
    const token = await exchangeDiscordCode({ code, ...oauthEnv });
    const profile = await fetchDiscordUserProfile(token.access_token);
    await linkDiscordAccount(service, user.id, profile.id);
    return backWith("linked");
  } catch (error) {
    if (
      isDiscordConnectionError(error) &&
      error.kind === "already_linked_to_other"
    ) {
      return backWith("already_used");
    }
    // Monitoring: scrubbed name/message only — never the code/token.
    await captureException(error, { path: "discord_callback" });
    return backWith("error");
  }
}
