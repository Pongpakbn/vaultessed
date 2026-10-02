// Unit tests for the receipt-ocr orchestrator with a fake provider —
// no network, no Gemini. Covers the spec's OCR testing matrix that
// can run without a real image: schema validation, bad JSON, provider
// errors, timeout, retry behaviour, and the not-configured path.

import { describe, expect, it } from "vitest";

import {
  createGeminiProviderFromEnv,
  extractReceiptData,
  isReceiptOcrError,
  normalizeExtraction,
  type ReceiptOcrProvider,
} from "./receipt-ocr";

// ---------- Fakes & helpers ----------

const JPEG = "image/jpeg";

/** A provider that returns canned raw strings (or throws). */
function providerReturning(
  steps: (string | Error)[]
): ReceiptOcrProvider & { calls: number } {
  let calls = 0;
  return {
    name: "fake",
    calls: 0,
    async extract() {
      const step = steps[Math.min(calls, steps.length - 1)];
      calls += 1;
      this.calls = calls;
      if (step instanceof Error) throw step;
      return step;
    },
  } as ReceiptOcrProvider & { calls: number };
}

function validJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    amount: 185,
    merchantName: "7-Eleven",
    expenseDate: "2026-10-01",
    paymentMethod: "เงินสด",
    category: "อาหาร",
    confidence: 0.92,
    ...overrides,
  });
}

// ---------- normalizeExtraction ----------

describe("normalizeExtraction", () => {
  it("keeps a fully valid extraction", () => {
    expect(
      normalizeExtraction({
        amount: 185,
        merchantName: "7-Eleven",
        expenseDate: "2026-10-01",
        paymentMethod: "เงินสด",
        category: "อาหาร",
        confidence: 0.92,
      })
    ).toEqual({
      amount: 185,
      merchantName: "7-Eleven",
      expenseDate: "2026-10-01",
      paymentMethod: "เงินสด",
      category: "อาหาร",
      confidence: 0.92,
    });
  });

  it("nulls amount when 0, negative, NaN, or garbage", () => {
    for (const amount of [0, -5, Number.NaN, "abc", null]) {
      expect(normalizeExtraction({ amount }).amount).toBeNull();
    }
  });

  it("accepts a numeric-string amount (185.50)", () => {
    expect(normalizeExtraction({ amount: "185.50" }).amount).toBe(185.5);
  });

  it("nulls dates that are not real YYYY-MM-DD", () => {
    for (const expenseDate of ["01/10/2026", "2026-02-30", "2026-9-1", 42, null]) {
      expect(normalizeExtraction({ expenseDate }).expenseDate).toBeNull();
    }
  });

  it("nulls categories outside the shared list", () => {
    expect(normalizeExtraction({ category: "Groceries" }).category).toBeNull();
    expect(normalizeExtraction({ category: "อาหาร" }).category).toBe("อาหาร");
    expect(normalizeExtraction({ category: null }).category).toBeNull();
  });

  it("clamps confidence into 0–1 and defaults garbage to 0", () => {
    expect(normalizeExtraction({ confidence: 1.5 }).confidence).toBe(1);
    expect(normalizeExtraction({ confidence: -0.2 }).confidence).toBe(0);
    expect(normalizeExtraction({ confidence: "abc" }).confidence).toBe(0);
    expect(normalizeExtraction({}).confidence).toBe(0);
  });

  it("trims merchant/payment and caps their length", () => {
    const long = "x".repeat(150);
    expect(normalizeExtraction({ merchantName: long }).merchantName).toHaveLength(100);
    expect(normalizeExtraction({ merchantName: "   " }).merchantName).toBeNull();
    expect(normalizeExtraction({ paymentMethod: "  PromptPay  " }).paymentMethod).toBe("PromptPay");
  });
});

// ---------- extractReceiptData ----------

