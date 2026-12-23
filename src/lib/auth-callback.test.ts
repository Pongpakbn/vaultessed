import { describe, expect, it } from "vitest";
import { forgiveReusedCallback, hasSessionCookie } from "./auth-callback";

const errorRedirect = () => new Response(null, { status: 302, headers: { location: "https://app.example/auth/error?reason=session" } });
const request = (cookie?: string) => new Request("https://app.example/auth/callback?code=x&state=y", { headers: cookie ? { cookie } : {} });

describe("forgiveReusedCallback", () => {
  it("sends a signed-in person home instead of the error page", () => {
    const out = forgiveReusedCallback(request("a=1; __Host-wds-at=token"), errorRedirect());
    expect(out.status).toBe(303);
    expect(new URL(out.headers.get("location")!).pathname).toBe("/");
  });
  it("keeps the error for someone with no session cookie", () => {
    const response = errorRedirect();
    expect(forgiveReusedCallback(request(), response)).toBe(response);
    expect(forgiveReusedCallback(request("a=1"), response)).toBe(response);
  });
  it("leaves a successful callback alone", () => {
    const ok = new Response(null, { status: 302, headers: { location: "https://app.example/" } });
    expect(forgiveReusedCallback(request("wds-at=t"), ok)).toBe(ok);
  });
  it("recognises both cookie spellings", () => {
    expect(hasSessionCookie("wds-rt=1")).toBe(true);
    expect(hasSessionCookie("__Host-wds-rt=1")).toBe(true);
    expect(hasSessionCookie("xwds-at=1")).toBe(false);
  });
});
