// LINE Messaging API client — the only module that talks to LINE's
// servers (Reply API + Message Content API). Thin on purpose: the
// channel access token lives ONLY in the server environment, is sent
// as a Bearer header, and is NEVER logged — error messages carry the
// HTTP status alone, because response bodies may echo credentials.
//
// fetch is injectable so tests run without any network.

import type { LineMessage } from "./messages";

// ---------- Environment ----------

export type LineEnv = {
  channelSecret: string;
  channelAccessToken: string;
};

/**
 * The LINE credentials from the server environment, or null when
 * either is missing — the webhook then answers 503 (signature checks
 * would be meaningless without the secret).
 */
export function getLineEnv(
  env: Record<string, string | undefined> = process.env
): LineEnv | null {
  const channelSecret = env.LINE_CHANNEL_SECRET?.trim();
  const channelAccessToken = env.LINE_CHANNEL_ACCESS_TOKEN?.trim();
  if (!channelSecret || !channelAccessToken) return null;
  return { channelSecret, channelAccessToken };
}

// ---------- Errors ----------

export type LineApiErrorKind =
  | "not_configured"
  | "timeout"
  | "http_error"
  | "bad_content";

export class LineApiError extends Error {
  readonly kind: LineApiErrorKind;

  constructor(kind: LineApiErrorKind, message: string) {
    super(message);
    this.name = "LineApiError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to LineApiError. */
export function isLineApiError(error: unknown): error is LineApiError {
  return error instanceof LineApiError;
}

// ---------- Limits ----------

export const REPLY_TIMEOUT_MS = 10_000;
/** The animation is cosmetic; never wait long for it. */
export const LOADING_TIMEOUT_MS = 3_000;
export const CONTENT_TIMEOUT_MS = 30_000;

/** Same cap the Discord bot applies to receipt attachments. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Exact content types accepted into OCR (extension is ignored). */
export const ALLOWED_IMAGE_CONTENT_TYPES: readonly string[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const API_BASE = "https://api.line.me/v2/bot";

// Content upload/download endpoints live on a SEPARATE host —
// confirmed against the Messaging API reference (and the hard way:
// api.line.me answers 404 there).
const DATA_API_BASE = "https://api-data.line.me/v2/bot";

// ---------- Shared fetch runner ----------

export type LineClientOptions = {
  /** Injectable fetch — tests pass a fake. */
  fetch?: typeof fetch;
  timeoutMs?: number;
};

/** The timeout covers `read` too: a body that trickles in counts
 *  against the same budget as the headers. */
async function fetchWithTimeout<T = Response>(
  url: string,
  init: RequestInit,
  accessToken: string,
  options: LineClientOptions,
  read: (response: Response) => Promise<T> = async (response) =>
    response as T
): Promise<T> {
  const doFetch = options.fetch ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10_000);
  try {
    const response = await doFetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    return await read(response);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new LineApiError(
        "timeout",
        `LINE API call did not finish within ${options.timeoutMs ?? 10_000}ms`
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Reply API ----------

/**
 * Replies to the user via the event's reply token. A token works once
 * and expires shortly after delivery — callers should reply promptly
 * (the webhook processes events in after() to answer LINE's 200 fast,
 * which is well inside the token window for everything except slow
 * OCR, whose failure path is handled with a graceful message).
 */
export async function replyMessage(
  replyToken: string,
  messages: LineMessage[],
  options: LineClientOptions & { env?: LineEnv } = {}
): Promise<void> {
  const env = options.env ?? getLineEnv();
  if (!env) {
    throw new LineApiError(
      "not_configured",
      "LINE_CHANNEL_ACCESS_TOKEN is not set — replies are unavailable"
    );
  }

  const response = await fetchWithTimeout(
    `${API_BASE}/message/reply`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ replyToken, messages }),
    },
    env.channelAccessToken,
    { ...options, timeoutMs: options.timeoutMs ?? REPLY_TIMEOUT_MS }
  );

  if (!response.ok) {
    // Status only — the body may echo credentials, never surface it.
    throw new LineApiError(
      "http_error",
      `LINE reply failed (HTTP ${response.status})`
    );
  }
}

// ---------- Push API ----------

/**
 * Sends a proactive message via the Push API — used ONLY by the
 * scheduled notifications (bills / pending reminders). Push messages
 * count toward the official account's monthly message quota, so the
 * notification job sends at most one digest per user per day; reply
 * messages (the webhook's path) stay unlimited.
 */
export async function pushMessage(
  toUserId: string,
  messages: LineMessage[],
  options: LineClientOptions & { env?: LineEnv } = {}
): Promise<void> {
  const env = options.env ?? getLineEnv();
  if (!env) {
    throw new LineApiError(
      "not_configured",
      "LINE_CHANNEL_ACCESS_TOKEN is not set — push is unavailable"
    );
  }

  const response = await fetchWithTimeout(
    `${API_BASE}/message/push`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: toUserId, messages }),
    },
    env.channelAccessToken,
    { ...options, timeoutMs: options.timeoutMs ?? REPLY_TIMEOUT_MS }
  );

  if (!response.ok) {
    // Status only — the body may echo credentials, never surface it.
    throw new LineApiError(
      "http_error",
      `LINE push failed (HTTP ${response.status})`
    );
  }
}

