// Webhook orchestration tests — the spec's LINE test list, driven
// through fake deps (reply/OCR/download) and a stubbed Supabase
// client. No network, no real LINE, no real database.

import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  claimWebhookEvents,
  processLineEvents,
  verifyWebhookRequest,
  type LineWebhookDeps,
} from "./webhook-handler";
import { computeLineSignature } from "./signature";
import type {
  LineMessageEvent,
  LinePostbackEvent,
  LineWebhookEvent,
} from "./webhook-events";
import {
  extractReceiptData,
  ReceiptOcrError,
  type ReceiptExtraction,
  type ReceiptOcrProvider,
} from "@/lib/ocr/receipt-ocr";
import { LineApiError } from "./client";
import type { LineMessage } from "./messages";

// ---------- Environment ----------

const SECRET = "test-channel-secret";

beforeEach(() => {
  vi.stubEnv("LINE_CHANNEL_SECRET", SECRET);
  vi.stubEnv("LINE_CHANNEL_ACCESS_TOKEN", "test-access-token");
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
  prefsRow?: Record<string, unknown> | null;
  /** Rows for the dashboard-core list read (empty by default). */
  expenseRows?: ExpenseRowLike[];
  /** Rows for the /pending list read (empty by default). */
  pendingRows?: ExpenseRowLike[];
  /** Row behind /link <code> (line_link_codes). */
  linkCodeRow?: { user_id: string; code: string; expires_at: string } | null;
  /** Failed /link tries for this LINE user (line_link_attempts). */
  linkAttemptRow?: { failed_count: number; window_started_at: string } | null;
  /** Successive answers to the receipt-hash lookup (null = no match). */
  receiptMatches?: (ExpenseRowLike | null)[];
  /** Insert fails with a unique violation, as when a concurrent
   *  request stored the same slip first. */
  insertConflict?: boolean;
  /** Answer of the pay_recurring_bill_for_user RPC. */
  billPayResult?: { data: Record<string, unknown> | null; error: { message: string } | null };
};

type SupabaseCalls = {
  inserts: Record<string, unknown>[];
  updates: { payload: Record<string, unknown>; filters: { column: string; value: unknown }[] }[];
  prefsUpserts?: Record<string, unknown>[];
  rpcs?: { name: string; args: Record<string, unknown> }[];
};

function makeSupabaseStub(
  config: StubConfig = {},
  calls: SupabaseCalls = { inserts: [], updates: [] }
): SupabaseClient {
  const stub = {
    async rpc(name: string, args: Record<string, unknown>) {
      (calls.rpcs ??= []).push({ name, args });
      return config.billPayResult ?? { data: null, error: { message: "unexpected rpc" } };
    },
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
          update: (payload: Record<string, unknown>) => ({
            eq: async () => ({ data: null, error: null, payload }),
          }),
        };
      }
      if (table === "line_link_attempts") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: config.linkAttemptRow ?? null,
                error: null,
              }),
            }),
          }),
          upsert: async () => ({ error: null }),
          delete: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      }
      if (table === "line_link_codes") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: config.linkCodeRow ?? null,
                error: null,
              }),
            }),
          }),
          delete: () => ({
            eq: async () => ({ error: null }),
          }),
        };
      }
      if (table === "notification_settings") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: config.prefsRow ?? null,
                error: null,
              }),
            }),
          }),
          upsert: (payload: Record<string, unknown>) => {
            (calls.prefsUpserts ??= []).push(payload);
            return {
              select: () => ({
                single: async () => ({
                  // New model: absent columns default OFF (opt-in).
                  data: {
                    bill_reminder_enabled: false,
                    pending_receipt_reminder_enabled: false,
                    ...payload,
                  },
                  error: null,
                }),
              }),
            };
          },
        };
      }
      if (table === "incomes") {
        // Snapshot reads are empty; the รายรับ write path records
        // inserts and echoes a stored row.
        return {
          select: () => ({
            eq: () => ({
              gte: () => pageQuery([]),
            }),
          }),
          insert: (payload: Record<string, unknown>) => {
            calls.inserts.push(payload);
            return {
              select: () => ({
                single: async () => ({
                  data: {
                    id: "income-1",
                    ...payload,
                    amount: String(payload.amount),
                    created_at: "2026-10-03T10:00:00.000Z",
                    updated_at: "2026-10-03T10:00:00.000Z",
                  },
                  error: null,
                }),
              }),
            };
          },
        };
      }
      if (["transaction_analysis", "recurring_bills", "installment_plans", "installment_payments"].includes(table)) return { select: () => pageQuery([]) };
      if (table === "financial_settings") {
        // Snapshot reads — empty by default (empty-state paths); the
        // numbers themselves are covered by dashboard-core tests.
        if (table === "financial_settings") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          };
        }
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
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
                single: async () =>
                  config.insertConflict
                    ? { data: null, error: { code: "23505", message: "duplicate key" } }
                    : {
                        data: {
                          id: "22222222-2222-2222-2222-222222222222",
                          user_id: payload.user_id,
                          ...payload,
                          created_at: "2026-10-02T10:00:00.000Z",
                          updated_at: "2026-10-02T10:00:00.000Z",
                        },
                        error: null,
                      },
              }),
            };
          },
          select: () => ({
            eq: () => ({
              // pending-expense-core load chain + /pending list chain
              eq: () => ({
                // receipt-hash lookup chain
                neq: () => ({
                  maybeSingle: async () => ({
                    data: config.receiptMatches?.shift() ?? null,
                    error: null,
                  }),
                }),
                maybeSingle: async () => ({
                  data: config.expense ?? null,
                  error: null,
                }),
                order: () => ({
                  limit: async () => ({
                    data: config.pendingRows ?? [],
                    error: null,
                  }),
                }),
              }),
              // dashboard-core selectAll chain (date window via .or)
              or: () => pageQuery(config.expenseRows ?? []),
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
  replies: { replyToken: string; messages: LineMessage[] }[];
  /** LINE user ids the loading animation was shown to. */
  loading: string[];
  downloads: string[];
  extractions: { byteLength: number; contentType: string }[];
};

type DepsOverrides = {
  supabase?: SupabaseClient | null;
  supabaseConfig?: StubConfig;
  supabaseCalls?: SupabaseCalls;
  extractImage?: LineWebhookDeps["extractImage"];
  downloadContent?: LineWebhookDeps["downloadContent"];
  reply?: LineWebhookDeps["reply"];
  showLoading?: LineWebhookDeps["showLoading"];
};

function makeDeps(overrides: DepsOverrides = {}): {
  deps: LineWebhookDeps;
  log: DepsLog;
  supabaseCalls: SupabaseCalls;
} {
  const log: DepsLog = { replies: [], loading: [], downloads: [], extractions: [] };
  const supabaseCalls =
    overrides.supabaseCalls ?? { inserts: [], updates: [], prefsUpserts: [] };
  const deps: LineWebhookDeps = {
    reply: async (replyToken, messages) => {
      log.replies.push({ replyToken, messages });
      await overrides.reply?.(replyToken, messages);
    },
    showLoading: async (lineUserId) => {
      log.loading.push(lineUserId);
      await overrides.showLoading?.(lineUserId);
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
    deadline: Date.parse("2026-10-02T03:00:00.000Z") + 50_000,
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

function imageEvent(userId = "U123", imageSet?: unknown): LineMessageEvent {
  eventSeq += 1;
  return {
    type: "message",
    replyToken: `rt-${eventSeq}`,
    webhookEventId: `evt-${eventSeq}`,
    timestamp: 1759400000000,
    source: { type: "user", userId },
    message: {
      id: `msg-${eventSeq}`,
      type: "image",
      ...(imageSet === undefined ? {} : { imageSet }),
    },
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
/** Collects every text component inside a flex message. */
function messageTexts(message: LineMessage): string[] {
  const texts: string[] = [message.altText];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== "object" || node === null) return;
    const obj = node as Record<string, unknown>;
    if (obj.type === "text" && typeof obj.text === "string") texts.push(obj.text);
    if (obj.type === "button" && obj.action && typeof obj.action === "object") {
      const action = obj.action as { label?: string; uri?: string; text?: string };
      texts.push(String(action.label ?? ""));
      if (action.uri) texts.push(action.uri);
      if (action.text) texts.push(action.text);
    }
    for (const key of ["contents", "header", "body", "footer"]) {
      if (obj[key] !== undefined) walk(obj[key]);
    }
  };
  walk(message.contents);
  return texts;
}

function firstReplyText(log: DepsLog): string {
  expect(log.replies).toHaveLength(1);
  return messageTexts(log.replies[0].messages[0]).join(" ");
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

    await processLineEvents([textEvent("อาหาร 120 ร้านกาแฟ")], deps);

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

  it("the removed /expense and /income forms save nothing and get usage help", async () => {
    for (const text of ["/expense 120 อาหาร ร้านกาแฟ", "/income 45000 เงินเดือน"]) {
      const { deps, log, supabaseCalls } = makeDeps({
        supabaseConfig: { profile: LINKED_PROFILE },
      });

      await processLineEvents([textEvent(text)], deps);

      expect(supabaseCalls.inserts).toHaveLength(0);
      expect(firstReplyText(log)).toContain("รูปแบบที่รองรับ");
    }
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
    // The review actions now live as flex footer buttons.
    const reply = log.replies[0].messages[0];
    if (reply.type !== "flex" || reply.contents.type !== "bubble") {
      throw new Error("expected a flex bubble");
    }
    const labels = (reply.contents.footer?.contents ?? [])
      .filter((c) => c.type === "button")
      .map((c) =>
        c.type === "button" && "label" in c.action ? c.action.label : ""
      )
      .join(",");
    expect(labels).toContain("ยืนยัน");
    expect(labels).toContain("แก้ไข");
    expect(labels).toContain("ยกเลิก");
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
      "receipt_hash",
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

describe("processLineEvents — slips per send", () => {
  const LIMIT_TITLE = "ส่งสลิปได้ครั้งละไม่เกิน 5 ใบ";
  const linked = () => makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
  const repliesTo = (log: DepsLog) => log.replies.map((reply) => reply.replyToken);
  const replyTexts = (log: DepsLog) =>
    log.replies.map((reply) => messageTexts(reply.messages[0]).join(" "));

  it("reads all five slips of a five-image send with no notice", async () => {
    const { deps, log, supabaseCalls } = linked();
    const events = Array.from({ length: 5 }, () => imageEvent());

    await processLineEvents(events, deps);

    expect(log.downloads).toEqual(events.map((e) => e.message.id));
    expect(log.extractions).toHaveLength(5);
    expect(supabaseCalls.inserts).toHaveLength(5);
    expect(replyTexts(log).some((text) => text.includes(LIMIT_TITLE))).toBe(false);
  });

  it("reads the first five of a delivery, notices on the sixth, stays silent after", async () => {
    const { deps, log, supabaseCalls } = linked();
    const events = Array.from({ length: 7 }, () => imageEvent());

    await processLineEvents(events, deps);

    expect(log.downloads).toEqual(events.slice(0, 5).map((e) => e.message.id));
    expect(log.extractions).toHaveLength(5);
    expect(supabaseCalls.inserts).toHaveLength(5);
    expect(repliesTo(log)).toEqual(events.slice(0, 6).map((e) => e.replyToken));
    const notices = replyTexts(log).filter((text) => text.includes(LIMIT_TITLE));
    expect(notices).toHaveLength(1);
    expect(notices[0]).toContain("ใบที่เหลือยังไม่ได้อ่าน");
    expect(replyTexts(log)[5]).toBe(notices[0]);
  });

  it("counts each user's images separately within a delivery", async () => {
    const { deps, log } = linked();
    const events = [
      ...Array.from({ length: 5 }, () => imageEvent("U123")),
      imageEvent("U456"),
    ];

    await processLineEvents(events, deps);

    expect(log.downloads).toHaveLength(6);
    expect(replyTexts(log).some((text) => text.includes(LIMIT_TITLE))).toBe(false);
  });

  it("uses imageSet.index when LINE splits one send across deliveries", async () => {
    const set = (index: number) => ({ id: "set-1", index, total: 8 });
    const fifth = linked();
    await processLineEvents([imageEvent("U123", set(5))], fifth.deps);
    expect(fifth.log.downloads).toHaveLength(1);
    expect(fifth.supabaseCalls.inserts).toHaveLength(1);

    const sixth = linked();
    const sixthEvent = imageEvent("U123", set(6));
    await processLineEvents([sixthEvent], sixth.deps);
    expect(sixth.log.downloads).toHaveLength(0);
    expect(sixth.supabaseCalls.inserts).toHaveLength(0);
    expect(repliesTo(sixth.log)).toEqual([sixthEvent.replyToken]);
    expect(firstReplyText(sixth.log)).toContain(LIMIT_TITLE);

    for (const index of [7, 8]) {
      const later = linked();
      await processLineEvents([imageEvent("U123", set(index))], later.deps);
      expect(later.log.downloads).toHaveLength(0);
      expect(later.log.replies).toHaveLength(0);
    }
  });

  it("an imageSet index outranks the delivery count", async () => {
    const { deps, log } = linked();
    const events = Array.from({ length: 6 }, (_, i) =>
      imageEvent("U123", { id: "set-2", index: i + 1, total: 6 })
    );
    events.unshift(imageEvent("U123"), imageEvent("U123"));

    await processLineEvents(events, deps);

    expect(log.downloads).toHaveLength(7);
    expect(replyTexts(log).filter((text) => text.includes(LIMIT_TITLE))).toHaveLength(1);
  });
});

// ---------- Postback actions ----------

describe("processLineEvents — duplicate slips", () => {
  // sha256 of the fake download's bytes [1, 2, 3]
  const HASH = "039058c6f2c0cb492c533b0a4d14ef77cc0f78abccced5287d84a1a2011cfb81";

  it("stores the slip's hash with the new pending expense", async () => {
    const { deps, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
    });
    await processLineEvents([imageEvent()], deps);
    expect(supabaseCalls.inserts[0]).toMatchObject({ receipt_hash: HASH });
  });

  it("re-sends the waiting card instead of reading the same slip again", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE, receiptMatches: [pendingRow()] },
    });
    await processLineEvents([imageEvent()], deps);
    expect(log.extractions).toHaveLength(0);
    expect(supabaseCalls.inserts).toHaveLength(0);
    const text = firstReplyText(log);
    expect(text).toContain("สลิปนี้ส่งมาแล้ว");
    expect(text).toContain("ยืนยัน");
  });

  it("says the slip is already recorded when it was confirmed", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: {
        profile: LINKED_PROFILE,
        receiptMatches: [pendingRow({ status: "confirmed" })],
      },
    });
    await processLineEvents([imageEvent()], deps);
    expect(supabaseCalls.inserts).toHaveLength(0);
    const text = firstReplyText(log);
    expect(text).toContain("สลิปนี้บันทึกไปแล้ว");
    expect(text).toContain("185");
  });

  it("answers with the stored card when a concurrent copy won the insert", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: {
        profile: LINKED_PROFILE,
        receiptMatches: [null, pendingRow()],
        insertConflict: true,
      },
    });
    await processLineEvents([imageEvent()], deps);
    expect(firstReplyText(log)).toContain("สลิปนี้ส่งมาแล้ว");
  });
});

