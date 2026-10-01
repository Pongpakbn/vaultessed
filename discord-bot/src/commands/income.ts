// /income — records income from Discord, mirroring /expense.
//
// The handler is a thin adapter: it hands the Discord interaction
// options to createIncomeFromDiscord, the shared write path that
// (1) validates, (2) resolves the dashboard user from the
// INTERACTION's Discord user id via profiles.discord_user_id — never
// from a command option — and (3) inserts through the shared
// incomes-core (one write path for web and bot). source="discord_text".
//
// Every reply is ephemeral — financial data never lands in a public
// channel.

import {
  ChatInputCommandInteraction,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
} from "discord.js";

import { INCOME_TYPES } from "@shared/lib/constants";
import {
  createIncomeFromDiscord,
  isIncomeServiceError,
} from "../services/income-service";
import { getBotSupabaseClient } from "../lib/supabase";
import type { Income } from "../types/finance";
import { formatThaiDate } from "../lib/dates";
import { NOT_LINKED_REPLY } from "./expense";

// ---------- Definition ----------

export const incomeCommand = new SlashCommandBuilder()
  .setName("income")
  .setDescription("บันทึกรายรับลง Dashboard")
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
      .setName("type")
      .setDescription("ประเภทรายรับ")
      .setRequired(true)
      .addChoices(...INCOME_TYPES.map((t) => ({ name: t, value: t })))
  )
  .addStringOption((option) =>
    option.setName("note").setDescription("โน้ตเพิ่มเติม").setMaxLength(200)
  )
  .addStringOption((option) =>
    option
      .setName("date")
      .setDescription("วันที่ YYYY-MM-DD (ไม่ระบุ = วันนี้ ตามเวลาไทย)")
      .setMaxLength(10)
  );

// ---------- Reply formatting ----------

/** Success reply — plain text, Thai, exactly the fields that matter. */
export function formatIncomeCreatedReply(income: Income): string {
  const lines = ["บันทึกรายรับแล้ว", ""];
  lines.push(`ประเภท: ${income.incomeType}`);
  lines.push(`จำนวนเงิน: ฿${income.amount.toFixed(2)}`);
  lines.push(`วันที่: ${formatThaiDate(income.incomeDate)}`);
  if (income.note) lines.push(`โน้ต: ${income.note}`);
  return lines.join("\n");
}

/**
 * Maps an error to a message safe to show the user. Validation
 * messages are already Thai and specific; database/internal details
 * collapse into short generic messages (full detail stays in the log).
 */
export function toIncomeUserErrorMessage(error: unknown): string {
  if (isIncomeServiceError(error)) {
    if (error.kind === "invalid_input") {
      return `ข้อมูลไม่ถูกต้อง: ${error.message}`;
    }
    if (error.kind === "database") {
      return "บันทึกรายรับไม่สำเร็จ โปรดลองอีกครั้งภายหลัง";
    }
  }
  return "เกิดข้อผิดพลาด โปรดลองอีกครั้ง";
}

// ---------- Handler ----------

/** Handles /income for a guild ChatInputCommandInteraction. */
export async function handleIncomeCommand(
  interaction: ChatInputCommandInteraction
): Promise<void> {
  const amount = interaction.options.getNumber("amount", true);
  const incomeType = interaction.options.getString("type", true);
  const note = interaction.options.getString("note");
  const date = interaction.options.getString("date");

  // Defer right away — the profile lookup + insert are DB roundtrips
  // that must fit inside Discord's 3-second acknowledgment window.
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  } catch (error) {
    console.error(
      `[income] failed to defer interaction ${interaction.id}:`,
      error
    );
    return; // cannot answer this interaction at all
  }

  try {
    // ONE call: validate → resolve the linked dashboard user from the
    // INTERACTION's Discord id → insert through the shared
    // incomes-core. user_id can never come from an option.
    const income = await createIncomeFromDiscord(
      getBotSupabaseClient(),
      interaction.user.id,
      { amount, incomeType, note, date },
      { now: new Date() }
    );
    await interaction.editReply(formatIncomeCreatedReply(income));
  } catch (error) {
    // Unlinked account → the standard pointer, nothing was written.
    if (isIncomeServiceError(error) && error.kind === "account_not_linked") {
      await interaction.editReply(NOT_LINKED_REPLY);
      return;
    }
    // Full detail → server log only; user gets a short Thai message.
    console.error(
      `[income] interaction ${interaction.id} by user ${interaction.user.id} failed:`,
      error instanceof Error ? `${error.name}: ${error.message}` : error
    );
    await interaction.editReply(toIncomeUserErrorMessage(error)).catch(
      (replyError) => {
        console.error(
          `[income] failed to deliver error reply for ${interaction.id}:`,
          replyError
        );
      }
    );
  }
}
