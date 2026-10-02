// Receipt review — the confirm / edit / cancel buttons under every
// OCR-created pending expense card (sent as a DM).
//
// Authorization model: the expense id lives in the button's customId,
// but NOTHING is trusted from it — every action re-resolves the
// dashboard user from interaction.user.id via the account link and
// re-checks ownership + status inside the service
// (pending-expense-service). Buttons live in DMs, where every reply
// is already private; all replies are also ephemeral where the
// interaction allows it. Nothing financial ever lands in a public
// channel.

import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ModalSubmitInteraction,
} from "discord.js";

import { getBotSupabaseClient } from "../lib/supabase";
import { formatThaiDate } from "../lib/dates";
import {
  describeThrowable,
  durationMs,
  logEvent,
  logFailure,
} from "../lib/logger";
import type { Expense } from "../types/finance";
import {
  cancelPendingExpense,
  confirmPendingExpense,
  getPendingExpenseForDiscordUser,
  isPendingExpenseError,
  updatePendingExpense,
  type PendingExpenseErrorKind,
} from "../services/pending-expense-service";

/** Prefix for every customId this feature emits. */
export const REVIEW_CUSTOM_ID_PREFIX = "receipt-review";

export type ReviewAction = "confirm" | "edit" | "cancel";

/** Parses "receipt-review:<action>:<expenseId>" — null when foreign. */
export function parseReviewCustomId(
  customId: string | null | undefined
): { action: ReviewAction; expenseId: string } | null {
  const parts = customId?.split(":") ?? [];
  if (parts.length !== 3 || parts[0] !== REVIEW_CUSTOM_ID_PREFIX) return null;
  const action = parts[1];
  if (action !== "confirm" && action !== "edit" && action !== "cancel") {
    return null;
  }
  return { action, expenseId: parts[2] };
}

// ---------- Card builders ----------

function percent(confidence: number | null | undefined): string {
  return `${Math.round((confidence ?? 0) * 100)}%`;
}

/** The review card shown with the three action buttons. */
export function buildReviewContent(expense: Expense): string {
  return [
    "📄 รายการจากสลิป — รอตรวจสอบ",
    "",
    `ร้านค้า: ${expense.merchantName ?? "-"}`,
    `จำนวนเงิน: ฿${expense.amount.toFixed(2)}`,
    `วันที่: ${formatThaiDate(expense.expenseDate)}`,
    `หมวดหมู่: ${expense.category}`,
    `วิธีชำระเงิน: ${expense.paymentMethod ?? "-"}`,
    `ความมั่นใจ (AI): ${percent(expense.aiConfidence)}`,
    `สถานะ: รอตรวจสอบ`,
    "",
    "กดปุ่มด้านล่างเพื่อยืนยัน แก้ไข หรือยกเลิกรายการนี้",
  ].join("\n");
}

/** The confirm/cancel button row (one per expense card). */
export function buildReviewComponents(
  expenseId: string
): ActionRowBuilder<ButtonBuilder>[] {
  const prefix = REVIEW_CUSTOM_ID_PREFIX;
  return [
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`${prefix}:confirm:${expenseId}`)
        .setLabel("ยืนยัน")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`${prefix}:edit:${expenseId}`)
        .setLabel("แก้ไข")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`${prefix}:cancel:${expenseId}`)
        .setLabel("ยกเลิก")
        .setStyle(ButtonStyle.Danger)
    ),
  ];
}

/** Final card after a successful confirm (spec's response format). */
export function buildConfirmedContent(expense: Expense): string {
  return [
    "บันทึกรายจ่ายแล้ว",
    "",
    `ร้านค้า: ${expense.merchantName ?? "-"}`,
    `จำนวนเงิน: ฿${expense.amount.toFixed(2)}`,
    `หมวดหมู่: ${expense.category}`,
    "สถานะ: ยืนยันแล้ว",
  ].join("\n");
}