describe("processLineEvents — bill payment button", () => {
  const BILL_ID = "33333333-3333-3333-3333-333333333333";
  const data = `bill:pay:${BILL_ID}:2026-10-12`;

  it("pays the occurrence for the linked user and confirms it", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: {
        profile: LINKED_PROFILE,
        billPayResult: {
          data: pendingRow({
            amount: "450.00", merchant_name: "ค่ามือถือ", category: "บิล",
            source: "line_text", status: "confirmed", note: "จ่ายบิลประจำ งวด 2026-10-12",
          }),
          error: null,
        },
      },
    });
    await processLineEvents([postbackEvent(data)], deps);
    expect(supabaseCalls.rpcs).toEqual([
      {
        name: "pay_recurring_bill_for_user",
        args: {
          p_user_id: LINKED_PROFILE.id,
          p_bill_id: BILL_ID,
          p_due_date: "2026-10-12",
          p_source: "line_text",
        },
      },
    ]);
    const text = firstReplyText(log);
    expect(text).toContain("บันทึกจ่ายบิลแล้ว");
    expect(text).toContain("ค่ามือถือ");
    expect(text).toContain("450");
  });

  it("says so when that occurrence was already paid", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: {
        profile: LINKED_PROFILE,
        billPayResult: { data: null, error: { message: "already_paid" } },
      },
    });
    await processLineEvents([postbackEvent(data)], deps);
    expect(firstReplyText(log)).toContain("จ่ายแล้ว");
  });

  it("never pays for an unlinked LINE user", async () => {
    const { deps, log, supabaseCalls } = makeDeps({ supabaseConfig: { profile: null } });
    await processLineEvents([postbackEvent(data)], deps);
    expect(supabaseCalls.rpcs ?? []).toEqual([]);
    expect(firstReplyText(log)).toContain("ยังไม่ได้เชื่อมบัญชี");
  });
});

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
    const reply = log.replies[0].messages[0];
    expect(reply.type).toBe("flex"); // card with confirm/cancel buttons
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

