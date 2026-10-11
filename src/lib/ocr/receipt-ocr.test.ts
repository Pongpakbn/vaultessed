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
    // Like fetch: rejects with an AbortError when the attempt is cut off.
    const answerAfter = (ms: number, signal: AbortSignal, reply?: string) =>
      new Promise<string>((resolve, reject) => {
        const timer = reply === undefined ? null : setTimeout(() => resolve(reply), ms);
        signal.addEventListener("abort", () => {
          if (timer) clearTimeout(timer);
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        });
      });
    const provider = {
      name: "fake",
      extract: (_buffer: Uint8Array, _type: string, context: { signal: AbortSignal }) => {
        calls += 1;
        return calls === 1
          ? answerAfter(0, context.signal)
          : answerAfter(10_000, context.signal, GOOD_REPLY);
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