/** Final card after a cancellation — the row is kept, never deleted. */
export function buildCancelledContent(expense: Expense): string {
  return [
    "ยกเลิกรายการแล้ว",
    "",
    `ร้านค้า: ${expense.merchantName ?? "-"}`,
    `จำนวนเงิน: ฿${expense.amount.toFixed(2)}`,
    `หมวดหมู่: ${expense.category}`,
    "สถานะ: ยกเลิก",
    "",
    "รายการนี้จะไม่ถูกนับใน Dashboard (ข้อมูลยังถูกเก็บไว้ ไม่ได้ลบ)",
  ].join("\n");
}

// ---------- Error replies ----------

/** Maps service errors to short Thai replies (no details leak). */
export function reviewErrorReply(error: unknown): string {
  if (isPendingExpenseError(error)) {
    const replies: Record<PendingExpenseErrorKind, string> = {
      not_linked: "กรุณาเชื่อมบัญชี Discord กับ Dashboard ก่อน",
      not_found: "ไม่พบรายการนี้ (หรือไม่ใช่รายการของคุณ)",
      not_pending: "รายการนี้ถูกดำเนินการไปแล้ว",
      invalid_input: `ข้อมูลไม่ถูกต้อง: ${error.message}`,
      database: "เกิดข้อผิดพลาด โปรดลองอีกครั้ง",
    };
    return replies[error.kind];
  }
  return "เกิดข้อผิดพลาด โปรดลองอีกครั้ง";
}

function logReviewError(scope: string, interactionId: string, error: unknown): void {
  logFailure("interaction_failed", {
    kind: "review",
    scope,
    interactionId,
    ...describeThrowable(error),
  });
}

// ---------- Edit modal ----------

const MODAL_INPUT_IDS = {
  amount: "amount",
  merchant: "merchant",
  date: "date",
  category: "category",
  payment: "payment",
  note: "note",
} as const;

/** The edit modal, prefilled with the current pending values. */
export function buildEditModal(expense: Expense): ModalBuilder {
  return new ModalBuilder()
    .setCustomId(`${REVIEW_CUSTOM_ID_PREFIX}-edit:${expense.id}`)
    .setTitle("แก้ไขรายการ")
    .addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId(MODAL_INPUT_IDS.amount)
          .setLabel("จำนวนเงิน (บาท)")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setValue(String(expense.amount))
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId(MODAL_INPUT_IDS.merchant)
          .setLabel("ชื่อร้านค้า (เว้นว่าง = ไม่มี)")
          .setStyle(TextInputStyle.Short)
          .setRequired(false)
          .setMaxLength(100)
          .setValue(expense.merchantName ?? "")
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId(MODAL_INPUT_IDS.date)
          .setLabel("วันที่ (YYYY-MM-DD)")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(10)
          .setValue(expense.expenseDate)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId(MODAL_INPUT_IDS.category)
          .setLabel("หมวดหมู่")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
          .setMaxLength(50)
          .setPlaceholder("อาหาร / เดินทาง / ช้อปปิ้ง / บิล / สุขภาพ / …")
          .setValue(expense.category)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId(MODAL_INPUT_IDS.payment)
          .setLabel("วิธีชำระเงิน (เว้นว่าง = ไม่ระบุ)")
          .setStyle(TextInputStyle.Short)
          .setRequired(false)
          .setMaxLength(30)
          .setValue(expense.paymentMethod ?? "")
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId(MODAL_INPUT_IDS.note)
          .setLabel("โน้ต")
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(false)
          .setMaxLength(200)
          .setValue(expense.note ?? "")
      )
    );
}

// ---------- Handlers ----------

