// MessageCreate handler for receipt images — receive-only round.
//
// No OCR and nothing is persisted: each image is downloaded into
// memory, verified, and dropped. The user id comes from
// message.author.id (the event source) — never from message content.
//
// Replies are PRIVATE: plain messages have no ephemeral replies (that
// is an interaction-only feature), so the reply goes to the author's
// DM; when DMs are closed, a short non-sensitive note lands in the
// channel and self-deletes after a few seconds. The note never
// contains amounts or account data.

import type { Message } from "discord.js";

import {
  downloadReceiptImage,
  isReceiptDownloadError,
  validateAttachmentMetadata,
} from "../lib/receipt-image";
import { getBotSupabaseClient } from "../lib/supabase";
import {
  isExpenseServiceError,
  resolveLinkedDiscordAccount,
} from "../services/expense-service";

// ---------- Reply texts (spec'd verbatim) ----------

export const RECEIPT_RECEIVED_REPLY =
  "ได้รับรูปสลิปแล้ว ตอนนี้ระบบยังอยู่ในขั้นเตรียมอ่านข้อมูล";
export const RECEIPT_INVALID_FILE_REPLY =
  "กรุณาส่งเป็น JPG, PNG หรือ WEBP ขนาดไม่เกิน 10 MB";
export const RECEIPT_NOT_LINKED_REPLY = "กรุณาเชื่อม Discord กับ Dashboard ก่อน";
export const RECEIPT_ERROR_REPLY = "ไม่สามารถรับรูปได้ กรุณาลองใหม่";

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

// ---------- Outcome summarizing ----------

export type ReceiptOutcome =
  | { status: "received"; fileName: string | null }
  | { status: "invalid_file"; fileName: string | null }
  | { status: "download_failed"; fileName: string | null };

/** Builds ONE private reply covering every attachment in a message. */
export function summarizeReceiptOutcomes(outcomes: ReceiptOutcome[]): string {
  const received = outcomes.filter((o) => o.status === "received").length;
  const invalid = outcomes.filter((o) => o.status === "invalid_file").length;
  const failed = outcomes.filter((o) => o.status === "download_failed").length;

  const lines: string[] = [];
  if (received > 0) {
    lines.push(
      received === 1
        ? RECEIPT_RECEIVED_REPLY
        : `ได้รับรูปสลิปแล้ว ${received} รูป — ตอนนี้ระบบยังอยู่ในขั้นเตรียมอ่านข้อมูล`
    );
  }
  if (invalid > 0) lines.push(RECEIPT_INVALID_FILE_REPLY);
  if (failed > 0) lines.push(RECEIPT_ERROR_REPLY);
  return lines.join("\n");
}

// ---------- Private replies ----------

/**
 * Delivers the reply as a DM. Falls back to a short channel note that
 * self-deletes — the content is never financial data, and the user
 * already posted the image in that channel themselves.
 */
async function replyPrivately(message: Message, content: string): Promise<void> {
  try {
    await message.author.send(content);
    return;
  } catch {
    // DMs closed — best-effort channel note with auto-delete.
  }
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

// ---------- Handler ----------

/**
 * Handles a MessageCreate that may carry receipt images. The account
 * link is checked BEFORE any download — unlinked users never trigger
 * a CDN roundtrip.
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
  let linked = false;
  try {
    linked =
      (await resolveLinkedDiscordAccount(
        getBotSupabaseClient(),
        message.author.id
      )) !== null;
  } catch (error) {
    console.error(
      "[receipt] account lookup failed:",
      isExpenseServiceError(error)
        ? `${error.kind}: ${error.message}`
        : error instanceof Error
          ? error.message
          : error
    );
    await replyPrivately(message, RECEIPT_ERROR_REPLY);
    return;
  }
  if (!linked) {
    await replyPrivately(message, RECEIPT_NOT_LINKED_REPLY);
    return;
  }

  const outcomes: ReceiptOutcome[] = [];
  for (const attachment of message.attachments.values()) {
    const validation = validateAttachmentMetadata({
      contentType: attachment.contentType ?? null,
      size: attachment.size,
      name: attachment.name ?? null,
      url: attachment.url,
    });
    if (!validation.ok) {
      // No download for rejected metadata — log type/size only.
      console.warn(
        `[receipt] rejected attachment: ${validation.reason} ` +
          `(type=${attachment.contentType ?? "none"}, size=${attachment.size})`
      );
      outcomes.push({
        status: "invalid_file",
        fileName: attachment.name ?? null,
      });
      continue;
    }

    try {
      // Downloaded into memory, verified, and INTENTIONALLY dropped —
      // nothing persists this round (no disk, no DB, no URL stored).
      const bytes = await downloadReceiptImage(attachment.url);
      if (bytes.byteLength <= 0) {
        throw new Error("empty download");
      }
      outcomes.push({ status: "received", fileName: attachment.name ?? null });
    } catch (error) {
      console.error(
        "[receipt] download failed:",
        isReceiptDownloadError(error)
          ? `${error.kind}: ${error.message}`
          : error instanceof Error
            ? error.message
            : error
      );
      outcomes.push({
        status: "download_failed",
        fileName: attachment.name ?? null,
      });
    }
  }

  await replyPrivately(message, summarizeReceiptOutcomes(outcomes));
}
