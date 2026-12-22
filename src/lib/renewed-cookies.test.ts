import { describe, expect, it } from "vitest";

import { withRenewedCookies } from "./renewed-cookies";

describe("withRenewedCookies", () => {
  it("replaces an expired cookie with the renewed one and keeps the others", () => {
    expect(withRenewedCookies("theme=dark; wds-at=old; wds-rt=spent", ["wds-at=new; Path=/; HttpOnly", "wds-rt=next; Path=/"]))
      .toBe("theme=dark; wds-at=new; wds-rt=next");
  });
  it("adds a cookie the browser had already dropped", () => {
    expect(withRenewedCookies("wds-rt=spent", ["wds-at=new; Max-Age=600"])).toBe("wds-rt=spent; wds-at=new");
    expect(withRenewedCookies(null, ["wds-at=a=b; Path=/"])).toBe("wds-at=a=b");
  });
});
