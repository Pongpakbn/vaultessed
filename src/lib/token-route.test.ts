import { describe, expect, it } from "vitest";
import { sessionEnded } from "./token-route";

const answering = (status: number) => (async () => new Response(null, { status })) as typeof fetch;

describe("sessionEnded", () => {
  it.each([401, 403])("is true when the token route answers %s", async status => {
    expect(await sessionEnded(answering(status))).toBe(true);
  });

  it.each([200, 500, 502, 503])("is false when the token route answers %s", async status => {
    expect(await sessionEnded(answering(status))).toBe(false);
  });

  it("is false when the network is down", async () => {
    expect(await sessionEnded((async () => { throw new TypeError("Failed to fetch"); }) as typeof fetch)).toBe(false);
  });
});
