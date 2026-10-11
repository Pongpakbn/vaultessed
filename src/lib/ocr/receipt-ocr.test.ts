import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { OCR_ATTEMPT_TIMEOUT_MS, REPLY_BUDGET_MS } from "@/lib/line/webhook-handler";

import { extractReceiptData } from "./receipt-ocr";

const GOOD_REPLY = JSON.stringify({
  amount: 185.5,
  merchant: "Cafe",
  date: "2026-10-11",
  category: "อาหาร",
  paymentMethod: null,
  confidence: 0.9,
});

describe("a stalled OCR attempt under the LINE reply budget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is cut short so the retry still has time to finish", async () => {
    // The webhook leaves 12s of the budget for the insert and reply.
    const deadline = Date.now() + REPLY_BUDGET_MS - 12_000;
    let calls = 0;
    const provider = {
      name: "fake",
      extract: (_buffer: Uint8Array, _type: string, context: { signal: AbortSignal }) => {
        calls += 1;
        if (calls === 1) {
          return new Promise<string>((_resolve, reject) => {
            context.signal.addEventListener("abort", () =>
              reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
            );
          });
        }
        return new Promise<string>((resolve) => setTimeout(() => resolve(GOOD_REPLY), 10_000));
      },
    };

    const result = extractReceiptData(new Uint8Array([1]), "image/jpeg", {
      provider,
      deadline,
      timeoutMs: OCR_ATTEMPT_TIMEOUT_MS,
    });
    await vi.advanceTimersByTimeAsync(OCR_ATTEMPT_TIMEOUT_MS + 10_000 + 100);

    await expect(result).resolves.toMatchObject({ amount: 185.5 });
    expect(calls).toBe(2);
  });
});