// ---------- UX round: menu / help / summary / bills / income / notify ----------

describe("processLineEvents — Rich Menu actions", () => {
  it("replies the help guide for menu:help", async () => {
    const { deps, log } = makeDeps();
    await processLineEvents([postbackEvent("menu:help")], deps);
    expect(firstReplyText(log)).toContain("วิธีใช้งาน");
  });

  it("replies the expense format prompt for menu:add_expense", async () => {
    const { deps, log } = makeDeps();
    await processLineEvents([postbackEvent("menu:add_expense")], deps);
    expect(firstReplyText(log)).toContain("<หมวด> <ยอด> [ไปยัง]");
  });

  it("replies the income format prompt for menu:add_income", async () => {
    const { deps, log } = makeDeps();
    await processLineEvents([postbackEvent("menu:add_income")], deps);
    expect(firstReplyText(log)).toContain("รายรับ <ยอด> <ประเภท>");
  });

  it("replies the summary EMPTY STATE when the month has no data (no fake numbers)", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    await processLineEvents([postbackEvent("menu:monthly_summary")], deps);
    expect(firstReplyText(log)).toContain("ยังไม่มีข้อมูลในเดือนนี้");
  });

  it("replies the linking instruction for menu:monthly_summary when unlinked", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: null } });
    await processLineEvents([postbackEvent("menu:monthly_summary")], deps);
    expect(firstReplyText(log)).toContain("ยังไม่ได้เชื่อมบัญชี");
  });

  it("replies the bills EMPTY STATE when no bills exist", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    await processLineEvents([postbackEvent("menu:upcoming_bills")], deps);
    expect(firstReplyText(log)).toContain("ไม่มีบิลที่กำลังจะถึงกำหนด");
  });

  it("ignores foreign menu data (e.g. the URI action) silently", async () => {
    const { deps, log } = makeDeps();
    await processLineEvents([postbackEvent("menu:open_dashboard")], deps);
    expect(log.replies).toHaveLength(0);
  });
});

