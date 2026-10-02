// LINE webhook orchestration — everything between the HTTP route and
// the finance adapter. Split in two halves on purpose:
//
//   verifyWebhookRequest (synchronous, runs BEFORE the 200):
//     env check → HMAC signature over the RAW body (401 on mismatch)
//     → payload parse → duplicate-event claiming. LINE's verification
//     ping (empty events) lands here as a plain 200.
//
//   processLineEvents (async, runs in after()):
//     the slow half — text parsing, image download, OCR, DB writes and
//     replies. OCR can take ~60s worst case, far beyond LINE's reply
//     window for the HTTP response, so the route answers 200 first and
//     this half replies through the Reply API afterwards.
//
// Privacy: image bytes exist only for the OCR call and are dropped
// when it returns — never persisted, never logged, and no content URL
// is stored. Logs carry event kinds and ids only: no tokens, no
// message text, no amounts.

import type { SupabaseClient } from "@supabase/supabase-js";

import { getLineEnv, isLineApiError, type LineApiErrorKind } from "./client";
import type { LineTextMessage } from "./messages";
import {
  accountNotLinkedMessage,
  amountUnreadableMessage,
  editPromptMessage,
  expenseAlreadyActionedMessage,
  expenseCancelledMessage,
  expenseConfirmedMessage,
  expenseEditedMessage,
  expenseNotFoundMessage,
  expenseSavedMessage,
  genericErrorMessage,
  invalidEditUsageMessage,
  invalidImageTypeMessage,
  ocrFailedMessage,
  pendingReviewMessage,
  usageMessage,
} from "./messages";
import { parseEditText, parseExpenseText } from "./parse-text";
import { parsePostbackData } from "./postback";
import { LINE_SIGNATURE_HEADER, verifyLineSignature } from "./signature";
import {
  getSourceUserId,
  isDuplicateWebhookEvent,
  isMessageEvent,
  isPostbackEvent,
  getMessageContent,
  getPostbackData,
  parseWebhookPayload,
  type LineMessageEvent,
  type LinePostbackEvent,
  type LineWebhookEvent,
} from "./webhook-events";
import { isPendingExpenseError, type PendingExpenseErrorKind } from "@/lib/data/pending-expense-core";
import { isReceiptOcrError, type ReceiptExtraction } from "@/lib/ocr/receipt-ocr";
import {
  cancelPendingExpenseForLineUser,
  confirmPendingExpenseForLineUser,
  createExpenseFromLine,
  createPendingExpenseFromLine,
  getPendingExpenseForLineUser,
  isLineExpenseError,
  resolveLinkedLineAccount,
  updatePendingExpenseForLineUser,
} from "@/services/line-finance-adapter";

export { LINE_SIGNATURE_HEADER };

// ---------- Logging (ids/kinds only — never tokens/text/amounts) ----------

function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  console.info(
    JSON.stringify({
      scope: "line_webhook",
      event,
      timestamp: new Date().toISOString(),
      ...fields,
    })
  );
}

// ---------- Synchronous verification half ----------

export type WebhookCheck =
  | { status: 503 } // LINE env missing — signature checks are meaningless
  | { status: 401 } // bad signature — process nothing
  | { status: 200; events: LineWebhookEvent[] }; // claimed (non-duplicate) events

/**
 * Verifies the raw request and claims its events. MUST run over the
 * raw body string, byte-for-byte as LINE sent it, before any JSON
 * handling. Duplicate deliveries (LINE retries carry the same
 * webhookEventId) are claimed away here so after()-time processing
 * never sees the same event twice, even if deliveries overlap.
 */
