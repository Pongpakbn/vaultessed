import { describe, expect, it } from "vitest";

import { buildCsp, createNonce } from "./csp";

function directive(csp: string, name: string): string {
  const found = csp.split("; ").find((d) => d.startsWith(`${name} `));
  if (!found) throw new Error(`no ${name} in ${csp}`);
  return found;
}

const SUPABASE = "https://pbgsukwzcnahgayedylw.supabase.co";
const WORKSPACE = "https://wds-workspace.vercel.app"; // the profile picture is saved there

describe("buildCsp", () => {
  it("allows local PDF workers without allowing blob or external workers", () => {
    expect(directive(buildCsp({ nonce: "n", supabaseUrl: null, isDev: false }), "worker-src")).toBe("worker-src 'self'");
  });
  it("lets the browser reach Supabase over https and realtime wss", () => {
    const csp = buildCsp({ nonce: "n", supabaseUrl: SUPABASE, isDev: false });
    expect(directive(csp, "connect-src")).toBe(
      `connect-src 'self' ${WORKSPACE} ${SUPABASE} wss://pbgsukwzcnahgayedylw.supabase.co`
    );
  });

  it("locks scripts to the nonce and never allows eval in production", () => {
    const csp = buildCsp({ nonce: "abc", supabaseUrl: SUPABASE, isDev: false });
    expect(directive(csp, "script-src")).toBe(
      "script-src 'self' 'nonce-abc' 'strict-dynamic'"
    );
  });

  it("allows eval only in development", () => {
    const csp = buildCsp({ nonce: "abc", supabaseUrl: null, isDev: true });
    expect(directive(csp, "script-src")).toContain("'unsafe-eval'");
    expect(directive(csp, "connect-src")).toBe(`connect-src 'self' ${WORKSPACE}`);
  });

  it("keeps inline styles working without a style nonce", () => {
    // A nonce in style-src would make browsers ignore 'unsafe-inline'
    // and break recharts' style="" attributes.
    const csp = buildCsp({ nonce: "abc", supabaseUrl: SUPABASE, isDev: false });
    expect(directive(csp, "style-src")).toBe("style-src 'self' 'unsafe-inline'");
  });

  it("makes a different nonce every call", () => {
    expect(createNonce()).not.toBe(createNonce());
  });
});
