import { revokeAllSessions } from "@pongpakbn/auth/next";
import { describe, expect, it } from "vitest";

import { withRevokeApiKey } from "./revoke-api-key";

const ISSUER = "https://identity.supabase.co";
const SUPABASE = { url: ISSUER, publishableKey: "publishable-test-key" };

/** Answers like Supabase: no `apikey` header, no service. */
const supabaseGateway: typeof fetch = async (_input, init) =>
  new Response(null, { status: new Headers(init?.headers).has("apikey") ? 204 : 401 });

describe("sign out reaches Supabase with the API key", () => {
  it("is refused without it, which is what the live site did", async () => {
    await expect(revokeAllSessions({ issuerUrl: ISSUER, accessToken: "token", fetch: supabaseGateway })).resolves.toBe(false);
  });

  it("is accepted with it", async () => {
    const fetchWithKey = withRevokeApiKey(ISSUER, SUPABASE, supabaseGateway);
    await expect(revokeAllSessions({ issuerUrl: `${ISSUER}/`, accessToken: "token", fetch: fetchWithKey })).resolves.toBe(true);
  });

  it("keeps the key away from another project and from other calls", async () => {
    const sent: boolean[] = [];
    const record: typeof fetch = async (_input, init) => {
      sent.push(new Headers(init?.headers).has("apikey"));
      return new Response(null, { status: 204 });
    };
    await withRevokeApiKey("https://other.supabase.co", SUPABASE, record)("https://other.supabase.co/auth/v1/logout");
    await withRevokeApiKey(ISSUER, SUPABASE, record)(`${ISSUER}/auth/v1/oauth/token`);
    await withRevokeApiKey(ISSUER, null, record)(`${ISSUER}/auth/v1/logout`);
    expect(sent).toEqual([false, false, false]);
  });
});