export function verifyWebhookRequest(
  rawBody: string,
  signature: string | null
): WebhookCheck {
  const env = getLineEnv();
  if (!env) {
    logEvent("webhook_not_configured");
    return { status: 503 };
  }

  if (!verifyLineSignature(rawBody, signature, env.channelSecret)) {
    logEvent("webhook_signature_rejected");
    return { status: 401 };
  }
  logEvent("signature_verified");

  // Signature verified — even a body we cannot parse came from LINE,
  // so answer 200 (a 4xx would only trigger pointless redeliveries).
  const payload = parseWebhookPayload(rawBody);
  if (!payload) {
    logEvent("webhook_unparseable_body");
    return { status: 200, events: [] };
  }

  if (payload.events.length > 0) {
    logEvent("webhook_received", { received: payload.events.length });
  }

  let duplicates = 0;
  const events = payload.events.filter((event) => {
    const id = (event as { webhookEventId?: unknown }).webhookEventId;
    if (typeof id !== "string") return true;
    if (isDuplicateWebhookEvent(id)) {
      duplicates += 1;
      return false;
    }
    return true;
  });
  if (duplicates > 0) {
    logEvent("event_duplicate", { count: duplicates });
  }
  return { status: 200, events };
}

// ---------- Async processing half ----------

export type LineWebhookDeps = {
  /** Reply API wrapper. */
  reply: (replyToken: string, messages: LineTextMessage[]) => Promise<void>;
  /** Message Content API wrapper (image download). */
  downloadContent: (
    messageId: string
  ) => Promise<{ bytes: Uint8Array; contentType: string }>;
  /** OCR orchestrator. */
  extractImage: (
    bytes: Uint8Array,
    contentType: string
  ) => Promise<ReceiptExtraction>;
  /** Service-role client; null when Supabase env is missing. */
  supabase: SupabaseClient | null;
  /** Public app URL for linking instructions. */
  appUrl: string;
  now: () => Date;
};

/** Reply that never throws — a dead reply token must not kill the loop. */
async function safeReply(
  deps: LineWebhookDeps,
  replyToken: string,
  message: LineTextMessage
): Promise<void> {
  try {
    await deps.reply(replyToken, [message]);
  } catch (error) {
    const kind: LineApiErrorKind | "unknown" = isLineApiError(error)
      ? error.kind
      : "unknown";
    logEvent("line_reply_failed", { replyErrorKind: kind });
  }
}

function notLinked(deps: LineWebhookDeps): LineTextMessage {
  return accountNotLinkedMessage(deps.appUrl);
}

/** Maps pending-action errors to the reply the user should see. */
function replyForPendingError(
  deps: LineWebhookDeps,
  kind: PendingExpenseErrorKind
): LineTextMessage {
  switch (kind) {
    case "not_found":
      return expenseNotFoundMessage();
    case "not_pending":
      return expenseAlreadyActionedMessage();
    case "not_linked":
      return notLinked(deps);
    default:
      return genericErrorMessage();
  }
}

/** Handles one event end-to-end; never throws. */
async function processEvent(
  event: LineWebhookEvent,
  deps: LineWebhookDeps
): Promise<void> {
  const replyToken = (event as { replyToken?: unknown }).replyToken;
  if (typeof replyToken !== "string") return;

  const userId = getSourceUserId(event);
  if (!userId) {
    // No attributable LINE user (e.g. a group event without a user
    // id) — nothing may be written, and there is nobody to warn.
    logEvent("event_skipped_no_user", { eventType: event.type });
    return;
  }

  try {
    if (isMessageEvent(event)) {
      await handleMessageEvent(event, deps, replyToken, userId);
    } else if (isPostbackEvent(event)) {
      await handlePostbackEvent(event, deps, replyToken, userId);
    } else {
      return; // follow/unfollow etc. — nothing to process
    }
    logEvent("message_processed", { eventType: event.type });
  } catch (error) {
    const webhookEventId = (
      event as { webhookEventId?: unknown }
    ).webhookEventId;
    logEvent("event_failed", {
      eventType: event.type,
      ...(typeof webhookEventId === "string"
        ? { webhookEventId }
        : {}),
      error: error instanceof Error ? error.message : String(error),
    });
    await safeReply(deps, replyToken, genericErrorMessage());
  }
}