/** Handles a review button click (confirm / edit / cancel). */
export async function handleReviewButton(
  interaction: ButtonInteraction
): Promise<void> {
  const parsed = parseReviewCustomId(interaction.customId);
  if (!parsed) return;

  if (parsed.action === "edit") {
    // showModal must be the FIRST response — no deferReply first.
    try {
      const expense = await getPendingExpenseForDiscordUser(
        getBotSupabaseClient(),
        parsed.expenseId,
        interaction.user.id
      );
      await interaction.showModal(buildEditModal(expense));
    } catch (error) {
      logReviewError("edit open", interaction.id, error);
      await interaction
        .reply({ content: reviewErrorReply(error), flags: MessageFlags.Ephemeral })
        .catch(() => undefined);
    }
    return;
  }

  // confirm / cancel — DB roundtrips, defer first.
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  } catch (error) {
    console.error(`[review] defer failed for ${interaction.id}:`, error);
    return;
  }

  try {
    const actionStartedAt = performance.now();
    const expense =
      parsed.action === "confirm"
        ? await confirmPendingExpense(
            getBotSupabaseClient(),
            parsed.expenseId,
            interaction.user.id
          )
        : await cancelPendingExpense(
            getBotSupabaseClient(),
            parsed.expenseId,
            interaction.user.id
          );

    logEvent(
      parsed.action === "confirm" ? "expense_confirmed" : "expense_cancelled",
      {
        expenseId: expense.id,
        userId: interaction.user.id,
        durationMs: durationMs(actionStartedAt),
      }
    );

    const content =
      parsed.action === "confirm"
        ? buildConfirmedContent(expense)
        : buildCancelledContent(expense);

    // Replace the card's buttons with the final state so the buttons
    // cannot be pressed again.
    await interaction.message
      .edit({ content, components: [] })
      .catch((error) =>
        logFailure("interaction_failed", {
          kind: "review_card_edit",
          interactionId: interaction.id,
          ...describeThrowable(error),
        })
      );
    await interaction.editReply(content);
  } catch (error) {
    logReviewError(parsed.action, interaction.id, error);
    await interaction
      .editReply(reviewErrorReply(error))
      .catch(() => undefined);
  }
}

/** Handles the edit modal submit — updates the pending row, keeps it pending. */
export async function handleReviewModalSubmit(
  interaction: ModalSubmitInteraction
): Promise<void> {
  // customId is "receipt-review-edit:<expenseId>"
  const parts = interaction.customId.split(":");
  const expenseId = parts.length === 2 ? parts[1] : null;
  if (!expenseId) return;

  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  } catch (error) {
    console.error(`[review] modal defer failed for ${interaction.id}:`, error);
    return;
  }

  try {
    const editStartedAt = performance.now();
    const expense = await updatePendingExpense(
      getBotSupabaseClient(),
      expenseId,
      interaction.user.id,
      {
        amount: interaction.fields.getTextInputValue(MODAL_INPUT_IDS.amount),
        merchantName: interaction.fields.getTextInputValue(MODAL_INPUT_IDS.merchant),
        expenseDate: interaction.fields.getTextInputValue(MODAL_INPUT_IDS.date),
        category: interaction.fields.getTextInputValue(MODAL_INPUT_IDS.category),
        paymentMethod: interaction.fields.getTextInputValue(MODAL_INPUT_IDS.payment),
        note: interaction.fields.getTextInputValue(MODAL_INPUT_IDS.note),
      }
    );

    logEvent("expense_edited", {
      expenseId: expense.id,
      userId: interaction.user.id,
      durationMs: durationMs(editStartedAt),
    });

    // Refresh the card with the new values + fresh buttons (spec:
    // after an edit the confirm buttons are shown again).
    if (interaction.message) {
      await interaction.message
        .edit({
          content: buildReviewContent(expense),
          components: buildReviewComponents(expense.id),
        })
        .catch((error) =>
          logFailure("interaction_failed", {
            kind: "review_card_refresh",
            interactionId: interaction.id,
            ...describeThrowable(error),
          })
        );
    }
    await interaction.editReply(
      "แก้ไขรายการแล้ว — รายการยังเป็น \"รอตรวจสอบ\" กดยืนยันจากปุ่มด้านล่างได้เลย"
    );
  } catch (error) {
    logReviewError("edit submit", interaction.id, error);
    await interaction
      .editReply(reviewErrorReply(error))
      .catch(() => undefined);
  }
}
