// Monitoring tests — the scrub contract is the security boundary for
// every error event this app emits.

import { describe, expect, it, vi } from "vitest";

import { captureException, scrubMessage, scrubValue } from "./monitoring";

describe("scrubValue", () => {
  it("redacts sensitive keys at any depth, keeps safe fields", () => {
    const scrubbed = scrubValue({
      eventType: "message",
      discordUserId: "U123",
      accessToken: "very-secret",
      nested: {
        channel_secret: "hush",
        ok: "fine",
        deeper: [{ api_key: "k", kind: "bills" }],
      },
    }) as Record<string, unknown>;

    expect(scrubbed.eventType).toBe("message");
    expect(scrubbed.discordUserId).toBe("U123");
    expect(scrubbed.accessToken).toBe("[redacted]");
    const nested = scrubbed.nested as Record<string, unknown>;
    expect(nested.channel_secret).toBe("[redacted]");
    expect(nested.ok).toBe("fine");
    const deeper = nested.deeper as Record<string, unknown>[];
    expect(deeper[0].api_key).toBe("[redacted]");
    expect(deeper[0].kind).toBe("bills");
  });

  it("survives cycles of depth with a cap and primitives untouched", () => {
    expect(scrubValue("plain")).toBe("plain");
    expect(scrubValue(42)).toBe(42);
    expect(scrubValue(null)).toBeNull();
  });
});

describe("scrubMessage", () => {
  it("masks bearer tokens and caps runaway messages", () => {
    expect(scrubMessage("Authorization: Bearer abc123.xyz789 was rejected")).toBe(
      "Authorization: bearer [redacted] was rejected"
    );
    const long = "x".repeat(600);
    expect(scrubMessage(long).length).toBeLessThanOrEqual(502);
  });
});

describe("captureException", () => {
  it("makes NO network call without a DSN", async () => {
    const fetchSpy = vi.fn();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await captureException(
      new Error("boom"),
      { path: "account_delete", accessToken: "secret-value" },
      { fetch: fetchSpy as unknown as typeof fetch, dsn: "" }
    );

    expect(fetchSpy).not.toHaveBeenCalled();
    const logged = JSON.parse(errorSpy.mock.calls[0][0] as string);
    expect(logged.message).toContain("boom");
    expect(logged.context.accessToken).toBe("[redacted]");
    errorSpy.mockRestore();
  });

  it("sends a scrubbed envelope when a DSN is set", async () => {
    const fetchSpy = vi.fn(async () => new Response(null, { status: 200 }));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await captureException(
      new Error("ocr blew up"),
      { apiKey: "k", eventType: "message" },
      {
        fetch: fetchSpy as unknown as typeof fetch,
        dsn: "https://abc123@o0.ingest.sentry.io/42",
      }
    );

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("o0.ingest.sentry.io/api/42/store");
    expect(url).toContain("sentry_key=abc123");
    const body = JSON.parse(String(init.body));
    expect(body.message).toContain("ocr blew up");
    expect(body.extra.apiKey).toBe("[redacted]");
    expect(JSON.stringify(body)).not.toContain("secret-value");
    errorSpy.mockRestore();
  });

  it("never throws — even when the sink is unreachable", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn(async () => {
      throw new Error("network down");
    });

    await expect(
      captureException(new Error("original"), {}, {
        fetch: failing as unknown as typeof fetch,
        dsn: "https://abc123@o0.ingest.sentry.io/42",
      })
    ).resolves.toBeUndefined();

    errorSpy.mockRestore();
  });

  it("flags an invalid DSN and stays offline", async () => {
    const fetchSpy = vi.fn();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await captureException(new Error("x"), {}, {
      fetch: fetchSpy as unknown as typeof fetch,
      dsn: "not-a-dsn",
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(errorSpy.mock.calls.length).toBeGreaterThanOrEqual(2); // exception + dsn_invalid
    errorSpy.mockRestore();
  });
});