describe("processLineEvents — text commands", () => {
  it("replies help for /help and ช่วยเหลือ", async () => {
    const { deps, log } = makeDeps();
    await processLineEvents([textEvent("/help")], deps);
    expect(firstReplyText(log)).toContain("วิธีใช้งาน");

    const second = makeDeps();
    await processLineEvents([textEvent("ช่วยเหลือ")], second.deps);
    expect(firstReplyText(second.log)).toContain("วิธีใช้งาน");
  });

  it("replies the same summary for /summary", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    await processLineEvents([textEvent("/summary")], deps);
    expect(firstReplyText(log)).toContain("สรุปเดือน");
  });

  it("replies the same bills empty state for /bills", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    await processLineEvents([textEvent("/bills")], deps);
    expect(firstReplyText(log)).toContain("ไม่มีบิลที่กำลังจะถึงกำหนด");
  });

  it("creates an income from รายรับ and replies the saved card", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
    });
    await processLineEvents([textEvent("รายรับ 45000 เงินเดือน")], deps);

    expect(supabaseCalls.inserts).toHaveLength(1);
    expect(supabaseCalls.inserts[0]).toMatchObject({
      user_id: LINKED_PROFILE.id,
      amount: 45000,
      income_type: "เงินเดือน",
      source: "line_text",
    });
    expect(firstReplyText(log)).toContain("บันทึกรายรับแล้ว");
  });

  it("replies income usage for a malformed รายรับ, never an expense", async () => {
    const { deps, log, supabaseCalls } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    await processLineEvents([textEvent("รายรับ 45000")], deps);
    expect(supabaseCalls.inserts).toHaveLength(0);
    expect(firstReplyText(log)).toContain("รูปแบบรายรับไม่ถูกต้อง");
  });

  it("surfaces the validation message for a bad income type", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    await processLineEvents([textEvent("รายรับ 100 ไม่มีประเภทนี้")], deps);
    expect(firstReplyText(log)).toContain("ประเภทรายรับไม่ถูกต้อง");
  });

  it("replies notify status (defaults all OFF — opt-in) for /notify", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    await processLineEvents([textEvent("/notify")], deps);
    const text = firstReplyText(log);
    expect(text).toContain("บิลใกล้ถึงกำหนด ปิด");
    expect(text).toContain("เตือนสลิปที่รอตรวจสอบ ปิด");
  });

  it("toggles one switch with /notify bills on", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
    });
    await processLineEvents([textEvent("/notify bills on")], deps);

    expect(supabaseCalls.prefsUpserts).toEqual([
      { user_id: LINKED_PROFILE.id, bill_reminder_enabled: true },
    ]);
    const text = firstReplyText(log);
    expect(text).toContain("ตั้งค่าการแจ้งเตือนแล้ว");
    expect(text).toContain("บิลใกล้ถึงกำหนด เปิด");
    expect(text).toContain("เตือนสลิปที่รอตรวจสอบ ปิด");
  });

  it("replies notify usage for malformed switches", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    await processLineEvents([textEvent("/notify บางอย่าง on")], deps);
    expect(firstReplyText(log)).toContain("รูปแบบ /notify ไม่ถูกต้อง");
  });

  it("replies the linking instruction for /notify when unlinked", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: null } });
    await processLineEvents([textEvent("/notify")], deps);
    expect(firstReplyText(log)).toContain("ยังไม่ได้เชื่อมบัญชี");
  });
});

