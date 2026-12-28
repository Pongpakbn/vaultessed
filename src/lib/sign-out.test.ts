import { defineProjectAuth } from "@pongpakbn/auth/config";
import { describe, expect, it } from "vitest";

import { signOutOfThisApp } from "./sign-out";

const config = defineProjectAuth({
  projectId: "vaultessed",
  appUrl: "https://app.example.com",
  hubUrl: "https://hub.example.com",
  issuerUrl: "https://identity.supabase.co",
  clientId: "test-client",
  clientSecret: "test-secret",
});

const logout = (init: RequestInit) => signOutOfThisApp(new Request("https://app.example.com/auth/logout", init), config);

describe("sign out", () => {
  it("drops this app's cookies and sends the person to their Workspace account page", async () => {
    const response = logout({ method: "POST", headers: { origin: "https://app.example.com" } });
    await expect(response.json()).resolves.toEqual({ next: "https://hub.example.com/account" });
    const cookies = response.headers.getSetCookie();
    expect(cookies).toHaveLength(3);
    for (const cookie of cookies) expect(cookie).toContain("Max-Age=0");
  });

  it("refuses another site and anything but POST, keeping the session", () => {
    const fromElsewhere = logout({ method: "POST", headers: { origin: "https://other.example.com" } });
    expect(fromElsewhere.status).toBe(403);
    expect(fromElsewhere.headers.getSetCookie()).toEqual([]);
    expect(logout({ method: "GET" }).status).toBe(405);
  });
});
