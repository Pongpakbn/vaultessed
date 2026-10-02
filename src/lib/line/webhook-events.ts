// LINE webhook payload typing + duplicate-event guard.
//
// LINE redelivers a webhook (same webhookEventId, same body) when it
// does not get its 200 in time, and double-processing an event would
// mean double replies and double writes. The guard below is a
// process-level TTL set over webhookEventIds — exactly the pattern
// the Discord bot uses for interaction ids. Scope note: it covers one
// process instance; a multi-instance deployment needs a shared store.

// ---------- Webhook payload (structural subset) ----------

export type LineWebhookSource = {
  type: string;
  userId?: string;
  groupId?: string;
  roomId?: string;
};

export type LineMessageContent = {
  id: string;
  type: string;
  text?: string;
};

export type LineMessageEvent = {
  type: "message";
  replyToken: string;
  webhookEventId: string;
  timestamp: number;
  source: LineWebhookSource;
  message: LineMessageContent;
};

export type LinePostbackEvent = {
  type: "postback";
  replyToken: string;
  webhookEventId: string;
  timestamp: number;
  source: LineWebhookSource;
  postback: { data: string };
};

export type LineWebhookEvent =
  | LineMessageEvent
  | LinePostbackEvent
  | { type: string } & Record<string, unknown>;

export type LineWebhookPayload = {
  destination?: string;
  events: LineWebhookEvent[];
};

// ---------- Parsing / narrowing ----------

/**
 * Parses the (already signature-verified) raw body into a payload.
 * Returns null when it is not a JSON object with an events array —
 * LINE's own webhook verification posts {"events":[]} and must get a
 * 200, so an empty array is valid here.
 */
export function parseWebhookPayload(raw: string): LineWebhookPayload | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const candidate = parsed as { events?: unknown };
  if (!Array.isArray(candidate.events)) return null;
  return parsed as LineWebhookPayload;
}

type EventShape = {
  type?: unknown;
  replyToken?: unknown;
  webhookEventId?: unknown;
  source?: unknown;
  message?: unknown;
  postback?: unknown;
  [key: string]: unknown;
};

function asEvent(event: unknown): EventShape | null {
  return typeof event === "object" && event !== null
    ? (event as EventShape)
    : null;
}

/** A message event with a usable reply token. */
export function isMessageEvent(event: unknown): event is LineMessageEvent {
  const shape = asEvent(event);
  return (
    shape?.type === "message" &&
    typeof shape.replyToken === "string" &&
    typeof shape.webhookEventId === "string"
  );
}

/** A postback event with a usable reply token. */
export function isPostbackEvent(event: unknown): event is LinePostbackEvent {
  const shape = asEvent(event);
  return (
    shape?.type === "postback" &&
    typeof shape.replyToken === "string" &&
    typeof shape.webhookEventId === "string"
  );
}

/** The message content of a message event, when present. */
export function getMessageContent(
  event: LineMessageEvent
): LineMessageContent | null {
  const shape = asEvent(event.message);
  if (
    shape &&
    typeof shape.id === "string" &&
    typeof shape.type === "string"
  ) {
    return event.message as LineMessageContent;
  }
  return null;
}

/** The postback data of a postback event, when present. */
export function getPostbackData(event: LinePostbackEvent): string | null {
  const shape = asEvent(event.postback);
  return typeof shape?.data === "string" ? shape.data : null;
}

/** The LINE user id the event came from (source.userId), if any. */
export function getSourceUserId(event: unknown): string | null {
  const shape = asEvent(
    (asEvent(event) as { source?: unknown } | null)?.source
  );
  return typeof shape?.userId === "string" ? shape.userId : null;
}

// ---------- Duplicate-event guard ----------

/** LINE redelivers within minutes; 15 minutes matches the bot's guard. */
const EVENT_TTL_MS = 15 * 60 * 1000;

const seen = new Map<string, number>();

function prune(now: number): void {
  for (const [id, seenAt] of seen) {
    if (now - seenAt > EVENT_TTL_MS) seen.delete(id);
  }
}

/**
 * Records the webhookEventId and reports whether this exact event was
 * already handled. Duplicate deliveries are skipped silently (200).
 */
export function isDuplicateWebhookEvent(webhookEventId: string): boolean {
  const now = Date.now();
  prune(now);
  if (seen.has(webhookEventId)) return true;
  seen.set(webhookEventId, now);
  return false;
}

/** Clears the dedup set — used by tests to isolate cases. */
export function clearSeenWebhookEvents(): void {
  seen.clear();
}
