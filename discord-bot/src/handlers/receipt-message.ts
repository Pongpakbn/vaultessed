// MessageCreate handler for receipt images — OCR round.
//
// Flow: validate metadata → download into memory → OCR/Vision
// extraction (provider behind one interface) → create a PENDING
// expense through the shared write path → reply privately with what
// was read. The image bytes are dropped as soon as OCR finishes —
// nothing is persisted (no disk, no DB, no URL), and the bot NEVER
// marks a receipt expense as confirmed; that happens on the web.
//
// The user id comes from message.author.id (the event source) — never
// from message content. Replies go to the author's DM (plain messages
// have no ephemeral); a channel fallback note self-deletes.

import type { Message } from "discord.js";

import {
  downloadReceiptImage,
  validateAttachmentMetadata,
} from "../lib/receipt-image";
import { getBotSupabaseClient } from "../lib/supabase";
import {
  resolveLinkedDiscordAccount,
  type LinkedDiscordAccount,
} from "../services/expense-service";
import { extractReceiptData } from "../services/receipt-ocr";
import { createPendingExpenseFromReceipt } from "../services/receipt-expense-service";
import type { Expense } from "../types/finance";
import {
  describeThrowable,
  durationMs,
  logEvent,
  logFailure,
} from "../lib/logger";
import {
  buildReviewComponents,
  buildReviewContent,
} from "./receipt-review";

// ---------- Reply texts (spec'd) ----------

export const RECEIPT_INVALID_FILE_REPLY =
  "กรุณาส่งเป็น JPG, PNG หรือ WEBP ขนาดไม่เกิน 10 MB";
export const RECEIPT_NOT_LINKED_REPLY = "กรุณาเชื่อม Discord กับ Dashboard ก่อน";
export const RECEIPT_ERROR_REPLY = "ไม่สามารถรับรูปได้ กรุณาลองใหม่";
export const RECEIPT_AMOUNT_UNREADABLE_REPLY =
  "อ่านจำนวนเงินจากสลิปไม่ได้ กรุณาใช้ /expense เพื่อกรอกข้อมูลเอง";

/** How long a channel fallback note lives before self-deleting. */
const CHANNEL_NOTE_TTL_MS = 10_000;

// ---------- Guards ----------

/** The minimal message shape the guard reasons about (test-friendly). */
export type ReceiptMessageShape = {
  authorBot: boolean;
  inGuild: boolean;
  guildId: string | null;
  attachmentCount: number;
};

/**
 * True only for guild messages from humans, in the configured guild,
 * that carry at least one attachment. Everything else (bot posts,
 * plain chatter, DMs, other guilds) is silently ignored.
 */
export function shouldHandleReceiptMessage(
  message: ReceiptMessageShape,
  expectedGuildId: string
): boolean {
  return (
    !message.authorBot &&
    message.inGuild &&
    message.guildId === expectedGuildId &&
    message.attachmentCount > 0
  );
}

// ---------- Reply formatting ----------

/** Per-attachment outcome; pending cards + one issues summary. */
export type ReceiptOutcome =
  | { status: "pending_created"; fileName: string | null; expense: Expense }
  | { status: "amount_unreadable"; fileName: string | null }
  | { status: "invalid_file"; fileName: string | null }
  | { status: "download_failed"; fileName: string | null }
  | { status: "ocr_failed"; fileName: string | null }
  | { status: "save_failed"; fileName: string | null };

/**
 * Builds the one DM text for the NON-success outcomes (empty string
 * when every attachment produced a review card). Successful reads are
 * sent as separate review cards with buttons.
 */
export function summarizeReceiptOutcomes(outcomes: ReceiptOutcome[]): string {
  const amountMissed = outcomes.filter(
    (o) => o.status === "amount_unreadable"
  ).length;
  const invalid = outcomes.filter((o) => o.status === "invalid_file").length;
  const failed = outcomes.filter(
    (o) =>
      o.status === "download_failed" ||
      o.status === "ocr_failed" ||
      o.status === "save_failed"
  ).length;

  const lines: string[] = [];
  if (amountMissed > 0) lines.push(RECEIPT_AMOUNT_UNREADABLE_REPLY);
  if (invalid > 0) lines.push(RECEIPT_INVALID_FILE_REPLY);
  if (failed > 0) lines.push(RECEIPT_ERROR_REPLY);
  return lines.join("\n\n");
}

// ---------- Private replies ----------

/** Channel note that self-deletes — never used for financial content. */
async function replyChannelAutoDelete(
  message: Message,
  content: string
): Promise<void> {
  try {
    const note = await message.reply(content);
    setTimeout(() => {
      note.delete().catch(() => undefined);
    }, CHANNEL_NOTE_TTL_MS);
  } catch (error) {
    console.error(
      "[receipt] could not deliver the reply:",
      error instanceof Error ? error.message : error
    );
  }
}

/**
 * Delivers the reply as a DM. Falls back to a short channel note that
 * self-deletes — the content is never financial data beyond what the
 * user already posted in that channel themselves.
 */
async function replyPrivately(message: Message, content: string): Promise<void> {
  try {
    await message.author.send(content);
    return;
  } catch {
    // DMs closed — best-effort channel note with auto-delete.
  }
  await replyChannelAutoDelete(message, content);
}

