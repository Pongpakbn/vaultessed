// LINE webhook orchestration — everything between the HTTP route and
// the finance adapter. Split in two halves on purpose:
//
//   verifyWebhookRequest (synchronous, runs BEFORE the 200):
//     env check → HMAC signature over the RAW body (401 on mismatch)
//     → payload parse. LINE's verification ping (empty events) lands
//     here as a plain 200.
//
//   claimWebhookEvents (async, also before the 200 goes out):
//     duplicate-event guard backed by the webhook_event_log table —
//     the first delivery to INSERT the webhookEventId owns the event;
//     redeliveries get 23505 and are dropped. A shared store is
//     required because serverless instances share nothing.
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
import type { LineMessage } from "./messages";
import {
  accountNotLinkedMessage,
  addExpensePromptMessage,
  addIncomePromptMessage,
  amountUnreadableMessage,
  billAlreadyPaidMessage,
  billNotFoundMessage,
  billPaidMessage,
  billsMessage,
  editPromptMessage,
  expenseAlreadyActionedMessage,
  expenseCancelledMessage,
  expenseConfirmedMessage,
  expenseEditedMessage,
  expenseNotFoundMessage,
  expenseSavedMessage,
  genericErrorMessage,
  helpMessage,
  incomeSavedMessage,
  incomeUsageMessage,
  invalidInputMessage,
  invalidEditUsageMessage,
  invalidImageTypeMessage,
  linkAlreadyLinkedMessage,
  linkInvalidCodeMessage,
  linkLineTakenMessage,
  linkRateLimitedMessage,
  linkSuccessMessage,
  linkUsageMessage,
  notifyStatusMessage,
  pendingListMessage,
  notifyUpdatedMessage,
  notifyUsageMessage,
  ocrFailedMessage,
  pendingReviewMessage,
  resentReceiptMessage,
  slipLimitMessage,
  summaryMessage,
  usageMessage,
} from "./messages";
import { parseEditText, parseExpenseText } from "./parse-text";
import {
  isBillsCommand,
  isPendingCommand,
  isHelpCommand,
  isIncomeText,
  isSummaryCommand,
  parseIncomeText,
  parseLinkCommand,
  parseMenuPostbackData,
  parseNotifyCommand,
  type MenuPostbackAction,
} from "./parse-commands";
import { parseBillPayPostbackData, parsePostbackData } from "./postback";
import { LINE_SIGNATURE_HEADER, verifyLineSignature } from "./signature";
import {
  getImageSet,
  getSourceType,
  getSourceUserId,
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
import { consumeLineLinkCode } from "@/lib/data/line-link";
import { isExpensesError } from "@/lib/data/expenses-core";
import {
  findExpenseByReceiptHash,
  receiptHash,
} from "@/lib/data/receipt-expense-core";
import { isReceiptOcrError, type ReceiptExtraction } from "@/lib/ocr/receipt-ocr";
import { MAX_SLIPS_PER_SEND } from "@/lib/constants";
import { todayInBangkok } from "@/lib/dates";
import { captureException } from "@/lib/monitoring";
import {
  cancelPendingExpenseForLineUser,
  confirmPendingExpenseForLineUser,
  createExpenseFromLine,
  createIncomeFromLine,
  createPendingExpenseFromLine,
  getLineNotificationPrefs,
  getMonthlySummaryForLine,
  getPendingExpenseForLineUser,
  getUpcomingBillsForLine,
  payBillForLineUser,
  listPendingExpensesForLineUser,
  isLineExpenseError,
  resolveLinkedLineAccount,
  setLineNotificationPrefs,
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
 * Verifies the raw request. MUST run over the raw body string,
 * byte-for-byte as LINE sent it, before any JSON handling.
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
  return { status: 200, events: payload.events };
}

/**
 * Claims events against webhook_event_log so a redelivered event (same
 * webhookEventId — LINE retries when its 200 is lost) is processed at
 * most once, whichever serverless instance each delivery lands on.
 * Runs BEFORE the 200 goes out: two overlapping deliveries then race
 * on the primary key and exactly one wins. When the store is
 * unavailable the event is still processed (fail open) — silently
 * dropping a real user message is worse than a rare duplicate, and
 * the write itself would fail anyway without the database.
 */
export async function claimWebhookEvents(
  supabase: SupabaseClient | null,
  events: LineWebhookEvent[]
): Promise<LineWebhookEvent[]> {
  if (!supabase) return events;

  const claimed: LineWebhookEvent[] = [];
  let duplicates = 0;
  let failures = 0;
  for (const event of events) {
    const id = (event as { webhookEventId?: unknown }).webhookEventId;
    if (typeof id !== "string") {
      claimed.push(event); // follow/unfollow etc. — nothing to claim
      continue;
    }
    const { error } = await supabase
      .from("webhook_event_log")
      .insert({ webhook_event_id: id });
    if (error == null) {
      claimed.push(event);
      continue;
    }
    if ((error as { code?: string } | null)?.code === "23505") {
      duplicates += 1; // redelivery — already owned by an earlier delivery
      continue;
    }
    failures += 1; // store unreachable — fail open
    claimed.push(event);
  }
  if (duplicates > 0) {
    logEvent("event_duplicate", { count: duplicates });
  }
  if (failures > 0) {
    logEvent("event_claim_failed", { count: failures });
  }
  return claimed;
}

// ---------- Async processing half ----------

/**
 * Every reply must be sent this long after the request arrived. The
 * route's maxDuration is 60s and the event is already claimed by then,
 * so work that overruns is killed with no reply and never retried.
 */
export const REPLY_BUDGET_MS = 50_000;
/** Kept free at the end of the budget for the insert and the reply. */
const REPLY_RESERVE_MS = 12_000;
/** One OCR attempt for a slip. Gemini answers in a few seconds, so an
 *  attempt that is still silent after this long is a stall: cutting it
 *  short leaves the retry real time inside the shared reply budget. */
export const OCR_ATTEMPT_TIMEOUT_MS = 15_000;
/** A receipt image is small; longer than this means LINE is struggling. */
const IMAGE_DOWNLOAD_TIMEOUT_MS = 10_000;
/** Typing animation length while a receipt is read: the whole reply
 *  budget (LINE needs a multiple of 5). The reply clears it earlier. */
export const LOADING_SECONDS = REPLY_BUDGET_MS / 1000;

export type LineWebhookDeps = {
  /** Reply API wrapper. */
  reply: (replyToken: string, messages: LineMessage[]) => Promise<void>;
  /** Shows the typing animation in the user's chat. */
  showLoading: (lineUserId: string) => Promise<void>;
  /** Message Content API wrapper (image download). */
  downloadContent: (
    messageId: string,
    timeoutMs: number
  ) => Promise<{ bytes: Uint8Array; contentType: string }>;
  /** OCR orchestrator; must give up by `deadline` (epoch ms). */
  extractImage: (
    bytes: Uint8Array,
    contentType: string,
    deadline: number
  ) => Promise<ReceiptExtraction>;
  /** Service-role client; null when Supabase env is missing. */
  supabase: SupabaseClient | null;
  /** Public app URL for linking instructions. */
  appUrl: string;
  now: () => Date;
  /** Epoch ms by which every reply of this request must be sent. */
  deadline: number;
};

/** Reply that never throws — a dead reply token must not kill the loop. */
async function safeReply(
  deps: LineWebhookDeps,
  replyToken: string,
  message: LineMessage
): Promise<void> {
  try {
    await deps.reply(replyToken, [message]);
  } catch (error) {
    const kind: LineApiErrorKind | "unknown" = isLineApiError(error)
      ? error.kind
      : "unknown";
    logEvent("line_reply_failed", {
      replyErrorKind: kind,
      ...(error instanceof Error ? { reason: error.message } : {}), // status only, never a body
    });
  }
}

function notLinked(deps: LineWebhookDeps): LineMessage {
  return accountNotLinkedMessage(deps.appUrl);
}

/** Maps pending-action errors to the reply the user should see. */
function replyForPendingError(
  deps: LineWebhookDeps,
  kind: PendingExpenseErrorKind
): LineMessage {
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
  deps: LineWebhookDeps,
  slipPosition: number | null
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

  // This is a personal-finance bot: answering inside a group or room
  // would broadcast the user's money data to everyone present, so
  // group events are dropped even when they carry a user id. The
  // 1:1 chat is the only supported surface.
  if (getSourceType(event) !== "user") {
    logEvent("event_skipped_group", { sourceType: getSourceType(event) });
    return;
  }

  try {
    if (isMessageEvent(event)) {
      await handleMessageEvent(event, deps, replyToken, userId, slipPosition);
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
    await captureException(error, {
      path: "line_webhook",
      eventType: event.type,
      ...(typeof webhookEventId === "string" ? { webhookEventId } : {}),
    });
    await safeReply(deps, replyToken, genericErrorMessage());
  }
}

// ---------- Menu / summary / bills / income / notify ----------

/** Replies the month summary from the SHARED dashboard-core numbers. */
async function replySummary(
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string
): Promise<void> {
  if (!deps.supabase) {
    await safeReply(deps, replyToken, genericErrorMessage());
    return;
  }
  const monthStart = `${todayInBangkok(deps.now()).slice(0, 7)}-01`;
  const snapshot = await getMonthlySummaryForLine(
    deps.supabase,
    userId,
    monthStart,
    deps.now()
  );
  if (!snapshot) {
    await safeReply(deps, replyToken, notLinked(deps));
    return;
  }
  logEvent("summary_sent");
  await safeReply(deps, replyToken, summaryMessage(snapshot, deps.appUrl));
}

/** Replies the pending-review list — the way back to cards that
 *  scrolled out of chat history. */
async function replyPendingList(
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string
): Promise<void> {
  if (!deps.supabase) {
    await safeReply(deps, replyToken, genericErrorMessage());
    return;
  }
  const pending = await listPendingExpensesForLineUser(deps.supabase, userId);
  if (pending === null) {
    await safeReply(deps, replyToken, notLinked(deps));
    return;
  }
  logEvent("pending_list_sent", { count: pending.length });
  await safeReply(deps, replyToken, pendingListMessage(pending));
}

/** Replies the upcoming-bills list. */
async function replyBills(
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string
): Promise<void> {
  if (!deps.supabase) {
    await safeReply(deps, replyToken, genericErrorMessage());
    return;
  }
  const bills = await getUpcomingBillsForLine(deps.supabase, userId, deps.now());
  if (bills === null) {
    await safeReply(deps, replyToken, notLinked(deps));
    return;
  }
  logEvent("bills_sent", { count: bills.length });
  await safeReply(deps, replyToken, billsMessage(bills));
}

/** A Rich Menu tap — every action re-checks the link inside its
 *  adapter call; nothing from the button data is ever trusted. */
async function handleMenuAction(
  action: MenuPostbackAction,
  deps: LineWebhookDeps,
  replyToken: string,
  _userId: string
): Promise<void> {
  switch (action) {
    case "help":
      await safeReply(deps, replyToken, helpMessage(deps.appUrl));
      return;
    case "add_expense":
      await safeReply(deps, replyToken, addExpensePromptMessage());
      return;
    case "add_income":
      await safeReply(deps, replyToken, addIncomePromptMessage());
      return;
    case "monthly_summary":
      await replySummary(deps, replyToken, _userId);
      return;
    case "upcoming_bills":
      await replyBills(deps, replyToken, _userId);
      return;
    case "pending":
      await replyPendingList(deps, replyToken, _userId);
      return;
  }
}

/** Handles /notify status + set — unlinked users get the linking info. */
async function handleNotifyCommand(
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string,
  text: string
): Promise<void> {
  if (!deps.supabase) {
    await safeReply(deps, replyToken, genericErrorMessage());
    return;
  }
  const parsed = parseNotifyCommand(text);
  if (!parsed) {
    await safeReply(deps, replyToken, notifyUsageMessage());
    return;
  }

  if (parsed.kind === "status") {
    const prefs = await getLineNotificationPrefs(deps.supabase, userId);
    await safeReply(
      deps,
      replyToken,
      prefs ? notifyStatusMessage(prefs) : notLinked(deps)
    );
    return;
  }

  const changes =
    parsed.target === "all"
      ? { billsEnabled: parsed.enabled, pendingEnabled: parsed.enabled }
      : parsed.target === "bills"
        ? { billsEnabled: parsed.enabled }
        : { pendingEnabled: parsed.enabled };
  try {
    const prefs = await setLineNotificationPrefs(deps.supabase, userId, changes);
    logEvent("notify_prefs_updated", { target: parsed.target, enabled: parsed.enabled });
    await safeReply(deps, replyToken, notifyUpdatedMessage(prefs));
  } catch (error) {
    if (isLineExpenseError(error)) {
      await safeReply(
        deps,
        replyToken,
        error.kind === "account_not_linked" ? notLinked(deps) : genericErrorMessage()
      );
      return;
    }
    throw error;
  }
}

// ---------- Text / image messages ----------

async function handleMessageEvent(
  event: LineMessageEvent,
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string,
  slipPosition: number | null
): Promise<void> {
  const message = getMessageContent(event);
  if (!message) return;

  if (message.type === "text") {
    await handleTextMessage(deps, replyToken, userId, message.text ?? "");
    return;
  }

  if (message.type === "image") {
    if (slipPosition != null && slipPosition > MAX_SLIPS_PER_SEND) {
      logEvent("image_over_limit", { slipPosition });
      if (slipPosition === MAX_SLIPS_PER_SEND + 1) {
        await safeReply(deps, replyToken, slipLimitMessage());
      }
      return;
    }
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

  // /link <code> — pairing-code linking. Handled BEFORE anything that
  // needs a linked account: this is the one command an unlinked user
  // must be able to run.
  if (trimmed.toLowerCase().startsWith("/link")) {
    const code = parseLinkCommand(trimmed);
    if (!code) {
      await safeReply(deps, replyToken, linkUsageMessage(deps.appUrl));
      return;
    }
    const result = await consumeLineLinkCode(deps.supabase, userId, code);
    switch (result.kind) {
      case "linked":
        logEvent("line_linked");
        await safeReply(deps, replyToken, linkSuccessMessage());
        return;
      case "invalid_code":
        await safeReply(deps, replyToken, linkInvalidCodeMessage(deps.appUrl));
        return;
      case "already_linked":
        await safeReply(deps, replyToken, linkAlreadyLinkedMessage());
        return;
      case "line_taken":
        await safeReply(deps, replyToken, linkLineTakenMessage());
        return;
      case "rate_limited":
        logEvent("line_link_rate_limited");
        await safeReply(deps, replyToken, linkRateLimitedMessage(deps.appUrl));
        return;
      case "database":
        await safeReply(deps, replyToken, genericErrorMessage());
        return;
    }
  }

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
          await safeReply(deps, replyToken, invalidInputMessage(error.message));
        } else {
          await safeReply(deps, replyToken, replyForPendingError(deps, error.kind));
        }
        return;
      }
      throw error;
    }
    return;
  }

  // UX commands — each is answered without touching the expense path
  if (isHelpCommand(trimmed)) {
    await safeReply(deps, replyToken, helpMessage(deps.appUrl));
    return;
  }
  if (isSummaryCommand(trimmed)) {
    await replySummary(deps, replyToken, userId);
    return;
  }
  if (isBillsCommand(trimmed)) {
    await replyBills(deps, replyToken, userId);
    return;
  }
  if (isPendingCommand(trimmed)) {
    await replyPendingList(deps, replyToken, userId);
    return;
  }
  // Checked before the expense parse: "รายรับ 45000 เงินเดือน" also
  // reads as <category> <amount>.
  if (isIncomeText(trimmed)) {
    const parsedIncome = parseIncomeText(trimmed);
    if (!parsedIncome) {
      await safeReply(deps, replyToken, incomeUsageMessage());
      return;
    }
    try {
      const income = await createIncomeFromLine(
        deps.supabase,
        userId,
        parsedIncome,
        { now: deps.now() }
      );
      logEvent("income_created");
      await safeReply(deps, replyToken, incomeSavedMessage(income, deps.appUrl));
    } catch (error) {
      if (isLineExpenseError(error)) {
        const message =
          error.kind === "invalid_input"
            ? invalidInputMessage(error.message)
            : error.kind === "account_not_linked"
              ? notLinked(deps)
              : genericErrorMessage();
        await safeReply(deps, replyToken, message);
        return;
      }
      throw error;
    }
    return;
  }
  if (trimmed.toLowerCase().startsWith("/notify")) {
    await handleNotifyCommand(deps, replyToken, userId, trimmed);
    return;
  }

  // "อาหาร 120 [ร้านกาแฟ]"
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
    await safeReply(deps, replyToken, expenseSavedMessage(expense, deps.appUrl));
  } catch (error) {
    if (isLineExpenseError(error)) {
      const message =
        error.kind === "invalid_input"
          ? invalidInputMessage(error.message)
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

  // Reading a slip takes seconds with nothing on screen, and users then
  // resend it (a duplicate pending expense). The animation is cosmetic:
  // a failure is logged and the slip is still read.
  try {
    await deps.showLoading(userId);
  } catch (error) {
    logEvent("loading_animation_failed", {
      errorKind: isLineApiError(error) ? error.kind : "unknown",
    });
  }

  // Time left for download + OCR, keeping room for the insert and the
  // reply. A batch shares one deadline, so a late image may get none.
  const workDeadline = deps.deadline - REPLY_RESERVE_MS;
  const downloadMs = Math.min(
    IMAGE_DOWNLOAD_TIMEOUT_MS,
    workDeadline - deps.now().getTime()
  );
  if (downloadMs <= 0) {
    logEvent("image_skipped_no_time");
    await safeReply(deps, replyToken, ocrFailedMessage());
    return;
  }

  // 2. Download the content (memory only — dropped after OCR).
  let content: { bytes: Uint8Array; contentType: string };
  try {
    content = await deps.downloadContent(messageId, downloadMs);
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

  // A resent slip gets its existing card back, without a second OCR call.
  const hash = receiptHash(content.bytes);
  const earlier = await findExpenseByReceiptHash(
    deps.supabase,
    account.userId,
    hash
  );
  if (earlier) {
    logEvent("image_duplicate", { status: earlier.status });
    await safeReply(deps, replyToken, resentReceiptMessage(earlier));
    return;
  }

  // 3. OCR — anything unreadable becomes null; nothing is guessed.
  let extraction: ReceiptExtraction;
  const ocrStartedAt = Date.now();
  logEvent("ocr_started");
  try {
    extraction = await deps.extractImage(
      content.bytes,
      content.contentType,
      workDeadline
    );
  } catch (error) {
    const kind = isReceiptOcrError(error) ? error.kind : "unknown";
    logEvent("ocr_failed", {
      ocrErrorKind: kind,
      durationMs: Date.now() - ocrStartedAt,
      ...(isReceiptOcrError(error) ? { reason: error.message } : {}), // status or timeout only, never a body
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
      { now: deps.now(), receiptHash: hash }
    );
    if (!expense) {
      logEvent("ocr_amount_unreadable");
      await safeReply(deps, replyToken, amountUnreadableMessage());
      return;
    }
    logEvent("expense_pending");
    await safeReply(deps, replyToken, pendingReviewMessage(expense));
  } catch (error) {
    if (isExpensesError(error) && error.kind === "duplicate_receipt") {
      // A concurrent copy of this slip was stored while we read it.
      const stored = await findExpenseByReceiptHash(
        deps.supabase,
        account.userId,
        hash
      );
      logEvent("image_duplicate", { status: stored?.status ?? "unknown" });
      await safeReply(
        deps,
        replyToken,
        stored ? resentReceiptMessage(stored) : genericErrorMessage()
      );
      return;
    }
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
  const menuAction = parseMenuPostbackData(getPostbackData(event));
  if (menuAction) {
    logEvent("menu_action", { action: menuAction });
    await handleMenuAction(menuAction, deps, replyToken, userId);
    return;
  }

  const billPay = parseBillPayPostbackData(getPostbackData(event));
  if (billPay) {
    await handleBillPayment(billPay, deps, replyToken, userId);
    return;
  }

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

/** "บันทึกจ่าย" on a bill card — the user is resolved from the LINE link. */
async function handleBillPayment(
  billPay: { billId: string; dueDate: string },
  deps: LineWebhookDeps,
  replyToken: string,
  userId: string
): Promise<void> {
  if (!deps.supabase) {
    logEvent("supabase_not_configured");
    await safeReply(deps, replyToken, genericErrorMessage());
    return;
  }
  try {
    const result = await payBillForLineUser(
      deps.supabase,
      userId,
      billPay.billId,
      billPay.dueDate
    );
    logEvent("bill_payment", { result: result.kind });
    await safeReply(
      deps,
      replyToken,
      result.kind === "paid"
        ? billPaidMessage(result.expense, billPay.dueDate)
        : result.kind === "already_paid"
          ? billAlreadyPaidMessage()
          : billNotFoundMessage()
    );
  } catch (error) {
    if (isLineExpenseError(error)) {
      await safeReply(
        deps,
        replyToken,
        error.kind === "account_not_linked" ? notLinked(deps) : genericErrorMessage()
      );
      return;
    }
    throw error;
  }
}

/**
 * The 1-based place of each image in the send it belongs to, null for
 * every other event. LINE numbers images sent together (imageSet), and
 * those may arrive across several deliveries; images without a set
 * are counted per user within this delivery.
 */
function slipPositions(events: LineWebhookEvent[]): (number | null)[] {
  const countedPerUser = new Map<string, number>();
  return events.map((event) => {
    if (!isMessageEvent(event)) return null;
    const message = getMessageContent(event);
    if (message?.type !== "image") return null;
    const imageSet = getImageSet(message);
    if (imageSet) return imageSet.index;
    const userId = getSourceUserId(event) ?? "";
    const position = (countedPerUser.get(userId) ?? 0) + 1;
    countedPerUser.set(userId, position);
    return position;
  });
}

/** Processes claimed events sequentially; one failing event never stops the rest. */
export async function processLineEvents(
  events: LineWebhookEvent[],
  deps: LineWebhookDeps
): Promise<void> {
  const positions = slipPositions(events);
  for (const [index, event] of events.entries()) {
    await processEvent(event, deps, positions[index]);
  }
}