// ---------- /link pairing + group gate ----------

const FUTURE_ISO = new Date(Date.now() + 5 * 60 * 1000).toISOString();
const PAST_ISO = "2020-01-01T00:00:00.000Z";

describe("processLineEvents — /link pairing", () => {
  it("links the account and replies success", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: {
        linkCodeRow: { user_id: "11111111-1111-1111-1111-111111111111", code: "123456", expires_at: FUTURE_ISO },
        profile: null,
      },
    });
    await processLineEvents([textEvent("/link 123456")], deps);
    expect(firstReplyText(log)).toContain("เชื่อมต่อ LINE กับบัญชีสำเร็จแล้ว");
  });

  it("replies invalid-code when no row matches", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: { linkCodeRow: null, profile: null },
    });
    await processLineEvents([textEvent("/link 123456")], deps);
    expect(firstReplyText(log)).toContain("รหัสเชื่อมต่อไม่ถูกต้อง");
  });

  it("replies invalid-code when the code expired", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: {
        linkCodeRow: { user_id: "11111111-1111-1111-1111-111111111111", code: "123456", expires_at: PAST_ISO },
        profile: null,
      },
    });
    await processLineEvents([textEvent("/link 123456")], deps);
    expect(firstReplyText(log)).toContain("รหัสเชื่อมต่อไม่ถูกต้อง");
  });

  it("replies already-linked when this LINE id is the same account", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: {
        linkCodeRow: { user_id: "11111111-1111-1111-1111-111111111111", code: "123456", expires_at: FUTURE_ISO },
        profile: LINKED_PROFILE,
      },
    });
    await processLineEvents([textEvent("/link 123456")], deps);
    expect(firstReplyText(log)).toContain("เชื่อมต่อกับบัญชีของคุณอยู่แล้ว");
  });

  it("replies line-taken when this LINE id belongs to another account", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: {
        linkCodeRow: { user_id: "11111111-1111-1111-1111-111111111111", code: "123456", expires_at: FUTURE_ISO },
        profile: { id: "99999999-9999-9999-9999-999999999999", display_name: "คนอื่น" },
      },
    });
    await processLineEvents([textEvent("/link 123456")], deps);
    expect(firstReplyText(log)).toContain("ถูกเชื่อมต่อกับบัญชีอื่นอยู่");
  });

  it("replies rate-limited after too many wrong codes", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: {
        linkCodeRow: { user_id: "11111111-1111-1111-1111-111111111111", code: "123456", expires_at: FUTURE_ISO },
        linkAttemptRow: { failed_count: 5, window_started_at: new Date().toISOString() },
        profile: null,
      },
    });
    await processLineEvents([textEvent("/link 123456")], deps);
    expect(firstReplyText(log)).toContain("ใส่รหัสผิดหลายครั้งเกินไป");
  });

  it("replies usage for a malformed code", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    await processLineEvents([textEvent("/link abc")], deps);
    expect(firstReplyText(log)).toContain("ใช้ /link <รหัส 6 หลัก>");
  });
});