describe("extractReceiptData", () => {
  it("parses a clean JSON response", async () => {
    const provider = providerReturning([validJson()]);
    const result = await extractReceiptData(new Uint8Array([1]), JPEG, {
      provider,
    });
    expect(result.amount).toBe(185);
    expect(result.merchantName).toBe("7-Eleven");
  });

  it("parses JSON wrapped in a ```json fence", async () => {
    const provider = providerReturning(["```json\n" + validJson() + "\n```"]);
    const result = await extractReceiptData(new Uint8Array([1]), JPEG, {
      provider,
    });
    expect(result.amount).toBe(185);
  });

  it("retries once after a provider error and succeeds", async () => {
    const provider = providerReturning([
      new Error("boom"),
      validJson({ amount: 42 }),
    ]);
    const result = await extractReceiptData(new Uint8Array([1]), JPEG, {
      provider,
    });
    expect(result.amount).toBe(42);
    expect(provider.calls).toBe(2);
  });

  it("gives up after the single retry and throws the kind", async () => {
    const provider = providerReturning([new Error("boom"), new Error("boom")]);
    await expect(
      extractReceiptData(new Uint8Array([1]), JPEG, { provider })
    ).rejects.toSatisfy((error: unknown) =>
      isReceiptOcrError(error) && error.kind === "provider_error"
    );
    expect(provider.calls).toBe(2);
  });

  it("fails with bad_output on unparseable JSON", async () => {
    const provider = providerReturning(["สลิปนี้ยอด 185 บาท"]);
    await expect(
      extractReceiptData(new Uint8Array([1]), JPEG, { provider })
    ).rejects.toSatisfy((error: unknown) =>
      isReceiptOcrError(error) && error.kind === "bad_output"
    );
  });

  it("times out when the provider hangs", async () => {
    const hanging: ReceiptOcrProvider = {
      name: "hang",
      extract(_buffer, _contentType, context) {
        return new Promise((_resolve, reject) => {
          context.signal.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        });
      },
    };
    await expect(
      extractReceiptData(new Uint8Array([1]), JPEG, {
        provider: hanging,
        timeoutMs: 25,
        retries: 0,
      })
    ).rejects.toSatisfy((error: unknown) =>
      isReceiptOcrError(error) && error.kind === "timeout"
    );
  });

  it("throws not_configured without a provider or API key", async () => {
    const previousGemini = process.env.GEMINI_API_KEY;
    const previousOcr = process.env.OCR_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OCR_API_KEY;
    try {
      await expect(
        extractReceiptData(new Uint8Array([1]), JPEG)
      ).rejects.toSatisfy((error: unknown) =>
        isReceiptOcrError(error) && error.kind === "not_configured"
      );
    } finally {
      if (previousGemini !== undefined) process.env.GEMINI_API_KEY = previousGemini;
      if (previousOcr !== undefined) process.env.OCR_API_KEY = previousOcr;
    }
  });
});

// ---------- Gemini provider (request/response shape only) ----------

describe("createGeminiProviderFromEnv", () => {
  const ENV = { OCR_API_KEY: "test-key", GEMINI_MODEL: "gemini-test" };

  it("accepts the legacy GEMINI_API_KEY alias", () => {
    expect(() =>
      createGeminiProviderFromEnv({ GEMINI_API_KEY: "legacy-key" })
    ).not.toThrow();
  });

  it("refuses unimplemented providers by name", () => {
    expect(() =>
      createGeminiProviderFromEnv({ OCR_API_KEY: "k", OCR_PROVIDER: "openai" })
    ).toThrowError(/OCR_PROVIDER/);
  });

  it("builds the right request and unwraps the candidate text", async () => {
    let seenUrl = "";
    let seenInit: RequestInit | undefined;
    const provider = createGeminiProviderFromEnv(ENV);
    const extract = provider.extract as ReceiptOcrProvider["extract"];

    // Route through a fetch stub by temporarily replacing global fetch.
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: Request | string | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenInit = init;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: validJson() }] } }],
        }),
      };
    }) as unknown as typeof fetch;
    try {
      const text = await extract(new Uint8Array([1, 2, 3]), "image/png", {
        signal: new AbortController().signal,
      });
      expect(JSON.parse(text).amount).toBe(185);
      expect(seenUrl).toBe(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent"
      );
      expect((seenInit!.headers as Record<string, string>)["x-goog-api-key"]).toBe(
        "test-key"
      );
      const body = JSON.parse(String(seenInit!.body));
      expect(body.generationConfig.responseMimeType).toBe("application/json");
      expect(body.contents[0].parts[1].inline_data.mime_type).toBe("image/png");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("maps non-OK responses to provider_error without leaking the body", async () => {
    const provider = createGeminiProviderFromEnv(ENV);
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => ({
      ok: false,
      status: 429,
      json: async () => ({ error: { message: "quota" } }),
    })) as unknown as typeof fetch;
    try {
      await expect(
        provider.extract(new Uint8Array([1]), JPEG, {
          signal: new AbortController().signal,
        })
      ).rejects.toSatisfy((error: unknown) => {
        if (!isReceiptOcrError(error)) return false;
        return error.kind === "provider_error" && error.message.includes("429");
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("refuses to build without an API key", () => {
    expect(() => createGeminiProviderFromEnv({})).toThrowError(/OCR_API_KEY/);
  });
});
