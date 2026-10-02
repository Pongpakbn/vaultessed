// LINE webhook signature verification.
//
// LINE signs every webhook request body with HMAC SHA-256 using the
// channel secret and sends the base64 digest in the x-line-signature
// header. The check below is the webhook's ONLY authentication —
// nothing may be processed before it passes, and it must run over
// the RAW request body (byte-for-byte as sent), never a re-serialized
// parse of it.

import { createHmac, timingSafeEqual } from "node:crypto";

/** The header LINE sends the signature in. */
export const LINE_SIGNATURE_HEADER = "x-line-signature";

/**
 * Computes the expected base64 signature for a raw body. Exported for
 * tests and tooling — production code only needs verifyLineSignature.
 */
export function computeLineSignature(
  rawBody: string,
  channelSecret: string
): string {
  return createHmac("sha256", channelSecret)
    .update(rawBody, "utf8")
    .digest("base64");
}

/**
 * Timing-safe check of the x-line-signature header against the raw
 * body. Returns false for a missing/malformed signature — callers
 * reply 401 and process nothing.
 */
export function verifyLineSignature(
  rawBody: string,
  signature: string | null | undefined,
  channelSecret: string
): boolean {
  if (!signature) return false;

  const expected = createHmac("sha256", channelSecret)
    .update(rawBody, "utf8")
    .digest();

  let received: Buffer;
  try {
    received = Buffer.from(signature, "base64");
  } catch {
    return false;
  }

  // Length mismatch already leaks nothing worth hiding and
  // timingSafeEqual throws on unequal lengths.
  if (received.length !== expected.length) return false;
  return timingSafeEqual(received, expected);
}
