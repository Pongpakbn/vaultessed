// Webhook event typing/narrowing + duplicate guard tests.

import { beforeEach, describe, expect, it } from "vitest";

import {
  clearSeenWebhookEvents,
  getMessageContent,
  getPostbackData,
  getSourceUserId,
  isDuplicateWebhookEvent,
  isMessageEvent,
  isPostbackEvent,
  parseWebhookPayload,
} from "./webhook-events";

const MESSAGE_EVENT = {
  type: "message",
  replyToken: "rt-1",
  webhookEventId: "evt-1",
  timestamp: 1759400000000,
  source: { type: "user", userId: "U123" },
  message: { id: "msg-1", type: "text", text: "อาหาร 120" },
};

const POSTBACK_EVENT = {
  type: "postback",
  replyToken: "rt-2",
  webhookEventId: "evt-2",
  timestamp: 1759400000000,
  source: { type: "user", userId: "U123" },
  postback: { data: "expense:confirm:22222222-2222-2222-2222-222222222222" },
};

describe("parseWebhookPayload", () => {
  it("parses a normal payload", () => {
    const payload = parseWebhookPayload(
      JSON.stringify({ destination: "Ubot", events: [MESSAGE_EVENT] })
    );
    expect(payload?.events).toHaveLength(1);
  });

  it("accepts LINE's verification payload (empty events) as valid", () => {
    const payload = parseWebhookPayload('{"destination":"Ubot","events":[]}');
    expect(payload).not.toBeNull();
    expect(payload?.events).toEqual([]);
  });

  it("returns null for non-JSON and non-object bodies", () => {
    expect(parseWebhookPayload("not json")).toBeNull();
    expect(parseWebhookPayload("42")).toBeNull();
    expect(parseWebhookPayload("null")).toBeNull();
  });

  it("returns null when events is not an array", () => {
    expect(parseWebhookPayload('{"events":{}}')).toBeNull();
  });
});

describe("event narrowing", () => {
  it("narrows message events", () => {
    expect(isMessageEvent(MESSAGE_EVENT)).toBe(true);
    expect(isMessageEvent(POSTBACK_EVENT)).toBe(false);
    expect(isMessageEvent({ type: "message" })).toBe(false); // no reply token
    expect(isMessageEvent(null)).toBe(false);
  });

  it("narrows postback events", () => {
    expect(isPostbackEvent(POSTBACK_EVENT)).toBe(true);
    expect(isPostbackEvent(MESSAGE_EVENT)).toBe(false);
  });

  it("extracts message content and postback data safely", () => {
    expect(getMessageContent(MESSAGE_EVENT as never)?.id).toBe("msg-1");
    expect(getMessageContent({ message: {} } as never)).toBeNull();
    expect(getPostbackData(POSTBACK_EVENT as never)).toMatch(
      /^expense:confirm:/
    );
    expect(getPostbackData({ postback: {} } as never)).toBeNull();
  });

  it("extracts source.userId — the only trusted identity", () => {
    expect(getSourceUserId(MESSAGE_EVENT)).toBe("U123");
    expect(getSourceUserId(POSTBACK_EVENT)).toBe("U123");
    expect(getSourceUserId({ type: "follow" })).toBeNull(); // no source
    expect(
      getSourceUserId({ source: { type: "group", groupId: "G1" } })
    ).toBeNull(); // group without a user
  });
});

describe("isDuplicateWebhookEvent", () => {
  beforeEach(() => {
    clearSeenWebhookEvents();
  });

  it("flags a redelivered event id exactly once", () => {
    expect(isDuplicateWebhookEvent("evt-1")).toBe(false); // delivery 1
    expect(isDuplicateWebhookEvent("evt-1")).toBe(true); // redelivery
    expect(isDuplicateWebhookEvent("evt-1")).toBe(true); // again
    expect(isDuplicateWebhookEvent("evt-2")).toBe(false); // other event
  });
});