// ---------- Loading animation ----------

/**
 * Shows LINE's typing animation in a one-on-one chat until the account
 * sends its next message or `seconds` (5–60, a multiple of 5) pass.
 * It is not a message. Shown only while the user has the chat open.
 */
export async function startLoadingAnimation(
  chatId: string,
  seconds: number,
  options: LineClientOptions & { env?: LineEnv } = {}
): Promise<void> {
  const env = options.env ?? getLineEnv();
  if (!env) {
    throw new LineApiError(
      "not_configured",
      "LINE_CHANNEL_ACCESS_TOKEN is not set — loading animation is unavailable"
    );
  }

  const response = await fetchWithTimeout(
    `${API_BASE}/chat/loading/start`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, loadingSeconds: seconds }),
    },
    env.channelAccessToken,
    { ...options, timeoutMs: options.timeoutMs ?? LOADING_TIMEOUT_MS }
  );

  if (!response.ok) {
    throw new LineApiError(
      "http_error",
      `LINE loading animation failed (HTTP ${response.status})`
    );
  }
}

// ---------- Message Content API ----------

export type LineMessageContent = {
  bytes: Uint8Array;
  contentType: string;
};

/**
 * Downloads a message's content (a receipt image) into memory for the
 * OCR call only — nothing is persisted, and the buffer is dropped
 * when the caller is done. Rejects with LineApiError("bad_content")
 * when LINE returns a type outside the image allowlist or a body over
 * the size cap; LINE's signed API is the only source, so an exact
 * content-type check (never the file extension) is sufficient.
 */
export async function downloadMessageContent(
  messageId: string,
  options: LineClientOptions & { env?: LineEnv } = {}
): Promise<LineMessageContent> {
  const env = options.env ?? getLineEnv();
  if (!env) {
    throw new LineApiError(
      "not_configured",
      "LINE_CHANNEL_ACCESS_TOKEN is not set — content download is unavailable"
    );
  }

  return fetchWithTimeout(
    `${DATA_API_BASE}/message/${encodeURIComponent(messageId)}/content`,
    { method: "GET" },
    env.channelAccessToken,
    { ...options, timeoutMs: options.timeoutMs ?? CONTENT_TIMEOUT_MS },
    (response) => readImage(response)
  );
}

async function readImage(response: Response): Promise<LineMessageContent> {
  if (!response.ok) {
    throw new LineApiError(
      "http_error",
      `LINE content download failed (HTTP ${response.status})`
    );
  }

  const contentType = (response.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!ALLOWED_IMAGE_CONTENT_TYPES.includes(contentType)) {
    throw new LineApiError(
      "bad_content",
      `unsupported content type: ${contentType || "(none)"}`
    );
  }

  const declaredLength = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
    throw new LineApiError("bad_content", "image exceeds the size cap");
  }

  const buffer = new Uint8Array(await response.arrayBuffer());
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new LineApiError("bad_content", "image exceeds the size cap");
  }

  return { bytes: buffer, contentType };
}
