// Webhook orchestration tests — the spec's LINE test list, driven
// through fake deps (reply/OCR/download) and a stubbed Supabase
// client. No network, no real LINE, no real database.

import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  processLineEvents,
  verifyWebhookRequest,
  type LineWebhookDeps,
} from "./webhook-handler";
import { computeLineSignature } from "./signature";
import {
  clearSeenWebhookEvents,
  type LineMessageEvent,
  type LinePostbackEvent,
} from "./webhook-events";
import { ReceiptOcrError, type ReceiptExtraction } from "@/lib/ocr/receipt-ocr";
import { LineApiError } from "./client";
import type { LineTextMessage } from "./messages";

// ---------- Environment ----------

const SECRET = "test-channel-secret";

beforeEach(() => {
  vi.stubEnv("LINE_CHANNEL_SECRET", SECRET);
  vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "test-access-token");
  clearSeenWebhookEvents();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// ---------- Supabase stub ----------

type ProfileRow = { id: string; display_name: string | null };

type ExpenseRowLike = Record<string, unknown> & { id: string; user_id: string };

type StubConfig = {
  profile?: ProfileRow | null;
  expense?: ExpenseRowLike | null;
  updateResult?: ExpenseRowLike | null;
};

type SupabaseCalls = {
  inserts: Record<string, unknown>[];
  updates: { payload: Record<string, unknown>; filters: { column: string; value: unknown }[] }[];
};

function makeSupabaseStub(
  config: StubConfig = {},
  calls: SupabaseCalls = { inserts: [], updates: [] }
): SupabaseClient {
  const stub = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: config.profile ?? null,
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "expenses") {
        return {
          insert: (payload: Record<string, unknown>) => {
            calls.inserts.push(payload);
            return {
              select: () => ({
                single: async () => ({
                  data: {
                    id: "22222222-2222-2222-2222-222222222222",
                    user_id: payload.user_id,
                    ...payload,
                    created_at: "2026-10-02T10:00:00.000Z",
                    updated_at: "2026-10-02T10:00:00.000Z",
                  },
                  error: null,
                }),
              }),
            };
          },
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: config.expense ?? null,
                  error: null,
                }),
              }),
            }),
          }),
          update: (payload: Record<string, unknown>) => {
            const filters: { column: string; value: unknown }[] = [];
            calls.updates.push({ payload, filters });
            const eqBuilder: {
              eq: (column: string, value: unknown) => typeof eqBuilder;
              select: () => { single: () => Promise<{ data: ExpenseRowLike | null; error: unknown }> };
            } = {
              eq: (column: string, value: unknown) => {
                filters.push({ column, value });
                return eqBuilder;
              },
              select: () => ({
                single: async () => ({
                  data: config.updateResult ?? null,
                  error: null,
                }),
              }),
            };
            return eqBuilder;
          },
        };
      }
      throw new Error(`unexpected table: ${table}`);
    },
  };
  return stub as unknown as SupabaseClient;
}

const LINKED_PROFILE: ProfileRow = {
  id: "11111111-1111-1111-1111-111111111111",
  display_name: "แม็กซ์",
};

const EXPENSE_ID = "22222222-2222-2222-2222-222222222222";

function pendingRow(overrides: Record<string, unknown> = {}): ExpenseRowLike {
  return {
    id: EXPENSE_ID,
    user_id: LINKED_PROFILE.id,
    amount: "185.00",
    merchant_name: "ร้านกาแฟ",
    expense_date: "2026-10-02",
    category: "อาหาร",
    payment_method: null,
    source: "line_receipt",
    status: "pending",
    note: "สร้างจากสลิป รอการยืนยัน",
    ai_confidence: "0.900",
    created_at: "2026-10-02T10:00:00.000Z",
    updated_at: "2026-10-02T10:00:00.000Z",
    ...overrides,
  };
}

// ---------- Webhook deps fake ----------

const EXTRACTION: ReceiptExtraction = {
  amount: 185,
  merchantName: "ร้านกาแฟ",
  expenseDate: "2026-10-02",
  paymentMethod: "เงินสด",
  category: "อาหาร",
  confidence: 0.9,
};

