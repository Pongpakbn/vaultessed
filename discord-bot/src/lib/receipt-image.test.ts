// Unit tests for the receipt-image intake with an injected `fetch` —
// no network, no Discord CDN. Covers the full testing matrix for
// validation and download that can be exercised without a real
// message (the message-level cases run end-to-end against Discord).

import { describe, expect, it } from "vitest";

import {
  ALLOWED_IMAGE_CONTENT_TYPES,
  downloadReceiptImage,
  isReceiptDownloadError,
  MAX_IMAGE_BYTES,
  validateAttachmentMetadata,
} from "./receipt-image";

// ---------- fetch stub ----------

type StubResponseOptions = {
  status?: number;
  contentType?: string | null;
  contentLength?: number | null;
  chunks?: Uint8Array[];
  body?: ReadableStream<Uint8Array> | null;
};

/** Builds a Response-like object with a working header getter + body. */
function stubResponse(options: StubResponseOptions = {}) {
  const {
    status = 200,
    contentType = "image/jpeg",
    contentLength = null,
    chunks = [new Uint8Array([1, 2, 3])],
    body,
  } = options;

  const headers = new Map<string, string>();
  if (contentType != null) headers.set("content-type", contentType);
  if (contentLength != null) {
    headers.set("content-length", String(contentLength));
  }

  const stream =
    body !== undefined
      ? body
      : new ReadableStream<Uint8Array>({
          start(controller) {
            for (const chunk of chunks) controller.enqueue(chunk);
            controller.close();
          },
        });

  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers.get(name.toLowerCase()) ?? null },
    body: stream,
  };
}

function fetchReturning(response: unknown): typeof fetch {
  return (async () => response) as unknown as typeof fetch;
}

// ---------- validateAttachmentMetadata ----------

describe("validateAttachmentMetadata", () => {
  it("accepts each allowed image type with an in-cap size", () => {
    for (const contentType of ALLOWED_IMAGE_CONTENT_TYPES) {
      expect(
        validateAttachmentMetadata({ contentType, size: 1024, name: "a", url: "https://x" })
      ).toEqual({ ok: true });
    }
  });

  it("matches the bare media type — parameters are tolerated, near-misses reject", () => {
    expect(
      validateAttachmentMetadata({
        contentType: "IMAGE/JPEG; charset=utf-8",
        size: 100,
      })
    ).toEqual({ ok: true });

    for (const contentType of [
      "application/pdf",
      "video/mp4",
      "audio/mpeg",
      "application/x-msdownload",
      "image/gif",
      "text/plain",
    ]) {
      const result = validateAttachmentMetadata({ contentType, size: 100 });
      expect(result).toEqual({ ok: false, reason: "unsupported_content_type" });
    }
  });

  it("rejects a missing content type regardless of the file name", () => {
    // Even "photo.jpg" — the extension must never be trusted.
    expect(
      validateAttachmentMetadata({ contentType: null, size: 100, name: "photo.jpg" })
    ).toEqual({ ok: false, reason: "no_content_type" });
    expect(
      validateAttachmentMetadata({ contentType: "   ", size: 100 })
    ).toEqual({ ok: false, reason: "no_content_type" });
  });

  it("rejects sizes that are over the cap, zero, or not finite", () => {
    expect(
      validateAttachmentMetadata({ contentType: "image/png", size: MAX_IMAGE_BYTES + 1 })
    ).toEqual({ ok: false, reason: "too_large" });
    expect(
      validateAttachmentMetadata({ contentType: "image/png", size: 0 })
    ).toEqual({ ok: false, reason: "too_large" });
    expect(
      validateAttachmentMetadata({ contentType: "image/png", size: Number.NaN })
    ).toEqual({ ok: false, reason: "too_large" });
    expect(
      validateAttachmentMetadata({ contentType: "image/png", size: MAX_IMAGE_BYTES })
    ).toEqual({ ok: true });
  });
});

// ---------- downloadReceiptImage ----------

describe("downloadReceiptImage", () => {
  it("downloads each allowed type into a buffer and returns the bytes", async () => {
    for (const contentType of ALLOWED_IMAGE_CONTENT_TYPES) {
      const buffer = await downloadReceiptImage("https://cdn.example/file", {
        fetchImpl: fetchReturning(
          stubResponse({ contentType, chunks: [new Uint8Array([9, 8]), new Uint8Array([7])] })
        ),
      });
      expect(Array.from(buffer)).toEqual([9, 8, 7]);
    }
  });

  it("fails with http_status when the URL has expired (403/404)", async () => {
    for (const status of [403, 404, 500]) {
      const assertion = expect(
        downloadReceiptImage("https://cdn.example/file", {
          fetchImpl: fetchReturning(stubResponse({ status })),
        })
      ).rejects.toSatisfy((error: unknown) =>
        isReceiptDownloadError(error) && error.kind === "http_status"
      );
      await assertion;
    }
  });

  it("fails with wrong_content_type when the response type differs", async () => {
    const assertion = expect(
      downloadReceiptImage("https://cdn.example/file", {
        fetchImpl: fetchReturning(
          stubResponse({ contentType: "application/octet-stream" })
        ),
      })
    ).rejects.toSatisfy((error: unknown) =>
      isReceiptDownloadError(error) && error.kind === "wrong_content_type"
    );
    await assertion;
  });

  it("rejects via content-length when it already exceeds the cap", async () => {
    const maxBytes = 100;
    const assertion = expect(
      downloadReceiptImage("https://cdn.example/file", {
        maxBytes,
        fetchImpl: fetchReturning(
          stubResponse({ contentLength: 101, chunks: [] })
        ),
      })
    ).rejects.toSatisfy((error: unknown) =>
      isReceiptDownloadError(error) && error.kind === "too_large"
    );
    await assertion;
  });

  it("rejects mid-stream when the body grows past the cap despite the header", async () => {
    const maxBytes = 5;
    // content-length lies small; the stream sends more than the cap.
    const chunks = [new Uint8Array(4), new Uint8Array(4)];
    const assertion = expect(
      downloadReceiptImage("https://cdn.example/file", {
        maxBytes,
        fetchImpl: fetchReturning(
          stubResponse({ contentLength: 4, chunks })
        ),
      })
    ).rejects.toSatisfy((error: unknown) =>
      isReceiptDownloadError(error) && error.kind === "too_large"
    );
    await assertion;
  });

  it("times out via AbortController when the CDN hangs", async () => {
    const hangingFetch = ((_url: unknown, init?: { signal?: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("aborted", "AbortError"));
        });
      })) as unknown as typeof fetch;

    const assertion = expect(
      downloadReceiptImage("https://cdn.example/file", {
        fetchImpl: hangingFetch,
        timeoutMs: 25,
      })
    ).rejects.toSatisfy((error: unknown) =>
      isReceiptDownloadError(error) && error.kind === "timeout"
    );
    await assertion;
  });

  it("maps fetch crashes to network errors", async () => {
    const crashingFetch = (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch;

    const assertion = expect(
      downloadReceiptImage("https://cdn.example/file", { fetchImpl: crashingFetch })
    ).rejects.toSatisfy((error: unknown) =>
      isReceiptDownloadError(error) && error.kind === "network"
    );
    await assertion;
  });
});
