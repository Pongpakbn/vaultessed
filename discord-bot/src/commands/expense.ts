// /expense — the bot's only slash command (persistence round).
//
// The handler is a thin adapter: it hands the Discord interaction
// options to createExpenseFromDiscord, the shared write path that
// (1) validates with the SAME rules as the web, (2) resolves the
// dashboard user from the INTERACTION's Discord user id via
// profiles.discord_user_id — never from a command option — and
// (3) inserts through the shared expenses-core (one write path for
// web and bot, no duplicated business logic). source="discord_text",
// status="confirmed". There is no OCR / receipt-image input.
//
// Registration lives in src/register-commands.ts (npm run register) —
// the running bot never registers commands by itself.

import {
  ChatInputCommandInteraction,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";

import { CATEGORIES } from "@shared/lib/constants";
import {
  createExpenseFromDiscord,
  isExpenseServiceError,
} from "../services/expense-service";
import { getBotSupabaseClient } from "../lib/supabase";
import type { Expense } from "../types/finance";
import { formatThaiDate } from "../lib/dates";

// ---------- Definition ----------

export const expenseCommand = new SlashCommandBuilder()
  .setName("expense")
  .setDescription("บันทึกรายจ่ายลง Dashboard")
  // Financial data — guild use only, never DMs / user-install contexts.
  .setContexts(InteractionContextType.Guild)
  .addNumberOption((option) =>
    option
      .setName("amount")
      .setDescription("จำนวนเงิน (บาท)")
      .setRequired(true)
      .setMinValue(0.01) // Discord-side guards; the service re-checks
      .setMaxValue(10_000_000) // sanity ceiling (10M baht)
  )
  .addStringOption((option) =>
    option
      .setName("category")
      .setDescription("หมวดหมู่")
      .setRequired(true)
      .addChoices(...CATEGORIES.map((c) => ({ name: c, value: c })))
  )
  .addStringOption((option) =>
    option
      .setName("merchant")
      .setDescription("ชื่อร้านค้า")
      .setMaxLength(100) // mirrors the validation limit
  )
  .addStringOption((option) =>
    option
      .setName("note")
      .setDescription("โน้ตเพิ่มเติม")
      .setMaxLength(200)
  )
  .addStringOption((option) =>
    option
      .setName("date")
      .setDescription("วันที่ YYYY-MM-DD (ไม่ระบุ = วันนี้ ตามเวลาไทย)")
      .setMaxLength(10)
  );

// ---------- Reply formatting ----------

/** Reply for Discord users who have not linked a dashboard account. */
export const NOT_LINKED_REPLY = [
  "ยังไม่ได้เชื่อมบัญชี Discord กับ Dashboard",
  "กรุณาไปที่ Dashboard > Settings > Integrations",
].join("\n");

/** Success reply — plain text, Thai, exactly the fields that matter. */
export function formatExpenseCreatedReply(expense: Expense): string {
  const lines = ["บันทึกรายจ่ายแล้ว", ""];
  lines.push(`ร้านค้า: ${expense.merchantName ?? "-"}`);
  lines.push(`จำนวนเงิน: ฿${expense.amount.toFixed(2)}`);
  lines.push(`หมวดหมู่: ${expense.category}`);
  lines.push(`วันที่: ${formatThaiDate(expense.expenseDate)}`);
  if (expense.note) lines.push(`โน้ต: ${expense.note}`);
  return lines.join("\n");
}

/**
 * Maps an error to a message safe to show the user. Validation
 * messages are already Thai and specific; database/internal details
 * collapse into short generic messages (full detail stays in the log).
 */
export function toUserErrorMessage(error: unknown): string {
  if (isExpenseServiceError(error)) {
    if (error.kind === "invalid_input") {
      return `ข้อมูลไม่ถูกต้อง: ${error.message}`;
    }
    if (error.kind === "database") {
      return "บันทึกรายจ่ายไม่สำเร็จ โปรดลองอีกครั้งภายหลัง";
    }
  }
  return "เกิดข้อผิดพลาด โปรดลองอีกครั้ง";
}

// ---------- Handler ----------

/** Handles /expense for a guild ChatInputCommandInteraction. */
export async function handleExpenseCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const amount = interaction.options.getNumber("amount", true);
  const category = interaction.options.getString("category", true);
  const merchant = interaction.options.getString("merchant");
  const note = interaction.options.getString("note");
  const date = interaction.options.getString("date");

  // Defer right away — the profile lookup + insert are DB roundtrips
  // that must fit inside Discord's 3-second acknowledgment window.
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  } catch (error) {
    console.error(
      `[expense] failed to defer interaction ${interaction.id}:`,
      error
    );
    return; // cannot answer this interaction at all
  }

  try {
    // ONE call: validate (shared rules) → resolve the linked dashboard
    // user from the INTERACTION's Discord id → insert through the
    // shared expenses-core. user_id can never come from an option.
    const expense = await createExpenseFromDiscord(
      getBotSupabaseClient(),
      interaction.user.id,
      { amount, category, merchant, note, date },
      { now: new Date() }
    );
    await interaction.editReply(formatExpenseCreatedReply(expense));
  } catch (error) {
    // Unlinked account → the standard pointer, nothing was written.
    if (
      isExpenseServiceError(error) &&
      error.kind === "account_not_linked"
    ) {
      await interaction.editReply(NOT_LINKED_REPLY);
      return;
    }
    // Full detail → server log only; user gets a short Thai message.
    console.error(
      `[expense] interaction ${interaction.id} by user ${interaction.user.id} failed:`,
      error instanceof Error ? `${error.name}: ${error.message}` : error
    );
    await interaction.editReply(toUserErrorMessage(error)).catch((replyError) => {
      console.error(
        `[expense] failed to deliver error reply for ${interaction.id}:`,
        replyError
      );
    });
  }
}