describe("processLineEvents — group gate", () => {
  it("ignores group events entirely (no reply, personal data stays 1:1)", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    const groupEvent = {
      ...textEvent("/summary"),
      source: { type: "group", groupId: "G1", userId: "U123" },
    };
    await processLineEvents([groupEvent], deps);
    expect(log.replies).toHaveLength(0);
  });

  it("ignores room events too", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: LINKED_PROFILE } });
    const roomEvent = {
      ...textEvent("อาหาร 120"),
      source: { type: "room", roomId: "R1", userId: "U123" },
    };
    await processLineEvents([roomEvent], deps);
    expect(log.replies).toHaveLength(0);
    expect(log.downloads).toHaveLength(0);
  });
});

// ---------- claimWebhookEvents (duplicate guard, DB-backed) ----------

type ClaimStubError = { code?: string; message?: string } | null;

function makeClaimStore(behavior: (id: string, seen: boolean) => ClaimStubError) {
  const inserted: string[] = [];
  const store = new Set<string>();
  const supabase = {
    from(table: string) {
      if (table !== "webhook_event_log") {
        throw new Error(`unexpected table: ${table}`);
      }
      return {
        insert(payload: { webhook_event_id: string }) {
          const id = payload.webhook_event_id;
          inserted.push(id);
          const error = behavior(id, store.has(id));
          store.add(id);
          return Promise.resolve({ error });
        },
      };
    },
  } as unknown as SupabaseClient;
  return { supabase, inserted };
}