// ---------- Text / image messages ----------

async function handleMessageEvent(
  event: LineMessageEvent,
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string
): Promise<void> {
  const message = getMessageContent(event);
  if (!message) return;

  if (message.type === "text") {
    await handleTextMessage(deps, replyToken, userId, message.text ?? "");
    return;
  }

  if (message.type === "image") {
    await handleImageMessage(deps, replyToken, userId, message.id);
    return;
  }

  // Stickers etc. — acknowledged with silence.
  logEvent("message_ignored", { messageType: message.type });
}

async function handleTextMessage(
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string,
  text: string
): Promise<void> {
  if (!deps.supabase) {
    logEvent("supabase_not_configured");
    await safeReply(deps, replyToken, genericErrorMessage());
    return;
  }

  const trimmed = text.trim();

  // /edit <expenseId> <amount> <category> [merchant]
  if (trimmed.toLowerCase().startsWith("/edit")) {
    const parsed = parseEditText(trimmed);
    if (!parsed) {
      await safeReply(deps, replyToken, invalidEditUsageMessage());
      return;
    }
    try {
      // Date/payment/note are not editable over LINE in this round —
      // they are carried over unchanged from the pending row.
      const current = await getPendingExpenseForLineUser(
        deps.supabase,
        parsed.expenseId,
        userId
      );
      const updated = await updatePendingExpenseForLineUser(
        deps.supabase,
        parsed.expenseId,
        userId,
        {
          amount: parsed.amount,
          category: parsed.category,
          merchantName: parsed.merchant,
          expenseDate: current.expenseDate,
          paymentMethod: current.paymentMethod,
          note: current.note,
        }
      );
      logEvent("expense_edited");
      await safeReply(deps, replyToken, expenseEditedMessage(updated));
    } catch (error) {
      if (isPendingExpenseError(error)) {
        if (error.kind === "invalid_input") {
          await safeReply(deps, replyToken, {
            type: "text",
            text: error.message, // Thai, user-safe validation message
          });
        } else {
          await safeReply(deps, replyToken, replyForPendingError(deps, error.kind));
        }
        return;
      }
      throw error;
    }
    return;
  }

  // "/expense 120 อาหาร ร้านกาแฟ" or "อาหาร 120"
  const parsed = parseExpenseText(trimmed);
  if (!parsed) {
    await safeReply(deps, replyToken, usageMessage());
    return;
  }
  try {
    const expense = await createExpenseFromLine(deps.supabase, userId, parsed, {
      now: deps.now(),
    });
    logEvent("expense_created", { source: expense.source });
    await safeReply(deps, replyToken, expenseSavedMessage(expense));
  } catch (error) {
    if (isLineExpenseError(error)) {
      const message =
        error.kind === "invalid_input"
          ? { type: "text" as const, text: error.message }
          : error.kind === "account_not_linked"
            ? notLinked(deps)
            : genericErrorMessage();
      await safeReply(deps, replyToken, message);
      return;
    }
    throw error;
  }
}

