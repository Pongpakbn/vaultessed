// Shared adapter-input validation for INCOME — the exact same rules
// for the Discord /income command and LINE text messages, mirroring
// expense-input-core. One place decides what a chat-typed income may
// contain; adapters only parse their channel's syntax.
//
// Throws IncomesError("invalid_input") with a Thai message that is
// safe to show the user directly.
//
// Portability rules (the Discord bot compiles this directly): NO
// Next.js imports, NO "@/..." aliases — relative imports only.

import { INCOME_TYPES } from "../constants";
import { isRealIsoDate, todayInBangkok } from "../dates";
import { IncomesError } from "./incomes-core";
import type { IncomeInput } from "../../types/finance";

/** Raw fields collected from a chat command, before validation. */
export type RawIncomeInput = {
  amount: number;
  incomeType: string;
  note?: string | null;
  /** YYYY-MM-DD; defaults to today in Asia/Bangkok. */
  date?: string | null;
};

/** Mirrors the command option limits — re-checked here so the rule
 *  holds no matter where the input came from. */
const MAX_AMOUNT = 10_000_000;
const MAX_TYPE_LENGTH = 50;
const MAX_NOTE_LENGTH = 200;

function trimToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Validates chat-typed income input and maps it to an IncomeInput
 * with the calling channel's `source` ("discord_text" / "line_text").
 * `now` is injectable for deterministic date-default tests.
 */
export function toValidatedIncomeInput(
  input: RawIncomeInput,
  now: Date,
  source: "discord_text" | "line_text"
): IncomeInput & { source: string } {
  if (
    typeof input.amount !== "number" ||
    !Number.isFinite(input.amount) ||
    input.amount <= 0
  ) {
    throw new IncomesError("invalid_input", "จำนวนเงินต้องเป็นตัวเลขมากกว่า 0");
  }

  if (input.amount > MAX_AMOUNT) {
    throw new IncomesError(
      "invalid_input",
      "จำนวนเงินสูงเกินไป (สูงสุด 10,000,000 บาท)"
    );
  }

  const incomeType = input.incomeType?.trim() ?? "";
  if (!incomeType) {
    throw new IncomesError("invalid_input", "ประเภทรายรับต้องไม่ว่าง");
  }
  if (!(INCOME_TYPES as readonly string[]).includes(incomeType)) {
    throw new IncomesError(
      "invalid_input",
      `ประเภทรายรับไม่ถูกต้อง — ต้องเป็นหนึ่งใน: ${INCOME_TYPES.join(", ")}`
    );
  }
  if (incomeType.length > MAX_TYPE_LENGTH) {
    throw new IncomesError(
      "invalid_input",
      `ประเภทรายรับยาวเกินไป (สูงสุด ${MAX_TYPE_LENGTH} ตัวอักษร)`
    );
  }

  const note = trimToNull(input.note);
  if (note && note.length > MAX_NOTE_LENGTH) {
    throw new IncomesError(
      "invalid_input",
      `โน้ตยาวเกินไป (สูงสุด ${MAX_NOTE_LENGTH} ตัวอักษร)`
    );
  }

  const incomeDate = input.date?.trim() || todayInBangkok(now);
  if (!isRealIsoDate(incomeDate)) {
    throw new IncomesError(
      "invalid_input",
      "รูปแบบวันที่ไม่ถูกต้อง — ต้องเป็น YYYY-MM-DD เช่น 2026-10-01"
    );
  }

  return {
    amount: input.amount,
    incomeDate,
    incomeType,
    note,
    source,
  };
}
