// Receipt image intake — metadata validation + in-memory download.
//
// Receive-only round: NO OCR, nothing persisted. The downloaded bytes
// live in a Uint8Array that the caller verifies and drops — no disk
// writes, no database rows, no URL storage. Attachment URLs are never
// logged (they carry signed CDN parameters); logs carry only the
// content type, size, and error kinds.
//
// `fetch` is injectable so unit tests run without touching Discord's
// CDN.

// ---------- Limits & allowlist ----------

/** The only content types accepted this round (PDF/video/etc reject). */
export const ALLOWED_IMAGE_CONTENT_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageContentType =
  (typeof ALLOWED_IMAGE_CONTENT_TYPES)[number];

/** Hard ceiling per attachment — 10 MB. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Deadline for one download. */
export const DOWNLOAD_TIMEOUT_MS = 10_000;

// ---------- Metadata validation ----------

/** The Discord-reported fields this module validates. */
export type ReceiptAttachmentMetadata = {
  /** Exact content type from Discord — never guessed from extension. */
  contentType: string | null;
  /** Size in bytes as reported by Discord. */
  size: number;
  /** File name — only used for logs/replies, never trusted. */
  name?: string | null;
  /** CDN URL — used for the one download, never stored or logged. */
  url?: string | null;
};

export type AttachmentRejection =
  | "no_content_type"
  | "unsupported_content_type"
  | "too_large";

export type AttachmentValidation =
  | { ok: true }
  | { ok: false; reason: AttachmentRejection };

/**
 * Validates an attachment by its Discord-reported metadata. The
 * content type must be an EXACT allowlist match (lower-cased, no
 * extension guessing), and the size must be a positive number within
 * the cap.
 */
export function validateAttachmentMetadata(
  attachment: ReceiptAttachmentMetadata
): AttachmentValidation {
  // Media types may carry parameters ("image/jpeg;charset=...") —
  // compare the bare type, but never fall back to the file extension.
  const contentType =
    attachment.contentType?.trim().toLowerCase().split(";")[0] ?? "";
  if (!contentType) {
    return { ok: false, reason: "no_content_type" };
  }
  if (
    !(ALLOWED_IMAGE_CONTENT_TYPES as readonly string[]).includes(contentType)
  ) {
    return { ok: false, reason: "unsupported_content_type" };
  }
  if (
    !Number.isFinite(attachment.size) ||
    attachment.size <= 0 ||
    attachment.size > MAX_IMAGE_BYTES
  ) {
    return { ok: false, reason: "too_large" };
  }
  return { ok: true };
}

// ---------- Errors ----------

export type ReceiptDownloadErrorKind =
  | "http_status" // CDN answered non-OK (e.g. expired signed URL)
  | "wrong_content_type" // response is not the declared image type
  | "too_large" // content-length or stream exceeded the cap
  | "timeout" // aborted by the deadline
  | "network"; // fetch itself failed

export class ReceiptDownloadError extends Error {
  readonly kind: ReceiptDownloadErrorKind;

  constructor(kind: ReceiptDownloadErrorKind, message: string) {
    super(message);
    this.name = "ReceiptDownloadError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to ReceiptDownloadError. */
export function isReceiptDownloadError(
  error: unknown
): error is ReceiptDownloadError {
  return error instanceof ReceiptDownloadError;
}

// ---------- Download ----------

export type DownloadOptions = {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxBytes?: number;
};

/** Case-insensitive header lookup that tolerates plain Maps/stubs. */
function getHeader(headers: Headers | undefined, name: string): string | null {
  return headers?.get?.(name) ?? null;
}

/**
 * Downloads the attachment into memory with every guard from the
 * spec: HTTP status check, response content-type re-check,
 * content-length check (when present), a hard deadline via
 * AbortController, and a size cap enforced WHILE reading the stream —
 * so a lying or missing content-length cannot blow past the cap.
 *
 * The returned buffer belongs to the caller and is never stored here;
 * nothing in this module writes to persistent storage.
 */
export async function downloadReceiptImage(
  url: string,
  options: DownloadOptions = {}
): Promise<Uint8Array> {
  const doFetch = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DOWNLOAD_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? MAX_IMAGE_BYTES;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await doFetch(url, { signal: controller.signal });

    if (!response.ok) {
      // The signed CDN URL may have expired — status only, no URL.
      throw new ReceiptDownloadError(
        "http_status",
        `download failed (HTTP ${response.status})`
      );
    }

    const responseContentType =
      getHeader(response.headers, "content-type")
        ?.split(";")[0]
        ?.trim()
        .toLowerCase() ?? "";
    if (
      !(ALLOWED_IMAGE_CONTENT_TYPES as readonly string[]).includes(
        responseContentType
      )
    ) {
      throw new ReceiptDownloadError(
        "wrong_content_type",
        `unexpected response content-type (${responseContentType || "none"})`
      );
    }

    const contentLengthHeader = getHeader(response.headers, "content-length");
    if (contentLengthHeader) {
      const contentLength = Number(contentLengthHeader);
      if (Number.isFinite(contentLength) && contentLength > maxBytes) {
        throw new ReceiptDownloadError(
          "too_large",
          `content-length ${contentLength} exceeds the cap`
        );
      }
    }

    if (!response.body) {
      throw new ReceiptDownloadError("network", "empty response body");
    }

    // Read with a hard cap — protects against a lying content-length.
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      received += value.byteLength;
      if (received > maxBytes) {
        controller.abort(); // stop the transfer immediately
        throw new ReceiptDownloadError(
          "too_large",
          "stream exceeded the size cap"
        );
      }
      chunks.push(value);
    }

    const buffer = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      buffer.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return buffer;
  } catch (error) {
    if (isReceiptDownloadError(error)) throw error;
    if (error instanceof Error && error.name === "AbortError") {
      throw new ReceiptDownloadError(
        "timeout",
        `download did not finish within ${timeoutMs}ms`
      );
    }
    throw new ReceiptDownloadError(
      "network",
      error instanceof Error ? error.message : String(error)
    );
  } finally {
    clearTimeout(timer);
  }
}
