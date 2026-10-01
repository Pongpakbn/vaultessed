// Discord OAuth2 helpers — Authorization Code flow, SERVER-SIDE ONLY.
//
// The client secret never leaves this process: token exchange happens
// exclusively inside route handlers (/api/integrations/discord/*), and
// nothing here is imported by client components. Scope is the minimum
// "identify" — no guilds, no messages, nothing beyond "who is this".
//
// All network functions take an injectable `fetch` so unit tests run
// without touching Discord.

import { randomBytes } from "node:crypto";

// ---------- Environment ----------

export type DiscordOAuthEnv = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

/** Shown when the OAuth routes run without complete credentials. */
export const DISCORD_OAUTH_NOT_CONFIGURED_MESSAGE =
  "Discord OAuth is not configured — set DISCORD_CLIENT_ID, " +
  "DISCORD_CLIENT_SECRET and DISCORD_REDIRECT_URI in .env.local";

/**
 * The server-side Discord credentials, or null when incomplete.
 * The redirect URI must EXACTLY match one registered in the Discord
 * Developer Portal (OAuth2 → Redirects).
 */
export function getDiscordOAuthEnv(
  env: Record<string, string | undefined> = process.env
): DiscordOAuthEnv | null {
  const clientId = env.DISCORD_CLIENT_ID?.trim();
  const clientSecret = env.DISCORD_CLIENT_SECRET?.trim();
  const redirectUri = env.DISCORD_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri };
}

/**
 * Base URL for redirects back into this app. Prefers the configured
 * NEXT_PUBLIC_APP_URL (correct behind proxies); falls back to the
 * request origin.
 */
export function resolveAppBase(origin: string): string {
  return process.env.NEXT_PUBLIC_APP_URL?.trim() || origin;
}

// ---------- CSRF state ----------

/** Cookie carrying the OAuth state between /start and /callback. */
export const OAUTH_STATE_COOKIE_NAME = "discord_oauth_state";

/** State is valid for one round trip — 10 minutes is plenty. */
export const OAUTH_STATE_COOKIE_MAX_AGE_SECONDS = 600;

/** Cryptographically random, unguessable state value. */
export function generateOAuthState(): string {
  return randomBytes(16).toString("hex");
}

// ---------- Errors ----------

export type DiscordOAuthErrorKind =
  | "exchange_failed"
  | "profile_failed"
  | "invalid_profile";

export class DiscordOAuthError extends Error {
  readonly kind: DiscordOAuthErrorKind;

  constructor(kind: DiscordOAuthErrorKind, message: string) {
    super(message);
    this.name = "DiscordOAuthError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to DiscordOAuthError. */
export function isDiscordOAuthError(
  error: unknown
): error is DiscordOAuthError {
  return error instanceof DiscordOAuthError;
}

// ---------- Authorization URL ----------

/** The consent-screen URL — scope is exactly "identify". */
export function buildDiscordAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL("https://discord.com/oauth2/authorize");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "identify");
  url.searchParams.set("state", params.state);
  return url.toString();
}

// ---------- Token exchange (secret used here only) ----------

export type DiscordTokenResponse = {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  scope: string;
};

/**
 * Exchanges the authorization code for an access token. Runs on the
 * server with the client secret — the code and secret are never put in
 * a URL, logged, or returned to the browser.
 */
export async function exchangeDiscordCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<DiscordTokenResponse> {
  const doFetch = params.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    client_id: params.clientId,
    client_secret: params.clientSecret,
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
  });

  const response = await doFetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!response.ok) {
    // Status only — never echo the code, secret, or response body.
    throw new DiscordOAuthError(
      "exchange_failed",
      `Discord token exchange failed (HTTP ${response.status})`
    );
  }
  return (await response.json()) as DiscordTokenResponse;
}

// ---------- Identity ----------

export type DiscordUserProfile = {
  id: string;
  username: string;
  globalName: string | null;
};

/** Discord user ids are numeric snowflakes — sanity-check the shape. */
const DISCORD_ID_RE = /^\d{1,25}$/;

/**
 * Fetches the Discord user behind the access token. Only `identify`
 * scope data is requested: id, username, global_name.
 */
export async function fetchDiscordUserProfile(
  accessToken: string,
  fetchImpl: typeof fetch = fetch
): Promise<DiscordUserProfile> {
  const response = await fetchImpl("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new DiscordOAuthError(
      "profile_failed",
      `Discord profile fetch failed (HTTP ${response.status})`
    );
  }

  const data = (await response.json()) as {
    id?: unknown;
    username?: unknown;
    global_name?: unknown;
  };
  const id = typeof data.id === "string" ? data.id : "";
  if (!DISCORD_ID_RE.test(id)) {
    throw new DiscordOAuthError(
      "invalid_profile",
      "Discord returned an unusable user id"
    );
  }
  return {
    id,
    username: typeof data.username === "string" ? data.username : "",
    globalName: typeof data.global_name === "string" ? data.global_name : null,
  };
}