describe("claimWebhookEvents", () => {
  it("claims every event id on first delivery", async () => {
    const { supabase, inserted } = makeClaimStore(() => null);
    const first = textEvent("อาหาร 120");
    const second = textEvent("เดินทาง 40");
    const claimed = await claimWebhookEvents(supabase, [first, second]);
    expect(claimed).toEqual([first, second]);
    expect(inserted).toHaveLength(2);
  });

  it("drops a redelivery (23505) but keeps a fresh event in the batch", async () => {
    // The store behaves like the real table: inserting an id twice
    // violates the primary key (23505).
    const { supabase } = makeClaimStore((_id, seen) =>
      seen ? { code: "23505" } : null
    );
    const original = textEvent("อาหาร 120");
    const claimed = await claimWebhookEvents(supabase, [original]);
    expect(claimed).toEqual([original]);

    // LINE redelivers the identical event alongside a brand-new one.
    const redelivered = { ...original }; // same webhookEventId
    const fresh = textEvent("เดินทาง 40");
    const second = await claimWebhookEvents(supabase, [redelivered, fresh]);
    expect(second).toEqual([fresh]);
  });

  it("fails open when the store is unreachable", async () => {
    const { supabase } = makeClaimStore(() => ({ message: "connection refused" }));
    const event = textEvent("อาหาร 120");
    const claimed = await claimWebhookEvents(supabase, [event]);
    expect(claimed).toEqual([event]);
  });

  it("passes events through untouched without a store", async () => {
    const event = textEvent("อาหาร 120");
    const claimed = await claimWebhookEvents(null, [event]);
    expect(claimed).toEqual([event]);
  });

  it("does not insert for events without a webhookEventId", async () => {
    const { supabase, inserted } = makeClaimStore(() => null);
    const follow: LineWebhookEvent = { type: "follow" };
    const claimed = await claimWebhookEvents(supabase, [follow]);
    expect(claimed).toEqual([follow]);
    expect(inserted).toEqual([]);
  });
});

// ---------- /pending — the way back to review cards ----------

describe("processLineEvents — /pending", () => {
  const PENDING_ROW = {
    id: "33333333-3333-3333-3333-333333333333",
    user_id: "11111111-1111-1111-1111-111111111111",
    amount: "250",
    merchant_name: "ร้านข้าวมันไก่",
    expense_date: "2026-10-01",
    category: "อาหาร",
    payment_method: "เงินสด",
    source: "line_receipt",
    status: "pending",
    note: null,
    ai_confidence: 0.88,
    created_at: "2026-10-01T10:00:00.000Z",
    updated_at: "2026-10-01T10:00:00.000Z",
  };

  it("lists pending items as a flex carousel with review buttons", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE, pendingRows: [PENDING_ROW] },
    });
    await processLineEvents([textEvent("/pending")], deps);
    const reply = log.replies[0].messages[0];
    expect(reply.type).toBe("flex");
    if (reply.type !== "flex") return;
    expect(reply.contents.type).toBe("carousel");
    const text = firstReplyText(log);
    expect(text).toContain("รอตรวจสอบ");
    expect(text).toContain("฿250.00");
    expect(text).toContain("ร้านข้าวมันไก่");
    expect(text).toContain("ยืนยัน");
    expect(text).toContain("ยกเลิก");
  });

  it("replies the all-clear card when nothing is pending", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE, pendingRows: [] },
    });
    await processLineEvents([textEvent("สลิปรอตรวจ")], deps);
    expect(firstReplyText(log)).toContain("ไม่มีรายการรอตรวจสอบ");
  });

  it("unlinked users get the linking card", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: null } });
    await processLineEvents([textEvent("/pending")], deps);
    expect(firstReplyText(log)).toContain("ยังไม่ได้เชื่อมบัญชี");
  });

  it("menu:pending postback reaches the same list", async () => {
    const { deps, log } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE, pendingRows: [PENDING_ROW] },
    });
    await processLineEvents([postbackEvent("menu:pending")], deps);
    expect(firstReplyText(log)).toContain("รอตรวจสอบ");
  });
});