type DepsLog = {
  replies: { replyToken: string; messages: LineTextMessage[] }[];
  downloads: string[];
  extractions: { byteLength: number; contentType: string }[];
};

type DepsOverrides = {
  supabase?: SupabaseClient | null;
  supabaseConfig?: StubConfig;
  supabaseCalls?: SupabaseCalls;
  extractImage?: (
    bytes: Uint8Array,
    contentType: string
  ) => Promise<ReceiptExtraction>;
  downloadContent?: (
    messageId: string
  ) => Promise<{ bytes: Uint8Array; contentType: string }>;
  reply?: LineWebhookDeps["reply"];
};

function makeDeps(overrides: DepsOverrides = {}): {
  deps: LineWebhookDeps;
  log: DepsLog;
  supabaseCalls: SupabaseCalls;
} {
  const log: DepsLog = { replies: [], downloads: [], extractions: [] };
  const supabaseCalls = overrides.supabaseCalls ?? { inserts: [], updates: [] };
  const deps: LineWebhookDeps = {
    reply: async (replyToken, messages) => {
      log.replies.push({ replyToken, messages });
      await overrides.reply?.(replyToken, messages);
    },
    downloadContent:
      overrides.downloadContent ??
      (async (messageId) => {
        log.downloads.push(messageId);
        return { bytes: new Uint8Array([1, 2, 3]), contentType: "image/jpeg" };
      }),
    extractImage:
      overrides.extractImage ??
      (async (bytes, contentType) => {
        log.extractions.push({ byteLength: bytes.byteLength, contentType });
        return EXTRACTION;
      }),
    supabase:
      "supabase" in overrides
        ? (overrides.supabase ?? null)
        : makeSupabaseStub(overrides.supabaseConfig, supabaseCalls),
    appUrl: "http://localhost:4000",
    now: () => new Date("2026-10-02T03:00:00.000Z"),
  };
  return { deps, log, supabaseCalls };
}

// ---------- Event builders ----------

let eventSeq = 0;

function textEvent(text: string, userId = "U123"): LineMessageEvent {
  eventSeq += 1;
  return {
    type: "message",
    replyToken: `rt-${eventSeq}`,
    webhookEventId: `evt-${eventSeq}`,
    timestamp: 1759400000000,
    source: { type: "user", userId },
    message: { id: `msg-${eventSeq}`, type: "text", text },
  };
}

function imageEvent(userId = "U123"): LineMessageEvent {
  eventSeq += 1;
  return {
    type: "message",
    replyToken: `rt-${eventSeq}`,
    webhookEventId: `evt-${eventSeq}`,
    timestamp: 1759400000000,
    source: { type: "user", userId },
    message: { id: `msg-${eventSeq}`, type: "image" },
  };
}

function postbackEvent(data: string, userId = "U123"): LinePostbackEvent {
  eventSeq += 1;
  return {
    type: "postback",
    replyToken: `rt-${eventSeq}`,
    webhookEventId: `evt-${eventSeq}`,
    timestamp: 1759400000000,
    source: { type: "user", userId },
    postback: { data },
  };
}

/** First reply message text of the (single) recorded reply. */
function firstReplyText(log: DepsLog): string {
  expect(log.replies).toHaveLength(1);
  const message = log.replies[0].messages[0];
  expect(message.type).toBe("text");
  return (message as { text: string }).text;
}

// ---------- verifyWebhookRequest ----------

