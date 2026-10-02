// Shared adapter-input validation — the exact same rules for the
// Discord /expense command and LINE text messages. One place decides
// what a chat-typed expense may contain; adapters only parse their
// channel's syntax and never re-implement these rules.
//
// Throws ExpensesError("invalid_input") with a Thai message that is
// safe to show the user directly. status is always "confirmed" — the
// user typed the data themselves, so there is nothing to re-confirm.
//
// Portability rules (the Discord bot compiles this directly): NO
// Next.js imports, NO "@/..." aliases — relative imports only.

import { CATEGORIES } from "../constants";
import { isRealIsoDate, todayInBangkok } from "../dates";
import { ExpensesError } from "./expenses-core";
import type { ExpenseInput, ExpenseSource } from "../../types/finance";

/** Raw fields collected from a chat command before validation. */
export type RawExpenseInput = {
  amount: number;
  category: string;
  merchant?: string | null;
  note?: string | null;
  /** YYYY-MM-DD; defaults to today in Asia/Bangkok. */
  date?: string | null;
};

/** Mirrors the command option limits — re-checked here so the rule
 *  holds no matter where the input came from. */
const MAX_MERCHANT_LENGTH = 100;
const MAX_NOTE_LENGTH = 200;

/** Sanity ceiling for a single chat-typed expense (10M baht). */
export const MAX_AMOUNT = 10_000_000;

function trimToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Validates chat-typed input and maps it to an ExpenseInput for the
 * given source ("discord_text" / "line_text"). `now` is injectable
 * for deterministic date-default tests.
 */
export function toValidatedExpenseInput(
  input: RawExpenseInput,
  now: Date,
  source: Extract<ExpenseSource, "discord_text" | "line_text">
): ExpenseInput {
  if (
    typeof input.amount !== "number" ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0
  ) {
    throw new ExpensesError(
      "invalid_input",
      "จำนวนเงินต้องเป็นตัวเลขมากกว่า 0"
    );
  }

  if (input.amount > MAX_AMOUNT) {
    throw new ExpensesError(
      "invalid_input",
      "จำนวนเงินสูงเกินไป (สูงสุด 10,000,000 บาท)"
    );
  }

  const category = input.category?.trim() ?? "";
  if (!(CATEGORIES as readonly string[]).includes(category)) {
    throw new ExpensesError(
      "invalid_input",
      `หมวดหมู่ไม่ถูกต้อง — ต้องเป็นหนึ่งใน: ${CATEGORIES.join(", ")}`
    );
  }

  const merchantName = trimToNull(input.merchant);
  if (merchantName && merchantName.length > MAX_MERCHANT_LENGTH) {
    throw new ExpensesError(
      "invalid_input",
      `ชื่อร้านค้ายาวเกินไป (สูงสุด ${MAX_MERCHANT_LENGTH} ตัวอักษร)`
    );
  }

  const note = trimToNull(input.note);
  if (note && note.length > MAX_NOTE_LENGTH) {
    throw new ExpensesError(
      "invalid_input",
      `โน้ตยาวเกินไป (สูงสุด ${MAX_NOTE_LENGTH} ตัวอักษร)`
    );
  }

  const expenseDate = input.date?.trim() || todayInBangkok(now);
  if (!isRealIsoDate(expenseDate)) {
    throw new ExpensesError(
      "invalid_input",
      "รูปแบบวันที่ไม่ถูกต้อง — ต้องเป็น YYYY-MM-DD เช่น 2026-09-29"
    );
  }

  return {
    amount: input.amount,
    merchantName,
    expenseDate,
    category,
    paymentMethod: null, // not collected by chat commands in this MVP
    source,
    status: "confirmed",
    note,
  };
}
