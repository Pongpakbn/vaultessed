import { afterEach, describe, expect, it, vi } from "vitest";

import { isLocalDevAuth } from "./local-dev-auth";

function setEnv(env: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) vi.stubEnv(key, "");
    else vi.stubEnv(key, value);
  }
}

describe("isLocalDevAuth", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is on only for a non-production run against a local Supabase with the flag set", () => {
    setEnv({ NODE_ENV: "development", LOCAL_DEV_AUTH: "1", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" });
    expect(isLocalDevAuth()).toBe(true);
    setEnv({ NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321" });
    expect(isLocalDevAuth()).toBe(true);
  });

  it("is off without the flag", () => {
    setEnv({ NODE_ENV: "development", LOCAL_DEV_AUTH: "", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" });
    expect(isLocalDevAuth()).toBe(false);
    setEnv({ LOCAL_DEV_AUTH: "true" });
    expect(isLocalDevAuth()).toBe(false);
  });

  it("is off in production even with the flag and a local URL", () => {
    setEnv({ NODE_ENV: "production", LOCAL_DEV_AUTH: "1", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321" });
    expect(isLocalDevAuth()).toBe(false);
  });

  it("is off when Supabase is not on this machine", () => {
    setEnv({ NODE_ENV: "development", LOCAL_DEV_AUTH: "1", NEXT_PUBLIC_SUPABASE_URL: "https://abcd.supabase.co" });
    expect(isLocalDevAuth()).toBe(false);
    setEnv({ NEXT_PUBLIC_SUPABASE_URL: "https://127.0.0.1.evil.example" });
    expect(isLocalDevAuth()).toBe(false);
    setEnv({ NEXT_PUBLIC_SUPABASE_URL: "" });
    expect(isLocalDevAuth()).toBe(false);
  });
});