/**
 * Sends the review card (with confirm/edit/cancel buttons) as a DM.
 * If DMs are closed the financial card must NOT land in a public
 * channel — only a pointer to the web dashboard is posted instead
 * (the pending row already exists there).
 */
async function sendReviewCard(message: Message, expense: Expense): Promise<void> {
  try {
    await message.author.send({
      content: buildReviewContent(expense),
      components: buildReviewComponents(expense.id),
    });
    return;
  } catch {
    // DMs closed — fall through to the non-financial note.
  }
  console.warn(
    `[receipt] DM blocked for user ${message.author.id} — pending expense ` +
      `${expense.id} created; review it on the web dashboard`
  );
  await replyChannelAutoDelete(
    message,
    "ส่งการ์ดรายการทาง DM ไม่ได้ (คุณปิดรับ DM) — รายการถูกบันทึกเป็น " +
      '"รอตรวจสอบ"แล้ว ไปยืนยันได้ที่หน้าเว็บ Dashboard'
  );
}

// ---------- Handler ----------

/**
 * Handles a MessageCreate that may carry receipt images. The account
 * link is checked BEFORE any download or OCR call — unlinked users
 * never trigger a CDN or provider roundtrip.
 */
export async function handleReceiptMessage(
  message: Message,
  expectedGuildId: string
): Promise<void> {
  if (
    !shouldHandleReceiptMessage(
      {
        authorBot: message.author.bot,
        inGuild: message.inGuild(),
        guildId: message.guildId,
        attachmentCount: message.attachments.size,
      },
      expectedGuildId
    )
  ) {
    return;
  }

  // Account link first — no download without a linked dashboard user.
  let account: LinkedDiscordAccount | null;
  try {
    account = await resolveLinkedDiscordAccount(
      getBotSupabaseClient(),
      message.author.id
    );
  } catch (error) {
    logFailure("interaction_failed", {
      kind: "receipt_account_lookup",
      messageId: message.id,
      userId: message.author.id,
      ...describeThrowable(error),
    });
    await replyPrivately(message, RECEIPT_ERROR_REPLY);
    return;
  }
  if (!account) {
    logEvent("receipt_ignored_unlinked", {
      messageId: message.id,
      userId: message.author.id,
    });
    await replyPrivately(message, RECEIPT_NOT_LINKED_REPLY);
    return;
  }

  logEvent("receipt_received", {
    messageId: message.id,
    userId: message.author.id,
    attachments: message.attachments.size,
  });

  const outcomes: ReceiptOutcome[] = [];
  for (const attachment of message.attachments.values()) {
    outcomes.push(
      await processAttachment(message.id, attachment, account.userId)
    );
  }

  // Each successful read gets its own review card (buttons included);
  // every problem is summarized in one DM.
  for (const outcome of outcomes) {
    if (outcome.status === "pending_created") {
      await sendReviewCard(message, outcome.expense);
    }
  }
  const issues = summarizeReceiptOutcomes(outcomes);
  if (issues) {
    await replyPrivately(message, issues);
  }
}

/** Runs one attachment through download → OCR → pending insert. */
async function processAttachment(
  messageId: string,
  attachment: { contentType?: string | null; size: number; name?: string | null; url: string },
  userId: string
): Promise<ReceiptOutcome> {
  const fileName = attachment.name ?? null;

  const validation = validateAttachmentMetadata({
    contentType: attachment.contentType ?? null,
    size: attachment.size,
    name: fileName,
    url: attachment.url,
  });
  if (!validation.ok) {
    // No download for rejected metadata — log type/size only.
    logFailure("receipt_attachment_rejected", {
      messageId,
      reason: validation.reason,
      contentType: attachment.contentType ?? "none",
      size: attachment.size,
    });
    return { status: "invalid_file", fileName };
  }

  let bytes: Uint8Array;
  try {
    bytes = await downloadReceiptImage(attachment.url);
  } catch (error) {
    logFailure("receipt_download_failed", {
      messageId,
      fileName,
      ...describeThrowable(error),
    });
    return { status: "download_failed", fileName };
  }

  // OCR the in-memory bytes; the provider call is the ONLY use of the
  // image and `bytes` goes out of scope right after — never stored.
  const ocrStartedAt = performance.now();
  logEvent("ocr_started", { messageId, fileName });
  let extraction;
  try {
    extraction = await extractReceiptData(bytes, attachment.contentType!);
  } catch (error) {
    logFailure("ocr_failed", {
      messageId,
      fileName,
      durationMs: durationMs(ocrStartedAt),
      ...describeThrowable(error),
    });
    return { status: "ocr_failed", fileName };
  }
  logEvent("ocr_completed", {
    messageId,
    fileName,
    durationMs: durationMs(ocrStartedAt),
  });

  try {
    const saveStartedAt = performance.now();
    const expense = await createPendingExpenseFromReceipt(
      getBotSupabaseClient(),
      userId,
      extraction,
      { now: new Date() }
    );

    if (!expense) {
      // Amount unreadable — nothing was inserted.
      return { status: "amount_unreadable", fileName };
    }
    logEvent("expense_pending_created", {
      messageId,
      expenseId: expense.id,
      durationMs: durationMs(saveStartedAt),
    });
    return { status: "pending_created", fileName, expense };
  } catch (error) {
    logFailure("receipt_save_failed", {
      messageId,
      fileName,
      ...describeThrowable(error),
    });
    return { status: "save_failed", fileName };
  }
}
