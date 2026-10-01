// Unit tests for the Discord OAuth helpers. `fetch` is injected, so
// nothing here touches Discord — the stub also lets tests assert the
// secret/code never leak into error messages.

import { describe, expect, it } from "vitest";

import {
  buildDiscordAuthorizeUrl,
  exchangeDiscordCode,
  fetchDiscordUserProfile,
  generateOAuthState,
  getDiscordOAuthEnv,
  isDiscordOAuthError,
  resolveAppBase,
} from "./discord-oauth";

/** Builds a fetch stub whose responses expose a working json(). */
function fetchStub(
  handler: (url: string) => { ok: boolean; status: number; payload: unknown }
): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const { ok, status, payload } = handler(String(input));
    return { ok, status, json: async () => payload };
  }) as unknown as typeof fetch;
}

const ENV = {
  DISCORD_CLIENT_ID: "client-id-1",
  DISCORD_CLIENT_SECRET: "client-secret-1",
  DISCORD_REDIRECT_URI: "http://localhost:4000/api/integrations/discord/callback",
};

// ---------- getDiscordOAuthEnv ----------

describe("getDiscordOAuthEnv", () => {
  it("returns the credentials when everything is set", () => {
    expect(getDiscordOAuthEnv(ENV)).toEqual({
      clientId: "client-id-1",
      clientSecret: "client-secret-1",
      redirectUri: ENV.DISCORD_REDIRECT_URI,
    });
  });

  it("returns null when any piece is missing or blank", () => {
    for (const broken of [
      {},
      { DISCORD_CLIENT_ID: "x" },
      { DISCORD_CLIENT_ID: "x", DISCORD_CLIENT_SECRET: "  " },
      { DISCORD_CLIENT_ID: "x", DISCORD_CLIENT_SECRET: "y" },
    ]) {
      expect(getDiscordOAuthEnv(broken)).toBeNull();
    }
  });
});

// ---------- state ----------

describe("generateOAuthState", () => {
  it("produces unguessable, unique hex values", () => {
    const first = generateOAuthState();
    const second = generateOAuthState();
    expect(first).toMatch(/^[0-9a-f]{32}$/);
    expect(second).toMatch(/^[0-9a-f]{32}$/);
    expect(first).not.toBe(second);
  });
});

// ---------- authorize URL ----------

describe("buildDiscordAuthorizeUrl", () => {
  it("requests exactly the identify scope with a code response", () => {
    const url = new URL(
      buildDiscordAuthorizeUrl({
        clientId: "client-id-1",
        redirectUri: ENV.DISCORD_REDIRECT_URI,
        state: "abc123",
      })
    );
    expect(url.origin + url.pathname).toBe("https://discord.com/oauth2/authorize");
    expect(url.searchParams.get("client_id")).toBe("client-id-1");
    expect(url.searchParams.get("redirect_uri")).toBe(ENV.DISCORD_REDIRECT_URI);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("scope")).toBe("identify");
    expect(url.searchParams.get("state")).toBe("abc123");
  });
});

// ---------- token exchange ----------

describe("exchangeDiscordCode", () => {
  it("posts the authorization-code grant and returns the token", async () => {
    let seenUrl: string | null = null;
    let seenBody: URLSearchParams | null = null;
    const capturingFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenBody = new URLSearchParams(String(init?.body));
      return {
        ok: true,
        status: 200,
        json: async () => ({
          access_token: "at-1",
          token_type: "Bearer",
          expires_in: 604800,
          refresh_token: "rt-1",
          scope: "identify",
        }),
      };
    }) as unknown as typeof fetch;

    const token = await exchangeDiscordCode({
      code: "the-code",
      clientId: "client-id-1",
      clientSecret: "client-secret-1",
      redirectUri: ENV.DISCORD_REDIRECT_URI,
      fetchImpl: capturingFetch,
    });

    expect(seenUrl).toBe("https://discord.com/api/oauth2/token");
    expect(token.access_token).toBe("at-1");
    expect(seenBody!.get("grant_type")).toBe("authorization_code");
    expect(seenBody!.get("code")).toBe("the-code");
    expect(seenBody!.get("client_secret")).toBe("client-secret-1");
    expect(seenBody!.get("redirect_uri")).toBe(ENV.DISCORD_REDIRECT_URI);
  });

  it("fails with HTTP status only — no code or secret in the message", async () => {
    const fetchImpl = fetchStub(() => ({
      ok: false,
      status: 400,
      payload: { error: "invalid_grant" },
    }));
    const assertion = expect(
      exchangeDiscordCode({
        code: "the-code",
        clientId: "client-id-1",
        clientSecret: "client-secret-1",
        redirectUri: ENV.DISCORD_REDIRECT_URI,
        fetchImpl,
      })
    ).rejects.toSatisfy((error: unknown) => {
      if (!isDiscordOAuthError(error) || error.kind !== "exchange_failed") {
        return false;
      }
      return (
        error.message.includes("400") &&
        !error.message.includes("the-code") &&
        !error.message.includes("client-secret-1")
      );
    });
    await assertion;
  });
});

// ---------- profile ----------

describe("fetchDiscordUserProfile", () => {
  it("returns id/username/global_name from /users/@me", async () => {
    const fetchImpl = fetchStub((url) => {
      expect(url).toBe("https://discord.com/api/users/@me");
      return {
        ok: true,
        status: 200,
        payload: { id: "1554535507684237375", username: "max", global_name: "Max" },
      };
    });
    const profile = await fetchDiscordUserProfile("at-1", fetchImpl);
    expect(profile).toEqual({
      id: "1554535507684237375",
      username: "max",
      globalName: "Max",
    });
  });

  it("rejects unusable payloads (missing/non-numeric id)", async () => {
    for (const payload of [{}, { id: "not-numeric" }, { id: 12345 }]) {
      const fetchImpl = fetchStub(() => ({ ok: true, status: 200, payload }));
      await expect(
        fetchDiscordUserProfile("at-1", fetchImpl)
      ).rejects.toSatisfy((error: unknown) =>
        isDiscordOAuthError(error) && error.kind === "invalid_profile"
      );
    }
  });

  it("surfaces HTTP failures as profile_failed", async () => {
    const fetchImpl = fetchStub(() => ({ ok: false, status: 401, payload: {} }));
    await expect(
      fetchDiscordUserProfile("at-1", fetchImpl)
    ).rejects.toSatisfy((error: unknown) =>
      isDiscordOAuthError(error) && error.kind === "profile_failed"
    );
  });
});

// ---------- app base ----------

describe("resolveAppBase", () => {
  it("uses the configured app URL when present", () => {
    process.env.NEXT_PUBLIC_APP_URL = "https://finance.example.com";
    try {
      expect(resolveAppBase("http://localhost:4000")).toBe(
        "https://finance.example.com"
      );
    } finally {
      delete process.env.NEXT_PUBLIC_APP_URL;
    }
  });

  it("falls back to the request origin", () => {
    expect(resolveAppBase("http://localhost:4000")).toBe(
      "http://localhost:4000"
    );
  });
});