describe("verifyWebhookRequest", () => {
  it("returns 401 on a wrong signature and processes nothing", () => {
    const body = JSON.stringify({ events: [textEvent("อาหาร 120")] });
    const check = verifyWebhookRequest(body, "definitely-not-valid=");
    expect(check.status).toBe(401);
  });

  it("returns 401 when the signature header is missing", () => {
    const check = verifyWebhookRequest('{"events":[]}', null);
    expect(check.status).toBe(401);
  });

  it("answers 200 with zero events for LINE's verification ping", () => {
    const body = JSON.stringify({ destination: "Ubot", events: [] });
    const signature = computeLineSignature(body, SECRET);
    const check = verifyWebhookRequest(body, signature);
    expect(check.status).toBe(200);
    expect(check).toEqual({ status: 200, events: [] });
  });

  it("claims events from a correctly signed payload", () => {
    const body = JSON.stringify({ events: [textEvent("อาหาร 120")] });
    const signature = computeLineSignature(body, SECRET);
    const check = verifyWebhookRequest(body, signature);
    if (check.status !== 200) throw new Error("expected 200");
    expect(check.events).toHaveLength(1);
  });

  it("drops a duplicate (redelivered) event id", () => {
    const event = textEvent("อาหาร 120");
    const body = JSON.stringify({ events: [event] });
    const signature = computeLineSignature(body, SECRET);

    const first = verifyWebhookRequest(body, signature);
    const second = verifyWebhookRequest(body, signature); // redelivery

    if (first.status !== 200 || second.status !== 200) {
      throw new Error("expected 200");
    }
    expect(first.events).toHaveLength(1);
    expect(second.events).toHaveLength(0);
  });

  it("returns 503 when the LINE env is not configured", () => {
    vi.stubEnv("LINE_CHANNEL_SECRET", "");
    vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "");
    const body = JSON.stringify({ events: [] });
    const check = verifyWebhookRequest(
      body,
      computeLineSignature(body, SECRET)
    );
    expect(check.status).toBe(503);
  });

  it("answers 200 (with no events) for a signed but unparseable body", () => {
    const body = "not-json-but-signed";
    const signature = computeLineSignature(body, SECRET);
    const check = verifyWebhookRequest(body, signature);
    expect(check.status).toBe(200);
  });
});

// ---------- Text expenses ----------

describe("processLineEvents — text messages", () => {
  it("creates a confirmed expense and replies the saved card", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
    });

    await processLineEvents([textEvent("/expense 120 อาหาร ร้านกาแฟ")], deps);

    expect(supabaseCalls.inserts).toHaveLength(1);
    expect(supabaseCalls.inserts[0]).toMatchObject({
      user_id: LINKED_PROFILE.id,
      amount: 120,
      category: "อาหาร",
      merchant_name: "ร้านกาแฟ",
      source: "line_text",
      status: "confirmed",
    });
    expect(firstReplyText(log)).toContain("บันทึกรายจ่ายแล้ว");
  });

  it("replies usage help for unparseable text", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
    });

    await processLineEvents([textEvent("สวัสดี")], deps);

    expect(supabaseCalls.inserts).toHaveLength(0);
    expect(firstReplyText(log)).toContain("รูปแบบที่รองรับ");
  });

  it("replies the validation message for a bad category", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });

    await processLineEvents([textEvent("ไม่มีหมวดนี้ 120")], deps);

    expect(firstReplyText(log)).toContain("หมวดหมู่ไม่ถูกต้อง");
  });

  it("replies the linking instruction when the account is not linked", async () => {
    const { deps, log, supabaseCalls } = makeDeps({ supabaseConfig: { profile: null } });

    await processLineEvents([textEvent("อาหาร 120")], deps);

    expect(supabaseCalls.inserts).toHaveLength(0);
    expect(firstReplyText(log)).toContain("ยังไม่ได้เชื่อมบัญชี");
  });
});

// ---------- Image receipts ----------

