// Signature verification tests — the webhook's only authentication.

import { describe, expect, it } from "vitest";

import { computeLineSignature, verifyLineSignature } from "./signature";

const SECRET = "test-channel-secret";
const BODY = JSON.stringify({
  events: [{ type: "message", webhookEventId: "evt-1" }],
});

describe("verifyLineSignature", () => {
  it("accepts a correctly signed body", () => {
    const signature = computeLineSignature(BODY, SECRET);
    expect(verifyLineSignature(BODY, signature, SECRET)).toBe(true);
  });

  it("rejects a signature computed with the wrong secret", () => {
    const signature = computeLineSignature(BODY, "wrong-secret");
    expect(verifyLineSignature(BODY, signature, SECRET)).toBe(false);
  });

  it("rejects a signature over a different body", () => {
    const signature = computeLineSignature('{"events":[]}', SECRET);
    expect(verifyLineSignature(BODY, signature, SECRET)).toBe(false);
  });

  it("rejects a missing signature header", () => {
    expect(verifyLineSignature(BODY, null, SECRET)).toBe(false);
    expect(verifyLineSignature(BODY, undefined, SECRET)).toBe(false);
    expect(verifyLineSignature(BODY, "", SECRET)).toBe(false);
  });

  it("rejects malformed (non-base64) signatures without throwing", () => {
    expect(verifyLineSignature(BODY, "!!!not-base64!!!", SECRET)).toBe(false);
  });

  it("is sensitive to a one-character body change (raw-body rule)", () => {
    const signature = computeLineSignature(BODY, SECRET);
    expect(verifyLineSignature(`${BODY} `, signature, SECRET)).toBe(false);
  });
});
