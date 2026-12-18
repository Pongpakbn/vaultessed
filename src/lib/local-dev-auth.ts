// Local-only sign-in switch for testing against the Supabase that `supabase start` runs on this machine.
//
// The real sign-in is the Workspace hub (@pongpakbn/auth), which only knows the production project and the
// production URL. To walk the app end to end on a local database, set LOCAL_DEV_AUTH=1 in .env.local together with
// LOCAL_DEV_AUTH_EMAIL / LOCAL_DEV_AUTH_PASSWORD of a user that exists in the LOCAL Supabase. Everyone who opens the
// app then acts as that user. Remove the three lines and the hub sign-in is back, unchanged.
//
// Three locks keep it from ever running anywhere real:
//   1. never in a production build (NODE_ENV === "production");
//   2. only when NEXT_PUBLIC_SUPABASE_URL points at localhost / 127.0.0.1 / [::1];
//   3. off unless LOCAL_DEV_AUTH is exactly "1".
import type { AuthUser } from "@pongpakbn/auth";

export type LocalDevToken = { accessToken: string; expiresAt: number; user: AuthUser };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function supabaseUrl(): URL | null {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
  } catch {
    return null;
  }
}

/** True only for a non-production run whose Supabase is on this machine and that opted in with LOCAL_DEV_AUTH=1. */
export function isLocalDevAuth(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.LOCAL_DEV_AUTH !== "1") return false;
  const url = supabaseUrl();
  return url !== null && LOCAL_HOSTS.has(url.hostname);
}

let cached: LocalDevToken | null = null;
let inFlight: Promise<LocalDevToken> | null = null;

async function signIn(): Promise<LocalDevToken> {
  const url = supabaseUrl();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const email = process.env.LOCAL_DEV_AUTH_EMAIL;
  const password = process.env.LOCAL_DEV_AUTH_PASSWORD;
  if (!url || !key || !email || !password) {
    throw new Error("LOCAL_DEV_AUTH needs LOCAL_DEV_AUTH_EMAIL and LOCAL_DEV_AUTH_PASSWORD in .env.local");
  }
  const response = await fetch(new URL("/auth/v1/token?grant_type=password", url), {
    method: "POST",
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Local Supabase refused the LOCAL_DEV_AUTH sign-in (${response.status})`);
  const body = (await response.json()) as {
    access_token: string;
    expires_at?: number;
    expires_in?: number;
    user: { id: string; email?: string; user_metadata?: { display_name?: string; username?: string } };
  };
  const expiresAt = body.expires_at ? body.expires_at * 1000 : Date.now() + (body.expires_in ?? 3600) * 1000;
  return {
    accessToken: body.access_token,
    expiresAt,
    user: {
      id: body.user.id,
      email: body.user.email,
      username: body.user.user_metadata?.username,
      displayName: body.user.user_metadata?.display_name,
    },
  };
}

/** The local test user's token, signed in once and reused until a minute before it expires. */
export async function getLocalDevToken(): Promise<LocalDevToken> {
  if (!isLocalDevAuth()) throw new Error("LOCAL_DEV_AUTH is not enabled");
  if (cached && cached.expiresAt - 60_000 > Date.now()) return cached;
  inFlight ??= signIn()
    .then((token) => (cached = token))
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** Test seam: forget the cached token. */
export function resetLocalDevToken(): void {
  cached = null;
  inFlight = null;
}