describe("processLineEvents — image messages", () => {
  it("checks the account link BEFORE downloading anything", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: null } });

    await processLineEvents([imageEvent()], deps);

    expect(log.downloads).toHaveLength(0);
    expect(firstReplyText(log)).toContain("ยังไม่ได้เชื่อมบัญชี");
  });

  it("downloads → OCR → creates a PENDING expense with review quick replies", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
    });

    await processLineEvents([imageEvent()], deps);

    expect(log.downloads).toHaveLength(1);
    expect(log.extractions).toEqual([
      { byteLength: 3, contentType: "image/jpeg" },
    ]);
    expect(supabaseCalls.inserts).toHaveLength(1);
    expect(supabaseCalls.inserts[0]).toMatchObject({
      user_id: LINKED_PROFILE.id,
      amount: 185,
      source: "line_receipt",
      status: "pending",
      ai_confidence: 0.9,
    });

    const text = firstReplyText(log);
    expect(text).toContain("รอตรวจสอบ");
    const quickReply = log.replies[0].messages[0].quickReply;
    expect(quickReply?.items.map((item) => item.action.label)).toEqual([
      "ยืนยัน",
      "แก้ไข",
      "ยกเลิก",
    ]);
  });

  it("never persists image bytes or content URLs — structured fields only", async () => {
    const { deps, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
    });

    await processLineEvents([imageEvent()], deps);

    const insert = supabaseCalls.inserts[0];
    expect(Object.keys(insert).sort()).toEqual([
      "ai_confidence",
      "amount",
      "category",
      "expense_date",
      "merchant_name",
      "note",
      "payment_method",
      "source",
      "status",
      "user_id",
    ]);
    const serialized = JSON.stringify(insert);
    expect(serialized).not.toContain("msg-"); // no message/content id
    expect(serialized).not.toMatch(/base64|http/); // no bytes, no URLs
  });

  it("rejects unsupported image content types before OCR", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
      downloadContent: async () => {
        throw new LineApiError("bad_content", "unsupported content type: video/mp4");
      },
    });

    await processLineEvents([imageEvent()], deps);

    expect(firstReplyText(log)).toContain("JPG, PNG หรือ WEBP");
  });

  it("replies a generic error when the content download fails", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
      downloadContent: async () => {
        throw new LineApiError("http_error", "LINE content download failed (HTTP 404)");
      },
    });

    await processLineEvents([imageEvent()], deps);

    expect(firstReplyText(log)).toContain("ข้อผิดพลาด");
  });

  it("replies the OCR-failure message when OCR times out", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
      extractImage: async () => {
        throw new ReceiptOcrError("timeout", "OCR did not finish within 30000ms");
      },
    });

    await processLineEvents([imageEvent()], deps);

    expect(firstReplyText(log)).toContain("อ่านสลิปไม่สำเร็จ");
  });

  it("inserts NOTHING and asks for the amount when OCR cannot read it", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
      extractImage: async () => ({ ...EXTRACTION, amount: null }),
    });

    await processLineEvents([imageEvent()], deps);

    expect(supabaseCalls.inserts).toHaveLength(0);
    const text = firstReplyText(log);
    expect(text).toContain("อ่านยอดรวมจากสลิปไม่ได้");
    expect(text).toContain("ยังไม่ได้บันทึกรายการ");
  });
});

// ---------- Postback actions ----------

describe("processLineEvents — postbacks", () => {
  it("confirms the owner's pending expense", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: {
        profile: LINKED_PROFILE,
        expense: pendingRow(),
        updateResult: pendingRow({ status: "confirmed" }),
      },
    });

    await processLineEvents(
      [postbackEvent(`expense:confirm:${EXPENSE_ID}`)],
      deps
    );

    expect(supabaseCalls.updates).toHaveLength(1);
    expect(supabaseCalls.updates[0].payload).toEqual({ status: "confirmed" });
    expect(firstReplyText(log)).toContain("ยืนยันแล้ว");
  });

  it("cancels the owner's pending expense (row kept)", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: {
        profile: LINKED_PROFILE,
        expense: pendingRow(),
        updateResult: pendingRow({ status: "cancelled" }),
      },
    });

    await processLineEvents(
      [postbackEvent(`expense:cancel:${EXPENSE_ID}`)],
      deps
    );

    expect(supabaseCalls.updates[0].payload).toEqual({ status: "cancelled" });
    expect(firstReplyText(log)).toContain("ยกเลิกรายการแล้ว");
  });

  it("refuses another user's expense id (not_found, indistinguishable)", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      // Linked profile exists for THIS line user, but the load returns
      // null — exactly what the core does for someone else's row.
      supabaseConfig: { profile: LINKED_PROFILE, expense: null },
    });

    await processLineEvents(
      [postbackEvent(`expense:confirm:${EXPENSE_ID}`)],
      deps
    );

    expect(supabaseCalls.updates).toHaveLength(0);
    expect(firstReplyText(log)).toContain("ไม่พบรายการนี้");
  });

  it("tells the user when the expense was already actioned", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: {
        profile: LINKED_PROFILE,
        expense: pendingRow({ status: "confirmed" }),
      },
    });

    await processLineEvents(
      [postbackEvent(`expense:confirm:${EXPENSE_ID}`)],
      deps
    );

    expect(firstReplyText(log)).toContain("ดำเนินการไปแล้ว");
  });

  it("replies the edit instructions for the edit action", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE, expense: pendingRow() },
    });

    await processLineEvents(
      [postbackEvent(`expense:edit:${EXPENSE_ID}`)],
      deps
    );

    expect(firstReplyText(log)).toContain(`/edit ${EXPENSE_ID}`);
  });

  it("ignores foreign postback data silently", async () => {
    const { deps, log } = makeDeps();

    await processLineEvents([postbackEvent("something:else:1")], deps);

    expect(log.replies).toHaveLength(0);
  });

  it("replies the linking instruction when the actor is not linked", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: null } });

    await processLineEvents(
      [postbackEvent(`expense:confirm:${EXPENSE_ID}`)],
      deps
    );

    expect(firstReplyText(log)).toContain("ยังไม่ได้เชื่อมบัญชี");
  });
});

