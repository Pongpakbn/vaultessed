// Parsers for the UX-round commands: Rich Menu postbacks (/menu:*),
// รายรับ, /summary, /bills, /help and /notify. Syntax only — every
// business rule stays in the shared cores, exactly like parse-text.
//
// Rich Menu postback data is short and carries NOTHING sensitive:
//   menu:add_expense · menu:monthly_summary · menu:add_income ·
//   menu:upcoming_bills · menu:help
// (open_dashboard is a URI action on the menu — it never reaches the
// webhook.)

import { parseAmount } from "./parse-text";

// ---------- Rich Menu postbacks ----------

export const MENU_POSTBACK_PREFIX = "menu";

export type MenuPostbackAction =
  | "add_expense"
  | "monthly_summary"
  | "add_income"
  | "upcoming_bills"
  | "pending"
  | "help";

const MENU_ACTIONS: readonly MenuPostbackAction[] = [
  "add_expense",
  "monthly_summary",
  "add_income",
  "upcoming_bills",
  "pending",
  "help",
];

/** Parses a Rich Menu postback — null when foreign. */
export function parseMenuPostbackData(
  data: string | null | undefined
): MenuPostbackAction | null {
  const parts = data?.split(":") ?? [];
  if (parts.length !== 2 || parts[0] !== MENU_POSTBACK_PREFIX) return null;
  return (MENU_ACTIONS as readonly string[]).includes(parts[1])
    ? (parts[1] as MenuPostbackAction)
    : null;
}

// ---------- รายรับ ----------

const INCOME_KEYWORD = "รายรับ";

/** Parsed income fields, before validation. */
export type ParsedIncomeMessage = {
  amount: number;
  incomeType: string;
  note: string | null;
};

/** The message starts with the word รายรับ, so it is an income entry
 *  (well-formed or not) and never an expense. */
export function isIncomeText(text: string): boolean {
  return text.trim().split(/\s+/)[0] === INCOME_KEYWORD;
}

/**
 * Parses "รายรับ <amount> <type> [note...]", e.g.
 * "รายรับ 45000 เงินเดือน". Returns null when the syntax does not
 * match (the caller replies with income usage).
 */
export function parseIncomeText(text: string): ParsedIncomeMessage | null {
  const tokens = text.trim().split(/\s+/);
  if (tokens[0] !== INCOME_KEYWORD) return null;

  const amount = parseAmount(tokens[1] ?? "");
  const incomeType = tokens[2];
  if (amount == null || !incomeType) return null;
  const note = tokens.slice(3).join(" ").trim();
  return { amount, incomeType, note: note ? note : null };
}

// ---------- simple commands ----------

function commandOf(text: string): string {
  return text.trim().toLowerCase();
}

/** /help or ช่วยเหลือ. */
export function isHelpCommand(text: string): boolean {
  const command = commandOf(text);
  return command === "/help" || command === "ช่วยเหลือ" || command === "help";
}

/** /summary or สรุปเดือนนี้. */
export function isSummaryCommand(text: string): boolean {
  const command = commandOf(text);
  return command === "/summary" || command === "สรุปเดือนนี้" || command === "สรุป";
}

/** /bills or บิลใกล้ถึง. */
export function isBillsCommand(text: string): boolean {
  const command = commandOf(text);
  return command === "/bills" || command === "บิลใกล้ถึง";
}

// ---------- /notify ----------

export type NotifyTarget = "all" | "bills" | "pending";

export type ParsedNotifyCommand =
  | { kind: "status" }
  | { kind: "set"; target: NotifyTarget; enabled: boolean };

/**
 * Parses the notification switches:
 *   /notify            → status
 *   /notify on|off     → set all
 *   /notify bills on|off · /notify pending on|off → set one
 */
export function parseNotifyCommand(text: string): ParsedNotifyCommand | null {
  const tokens = text.trim().split(/\s+/);
  if (tokens[0]?.toLowerCase() !== "/notify") return null;

  if (tokens.length === 1) return { kind: "status" };

  const rest = tokens.slice(1).join(" ").toLowerCase();
  if (rest === "status" || rest === "สถานะ") return { kind: "status" };
  if (rest === "on" || rest === "off") {
    return { kind: "set", target: "all", enabled: rest === "on" };
  }

  const [targetRaw, switchRaw] = rest.split(/\s+/);
  const target: NotifyTarget | null =
    targetRaw === "bills" || targetRaw === "บิล"
      ? "bills"
      : targetRaw === "pending" || targetRaw === "สลิป"
        ? "pending"
        : null;
  if (!target || (switchRaw !== "on" && switchRaw !== "off")) return null;
  return { kind: "set", target, enabled: switchRaw === "on" };
}

// ---------- /link ----------

/** 6-digit pairing code issued by the web settings page. */
const LINK_CODE_RE = /^\d{6}$/;

/**
 * Parses "/link <code>" — e.g. "/link 123456". Returns the code when
 * the syntax matches, null otherwise (the caller replies with usage).
 */
export function parseLinkCommand(text: string): string | null {
  const tokens = text.trim().split(/\s+/);
  if (tokens[0]?.toLowerCase() !== "/link") return null;
  const code = tokens[1] ?? "";
  return LINK_CODE_RE.test(code) ? code : null;
}

// ---------- /pending ----------

/** /pending or สลิปรอตรวจ — re-surface pending review items. */
export function isPendingCommand(text: string): boolean {
  const command = text.trim().toLowerCase();
  return (
    command === "/pending" ||
    command === "สลิปรอตรวจ" ||
    command === "รายการค้าง"
  );
}
