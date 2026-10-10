// LINE webhook payload typing + event narrowing.
//
// Duplicate-event claiming (LINE redelivers the same webhookEventId
// when its 200 is lost) lives in webhook-handler.ts as
// claimWebhookEvents — it needs the database, so it runs as an async
// step between verification and after()-processing.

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
  /** Present on images sent together; read it through getImageSet. */
  imageSet?: unknown;
};

/** Where an image sits in a group the user sent at once. index is 1-based. */
export type LineImageSet = {
  id: string;
  index: number;
  total: number;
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

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0;
}

/** The image's place in a multi-image send, or null when the message
 *  carries no well-formed imageSet. */
export function getImageSet(message: LineMessageContent): LineImageSet | null {
  const shape = asEvent(message.imageSet);
  if (
    !shape ||
    typeof shape.id !== "string" ||
    !isPositiveInteger(shape.index) ||
    !isPositiveInteger(shape.total) ||
    shape.index > shape.total
  ) {
    return null;
  }
  return { id: shape.id, index: shape.index, total: shape.total };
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

/**
 * Where the event came from: "user" (1:1 chat), "group", or "room".
 * Group/room events are dropped by the handler — replying there would
 * broadcast the user's finances to everyone present.
 */
export function getSourceType(event: unknown): "user" | "group" | "room" | null {
  const shape = asEvent(
    (asEvent(event) as { source?: unknown } | null)?.source
  );
  const type = (shape as { type?: unknown } | null)?.type;
  return type === "user" || type === "group" || type === "room"
    ? type
    : null;
}