// ---------- /edit text command ----------

describe("processLineEvents — /edit", () => {
  it("edits amount/category/merchant, keeps pending, re-attaches buttons", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: {
        profile: LINKED_PROFILE,
        expense: pendingRow(),
        updateResult: pendingRow({ amount: "200.00", merchant_name: "ร้านใหม่" }),
      },
    });

    await processLineEvents(
      [textEvent(`/edit ${EXPENSE_ID} 200 อาหาร ร้านใหม่`)],
      deps
    );

    expect(supabaseCalls.updates).toHaveLength(1);
    expect(supabaseCalls.updates[0].payload).toMatchObject({
      amount: 200,
      category: "อาหาร",
      merchant_name: "ร้านใหม่",
    });
    const text = firstReplyText(log);
    expect(text).toContain("แก้ไขรายการแล้ว");
    expect(log.replies[0].messages[0].quickReply).toBeDefined();
  });

  it("replies the edit usage for a malformed /edit", async () => {
    const { deps, log } = makeDeps();

    await processLineEvents([textEvent("/edit 123")], deps);

    expect(firstReplyText(log)).toContain("รูปแบบแก้ไขไม่ถูกต้อง");
  });
});

// ---------- Resilience ----------

describe("processLineEvents — resilience", () => {
  it("a failing reply never breaks the remaining events", async () => {
    let calls = 0;
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
      reply: async () => {
        calls += 1;
        if (calls === 1) {
          throw new LineApiError("http_error", "LINE reply failed (HTTP 400)");
        }
      },
    });

    await processLineEvents(
      [textEvent("อาหาร 120"), textEvent("เดินทาง 60")],
      deps
    );

    expect(log.replies).toHaveLength(2); // both attempted
    expect(supabaseCalls.inserts).toHaveLength(2);
  });

  it("skips events without an attributable LINE user (group chat)", async () => {
    const { deps, log } = makeDeps();

    const groupEvent = {
      ...textEvent("อาหาร 120"),
      source: { type: "group", groupId: "G1" }, // no userId
    };
    await processLineEvents([groupEvent], deps);

    expect(log.replies).toHaveLength(0);
  });

  it("replies a generic error when Supabase is not configured", async () => {
    const { deps, log } = makeDeps({ supabase: null });

    await processLineEvents([textEvent("อาหาร 120")], deps);

    expect(firstReplyText(log)).toContain("ข้อผิดพลาด");
  });

  it("ignores non-text/non-image message types", async () => {
    const { deps, log } = makeDeps();

    await processLineEvents([
      { ...textEvent("sticker"), message: { id: "m", type: "sticker" } },
    ], deps);

    expect(log.replies).toHaveLength(0);
  });
});
