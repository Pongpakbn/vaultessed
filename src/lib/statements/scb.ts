import type { StatementParser, StatementPage, StatementPreview, StatementRow, StatementText, StatementValidation } from "./types";
import { plural } from "@/lib/plural";
export type { StatementPage, StatementPreview, StatementRow, StatementText, StatementValidation } from "./types";

const MONEY = /[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}/g;
const DATE = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})(?=\s|$)/;
const isOpening = (s: string) => /ยอดยกมา|balance\s+brought\s+forward|opening\s+balance/i.test(s);
const isClosing = (s: string) => /ยอดยกไป|balance\s+carried\s+forward|closing\s+balance|ending\s+balance/i.test(s);
const cents = (value: number) => Math.round(value * 100);

function linesOf(items: StatementText[]): StatementText[][] {
  const lines: StatementText[][] = [];
  for (const item of [...items].filter(i => i.text.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.find(l => Math.abs(l[0].y - item.y) < 2.5);
    if (line) line.push(item);
    else lines.push([item]);
  }
  return lines.map(l => l.sort((a, b) => a.x - b.x));
}

function isoDate(match: RegExpMatchArray, years: number[]): string | null {
  let year = Number(match[3]);
  if (match[3].length === 2) {
    // Resolve abbreviated Gregorian/Buddhist years from the document itself.
    const candidates = years.filter(y => y % 100 === year || (y + 543) % 100 === year);
    if (new Set(candidates).size !== 1) return null;
    year = candidates[0];
  } else if (year > 2400) year -= 543;
  const month = Number(match[2]);
  const day = Number(match[1]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 2000 || year > 2100 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Where the description column starts: the item right after a date that sits in its own item. Null when the date shares an item with the text. */
function descriptionColumnX(line: StatementText[], dateText: string): number | null {
  const dateIndex = line.findIndex(item => item.text.trim() === dateText);
  return dateIndex >= 0 && line[dateIndex + 1] ? line[dateIndex + 1].x : null;
}

/**
 * A wrapped merchant name: plain text that is not a column header and, when the description column is known,
 * starts inside it. A page footer or a note that starts at the date column is not part of the row above.
 */
function isContinuationLine(line: StatementText[], raw: string, descriptionX: number | null): boolean {
  if (/withdraw|debit|deposit|credit|ถอนเงิน|ฝากเงิน|เงินออก|เงินเข้า|^(?:หน้า|page)\s*\d|เอกสารฉบับนี้|ออกโดยระบบอัตโนมัติ|ไม่ต้องมีการลงลายมือ|auto-?generated/i.test(raw)) return false;
  return descriptionX === null || line[0].x >= descriptionX - 2;
}

/** Conservative SCB text-table reader. Ambiguous rows stay visible but cannot be imported. */
/**
 * The last 4 digits of the account number in the statement header ("เลขที่บัญชี 123-4-56789-0",
 * "Account No. XXX-X-X5678-9"). Masked characters are skipped. Null when no number is labelled.
 */
export function findAccountLast4(text: string): string | null {
  const match = text.match(/(?:เลขที่บัญชี|Account\s*(?:No\.?|Number))\s*[:：]?\s*([0-9Xx*•][0-9Xx*•\- ]{5,22}[0-9])/i);
  const digits = match?.[1].replace(/\D/g, "") ?? "";
  return digits.length >= 4 ? digits.slice(-4) : null;
}

export function parseScbStatement(pages: StatementPage[]): StatementPreview {
  const allLines = pages.map(p => ({ number: p.number, lines: linesOf(p.items) }));
  const text = allLines.map(p => `Page ${p.number}\n${p.lines.map(l => l.map(i => i.text).join(" ")).join("\n")}`).join("\n\n");
  if (allLines.every(p => p.lines.length === 0)) throw new Error("This file has no readable text. It may be a scan. Use the original PDF from SCB EASY");
  if (!/\bSCB\b|ไทยพาณิชย์|Siam\s+Commercial/i.test(text)) {
    throw new Error("No SCB data was found in the file. Choose a statement from Siam Commercial Bank");
  }
  const years = [...new Set((text.match(/\b(?:20\d{2}|25\d{2})\b/g) ?? []).map(y => Number(y) > 2400 ? Number(y) - 543 : Number(y)))];
  const rows: StatementRow[] = [];
  let unread = 0;
  let detectedRows = 0;
  let checkedBalances = 0;
  let mismatchedBalances = 0;
  let openingBalance: number | null = null;
  let closingBalance: number | null = null;
  let declaredIncomeTotal: number | null = null;
  let declaredExpenseTotal: number | null = null;
  let outOfOrder = false;
  let previousBalance: number | null = null;
  for (const page of allLines) {
    // The row a following dateless text line belongs to (merchant names that wrap onto a second line).
    let continuation: { row: StatementRow; descriptionX: number | null } | null = null;
    let debitX: number | null = null;
    let creditX: number | null = null;
    let balanceX: number | null = null;
    // Repeated headers on each page establish columns, independent of page size.
    for (const line of page.lines) {
      if (DATE.test(line.map(i => i.text).join(" ").trim())) continue;
      for (const item of line) {
        if (/withdraw|debit|ถอนเงิน|เงินออก/i.test(item.text) && !/deposit|credit|ฝากเงิน|เงินเข้า/i.test(item.text)) debitX ??= item.x + item.width / 2;
        if (/deposit|credit|ฝากเงิน|เงินเข้า/i.test(item.text) && !/withdraw|debit|ถอนเงิน|เงินออก/i.test(item.text)) creditX ??= item.x + item.width / 2;
        if (/^(?:balance|ยอดเงินคงเหลือ|คงเหลือ)$/i.test(item.text.trim())) balanceX ??= item.x + item.width / 2;
      }
    }
    for (let index = 0; index < page.lines.length; index++) {
      const line = page.lines[index];
      const raw = line.map(i => i.text).join(" ").trim();
      const money = line.flatMap(item => [...item.text.matchAll(MONEY)].map(m => ({
        value: Number(m[0].replaceAll(",", "")),
        signed: /^[+-]/.test(m[0]),
        x: item.x + item.width * ((m.index! + m[0].length / 2) / Math.max(item.text.length, 1)),
      }))).filter(m => Number.isFinite(m.value));
      if (isOpening(raw) || isClosing(raw)) continuation = null;
      if (isOpening(raw)) {
        const opening = money.at(-1)?.value ?? null;
        if (opening !== null && previousBalance !== null && cents(opening) !== cents(previousBalance)) mismatchedBalances++;
        if (rows.length === 0) openingBalance ??= opening;
        previousBalance = opening;
        continue;
      }
      if (isClosing(raw)) {
        closingBalance = money.at(-1)?.value ?? null;
        if (closingBalance !== null && previousBalance !== null && cents(closingBalance) !== cents(previousBalance)) mismatchedBalances++;
        continue;
      }
      const match = raw.match(DATE);
      if (!match) {
        if (continuation && money.length === 0 && isContinuationLine(line, raw, continuation.descriptionX)) {
          continuation.row.description = `${continuation.row.description} ${raw}`.replace(/\s+/g, " ").trim();
          continuation.row.rawText = `${continuation.row.rawText} ${raw}`;
          continue;
        }
        continuation = null;
        if (/^\d{1,2}[/-]\d{1,2}(?:[/-]|\s|$)/.test(raw)) { detectedRows++; unread++; previousBalance = null; }
        if (/total\s+(?:deposits|credits)|รวม(?:ยอด)?(?:ฝาก|เงินเข้า)/i.test(raw)) declaredIncomeTotal = money.at(-1)?.value ?? null;
        if (/total\s+(?:withdrawals|debits)|รวม(?:ยอด)?(?:ถอน|เงินออก)/i.test(raw)) declaredExpenseTotal = money.at(-1)?.value ?? null;
        continue;
      }
      detectedRows++;
      const date = isoDate(match, years);
      continuation = null;
      if (!date || money.length === 0) { unread++; previousBalance = null; continue; }
      const hasColumns = debitX !== null && creditX !== null && balanceX !== null && Math.abs(debitX - creditX) > 15;
      let amount: number | null = null;
      let direction: StatementRow["direction"] = "unknown";
      let balance: number | null = null;
      if (hasColumns) {
        const columns = [debitX!, creditX!, balanceX!];
        const columnMoney = money.map(m => ({ ...m, column: columns.indexOf(columns.reduce((a, b) => Math.abs(a - m.x) <= Math.abs(b - m.x) ? a : b)) }));
        const debit = columnMoney.filter(m => m.column === 0 && m.value > 0);
        const credit = columnMoney.filter(m => m.column === 1 && m.value > 0);
        balance = columnMoney.find(m => m.column === 2)?.value ?? null;
        if (debit.length === 1 && credit.length === 0) { amount = debit[0].value; direction = "expense"; }
        if (credit.length === 1 && debit.length === 0) { amount = credit[0].value; direction = "income"; }
      }
      if (amount === null && money.length <= 2) {
        amount = Math.abs(money[0].value);
        balance = money.length === 2 ? money[1].value : null;
        if (money[0].signed) direction = money[0].value < 0 ? "expense" : "income";
        else if (previousBalance !== null && balance !== null && cents(Math.abs(balance - previousBalance)) === cents(amount)) {
          direction = balance < previousBalance ? "expense" : "income";
        }
      }
      if (amount === null || amount <= 0 || amount > 10_000_000) { unread++; previousBalance = null; continue; }
      if (balance !== null && previousBalance !== null && direction !== "unknown") {
        const expected = previousBalance + (direction === "income" ? amount : -amount);
        checkedBalances++;
        if (cents(expected) !== cents(balance)) { mismatchedBalances++; direction = "unknown"; }
      }
      previousBalance = balance;
      if (rows.length && date < rows[rows.length - 1].date) outOfOrder = true;
      // Accept a time directly after the date, never a merchant description containing a time.
      const time = raw.slice(match[0].length).match(/^\s+([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?(?=\s|$)/);
      // The time is its own column, not part of the merchant text: left in, it breaks the match with a saved category rule.
      const afterDate = raw.slice(match[0].length + (time ? time[0].length : 0));
      const description = afterDate.replace(MONEY, "").replace(/\s+/g, " ").trim();
      const occurredAt = time ? new Date(`${date}T${time[1]}:${time[2]}:${time[3] ?? "00"}+07:00`).toISOString() : undefined;
      const row: StatementRow = { key: `${page.number}:${index}`, page: page.number, date, description: description || "SCB statement entry", amount, direction, balance, rawText: raw, ...(occurredAt ? { occurredAt } : {}) };
      rows.push(row);
      continuation = { row, descriptionX: descriptionColumnX(line, match[0]) };
    }
  }
  const warnings: string[] = [];
  if (unread) warnings.push(`Could not read the date or amount in ${plural(unread, "row")}. Compare with the original text before importing`);
  if (rows.some(r => r.direction === "unknown")) warnings.push("Some entries have no clear direction. They are shown but cannot be imported yet. Check them against the original PDF");
  if (!rows.length) warnings.push("This table format is not supported yet, or the file is a scan. Check the text below. Nothing has been saved");
  const incomeCents = rows.filter(r => r.direction === "income").reduce((sum, r) => sum + cents(r.amount), 0);
  const expenseCents = rows.filter(r => r.direction === "expense").reduce((sum, r) => sum + cents(r.amount), 0);
  const unknownRows = rows.filter(r => r.direction === "unknown").length;
  const expectedClosingBalance = openingBalance !== null && !unknownRows && !unread ? (cents(openingBalance) + incomeCents - expenseCents) / 100 : null;
  const totalMismatch = (declaredIncomeTotal !== null && cents(declaredIncomeTotal) !== incomeCents) ||
    (declaredExpenseTotal !== null && cents(declaredExpenseTotal) !== expenseCents) ||
    (expectedClosingBalance !== null && closingBalance !== null && cents(expectedClosingBalance) !== cents(closingBalance));
  const mismatch = mismatchedBalances > 0 || totalMismatch || outOfOrder;
  if (mismatch) warnings.push("The balances, totals or date order do not match the entries that were read, so this file cannot be saved yet");
  if (unread) warnings.push("Some rows could not be fully read, so this file cannot be saved yet");
  const validation: StatementValidation = {
    status: mismatch ? "mismatch" : rows.length > 0 && !unread && !unknownRows && checkedBalances === rows.length && openingBalance !== null && closingBalance !== null ? "matched" : "partial",
    detectedRows, unreadRows: unread, unknownRows, checkedBalances, mismatchedBalances,
    openingBalance, closingBalance, expectedClosingBalance, incomeTotal: incomeCents / 100, expenseTotal: expenseCents / 100,
    declaredIncomeTotal, declaredExpenseTotal, outOfOrder, canImport: rows.length > 0 && !unread && !mismatch,
  };
  return { rows, warnings, pages: pages.length, text, validation, accountLast4: findAccountLast4(text) };
}

const pageText = (pages: StatementPage[]) => pages.map(page => page.items.map(item => item.text).join(" ")).join("\n");

/** SCB deposit statements, through the shared parser interface. The result is the same as parseScbStatement plus the bank. */
export const scbParser: StatementParser = {
  bank: "SCB",
  kind: "deposit",
  detect: pages => /\bSCB\b|ไทยพาณิชย์|Siam\s+Commercial/i.test(pageText(pages)),
  parse: pages => ({ ...parseScbStatement(pages), bank: "SCB", kind: "deposit" }),
};