// ---------- Image time budget ----------
// The route's function is killed at maxDuration (60s) and the event is
// already claimed, so an image that overruns is lost with no reply.
// Every image must be answered before deps.deadline.

describe("processLineEvents — image time budget", () => {
  afterEach(() => vi.useRealTimers());

  const hangingProvider: ReceiptOcrProvider = {
    name: "hanging",
    extract: (_bytes, _type, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () =>
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }))
        );
      }),
  };

  /** Download that takes `ms`, or fails at the caller's timeout first. */
  const slowDownload =
    (ms: number): LineWebhookDeps["downloadContent"] =>
    (_messageId, timeoutMs) =>
      new Promise((resolve, reject) => {
        setTimeout(
          () =>
            timeoutMs < ms
              ? reject(new LineApiError("timeout", `no answer within ${timeoutMs}ms`))
              : resolve({ bytes: new Uint8Array([1]), contentType: "image/jpeg" }),
          Math.min(ms, timeoutMs)
        );
      });

  async function replyDelayMs(downloadMs: number): Promise<{ delay: number; text: string }> {
    vi.useFakeTimers({ now: new Date("2026-10-02T03:00:00.000Z") });
    const start = Date.now();
    let delay = -1;
    const { deps, log } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
      downloadContent: slowDownload(downloadMs),
      extractImage: (bytes, contentType, deadline) =>
        extractReceiptData(bytes, contentType, { provider: hangingProvider, deadline }),
      reply: async () => {
        delay = Date.now() - start;
      },
    });
    deps.now = () => new Date();
    deps.deadline = start + 50_000;

    const run = processLineEvents([imageEvent()], deps);
    await vi.advanceTimersByTimeAsync(180_000);
    await run;
    return { delay, text: firstReplyText(log) };
  }

  it("answers before the deadline when OCR hangs on every attempt", async () => {
    const { delay, text } = await replyDelayMs(5_000);
    expect(delay).toBeGreaterThanOrEqual(0);
    expect(delay).toBeLessThanOrEqual(50_000);
    expect(text).toContain("อ่านสลิปไม่สำเร็จ");
  });

  it("answers before the deadline when the image download is slow", async () => {
    const { delay } = await replyDelayMs(29_000);
    expect(delay).toBeGreaterThanOrEqual(0);
    expect(delay).toBeLessThanOrEqual(50_000);
  });
});

// ---------- Loading animation while a receipt is read ----------
// OCR takes seconds with nothing on screen; users then resend the same
// slip and get a duplicate pending expense.

describe("processLineEvents — loading animation", () => {
  it("shows it to a linked user before downloading the image", async () => {
    const order: string[] = [];
    const { deps, log } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
      showLoading: async () => {
        order.push("loading");
      },
      downloadContent: async () => {
        order.push("download");
        return { bytes: new Uint8Array([1]), contentType: "image/jpeg" };
      },
    });

    await processLineEvents([imageEvent("U123")], deps);

    expect(log.loading).toEqual(["U123"]);
    expect(order).toEqual(["loading", "download"]);
  });

  it("does not show it to an unlinked user", async () => {
    const { deps, log } = makeDeps({ supabaseConfig: { profile: null } });

    await processLineEvents([imageEvent()], deps);

    expect(log.loading).toEqual([]);
  });

  it("still reads the receipt when the animation request fails", async () => {
    const { deps, log, supabaseCalls } = makeDeps({
      supabaseConfig: { profile: LINKED_PROFILE },
      showLoading: async () => {
        throw new LineApiError("http_error", "LINE loading failed (HTTP 500)");
      },
    });

    await processLineEvents([imageEvent()], deps);

    expect(supabaseCalls.inserts).toHaveLength(1);
    expect(log.replies).toHaveLength(1);
  });
});

function pageQuery(rows: unknown[]) {
  const q = {
    eq: () => q, gte: () => q, or: () => q, order: () => q,
    range: async (from: number, to: number) => ({ data: rows.slice(from, to + 1), error: null }),
  };
  return q;
}