async function handleImageMessage(
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string,
  messageId: string
): Promise<void> {
  if (!deps.supabase) {
    logEvent("supabase_not_configured");
    await safeReply(deps, replyToken, genericErrorMessage());
    return;
  }

  // 1. Account link FIRST — no download or OCR for unlinked users.
  const account = await resolveLinkedLineAccount(deps.supabase, userId);
  if (!account) {
    logEvent("image_rejected_not_linked");
    await safeReply(deps, replyToken, notLinked(deps));
    return;
  }

  // 2. Download the content (memory only — dropped after OCR).
  let content: { bytes: Uint8Array; contentType: string };
  try {
    content = await deps.downloadContent(messageId);
  } catch (error) {
    if (isLineApiError(error) && error.kind === "bad_content") {
      logEvent("image_rejected_bad_content");
      await safeReply(deps, replyToken, invalidImageTypeMessage());
    } else {
      const kind = isLineApiError(error) ? error.kind : "unknown";
      logEvent("image_download_failed", { downloadErrorKind: kind });
      await safeReply(deps, replyToken, genericErrorMessage());
    }
    return;
  }
  logEvent("image_downloaded", {
    contentType: content.contentType,
    byteLength: content.bytes.byteLength,
  });

  // 3. OCR — anything unreadable becomes null; nothing is guessed.
  let extraction: ReceiptExtraction;
  const ocrStartedAt = Date.now();
  logEvent("ocr_started");
  try {
    extraction = await deps.extractImage(content.bytes, content.contentType);
  } catch (error) {
    const kind = isReceiptOcrError(error) ? error.kind : "unknown";
    logEvent("ocr_failed", {
      ocrErrorKind: kind,
      durationMs: Date.now() - ocrStartedAt,
    });
    await safeReply(deps, replyToken, ocrFailedMessage());
    return;
  }
  logEvent("ocr_completed", {
    amountRead: extraction.amount != null,
    confidence: extraction.confidence,
    durationMs: Date.now() - ocrStartedAt,
  });

  // 4. Pending expense — never confirmed here; unreadable amount
  //    inserts NOTHING (0 is never used).
  try {
    const expense = await createPendingExpenseFromLine(
      deps.supabase,
      userId,
      extraction,
      { now: deps.now() }
    );
    if (!expense) {
      logEvent("ocr_amount_unreadable");
      await safeReply(deps, replyToken, amountUnreadableMessage());
      return;
    }
    logEvent("expense_pending");
    await safeReply(deps, replyToken, pendingReviewMessage(expense));
  } catch (error) {
    if (isLineExpenseError(error)) {
      const message =
        error.kind === "account_not_linked"
          ? notLinked(deps)
          : genericErrorMessage();
      await safeReply(deps, replyToken, message);
      return;
    }
    throw error;
  }
}

// ---------- Postback (quick reply actions) ----------

async function handlePostbackEvent(
  event: LinePostbackEvent,
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string
): Promise<void> {
  const parsed = parsePostbackData(getPostbackData(event));
  if (!parsed) {
    logEvent("postback_ignored");
    return;
  }
  if (!deps.supabase) {
    logEvent("supabase_not_configured");
    await safeReply(deps, replyToken, genericErrorMessage());
    return;
  }

  // Ownership is re-resolved inside every adapter call — the expense
  // id from the button data is never trusted on its own.
  try {
    if (parsed.action === "confirm") {
      const expense = await confirmPendingExpenseForLineUser(
        deps.supabase,
        parsed.expenseId,
        userId
      );
      logEvent("expense_confirmed");
      await safeReply(deps, replyToken, expenseConfirmedMessage(expense));
    } else if (parsed.action === "cancel") {
      const expense = await cancelPendingExpenseForLineUser(
        deps.supabase,
        parsed.expenseId,
        userId
      );
      logEvent("expense_cancelled");
      await safeReply(deps, replyToken, expenseCancelledMessage(expense));
    } else {
      const expense = await getPendingExpenseForLineUser(
        deps.supabase,
        parsed.expenseId,
        userId
      );
      logEvent("edit_prompted");
      await safeReply(deps, replyToken, editPromptMessage(expense));
    }
  } catch (error) {
    if (isPendingExpenseError(error)) {
      await safeReply(
        deps,
        replyToken,
        replyForPendingError(deps, error.kind)
      );
      return;
    }
    throw error;
  }
}

/** Processes claimed events sequentially; one failing event never stops the rest. */
export async function processLineEvents(
  events: LineWebhookEvent[],
  deps: LineWebhookDeps
): Promise<void> {
  for (const event of events) {
    await processEvent(event, deps);
  }
}
