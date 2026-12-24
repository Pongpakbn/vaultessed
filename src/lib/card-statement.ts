import { accountBalance } from "@/lib/account-activity";
import type { AccountTransfer, Expense, FinancialAccount, Income } from "@/types/finance";
import { plural } from "@/lib/plural";

export type CardStatementDue =
  /** Something the card needs before the amount can be worked out. */
  | { status: "needs_setup"; missing: ("opening_balance" | "statement_day" | "due_day" | "opening_after_statement")[] }
  | {
      status: "ready";
      /** The latest statement closing date on or before today. */
      statementDate: string;
      /** First due day after it. */
      dueDate: string;
      /** What was owed at the closing date (never below 0). */
      statementAmount: number;
      /** Transfers into the card after the closing date, up to today. */
      paid: number;
      /** What is still due for this cycle (never below 0). */
      outstanding: number;
    };

const pad = (n: number) => String(n).padStart(2, "0");
const lastDayOf = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();
/** The given day of a month, or the month's last day when it is shorter (month is 1-12). */
const clampedDate = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(Math.min(day, lastDayOf(year, month)))}`;
const shiftMonth = (year: number, month: number, by: number) => {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};

/**
 * The charge dates a card bill covers: after `after`, up to and including `through`.
 * Without a statement day the closing date is unknown, so the time between two due dates stands in for it.
 */
export function cardBillCycle(dueDate: string, dueDay: number, statementDay: number | undefined): { after: string; through: string } {
  const [year, month] = dueDate.split("-").map(Number);
  const closing = (monthsBack: number) => {
    const at = shiftMonth(year, month, -monthsBack);
    return clampedDate(at.year, at.month, statementDay ?? dueDay);
  };
  if (!statementDay) return { after: closing(1), through: dueDate };
  const latest = closing(0) < dueDate ? 0 : 1;
  return { after: closing(latest + 1), through: closing(latest) };
}

/**
 * What the card needs paid for the current cycle, per the spec: the balance at the latest statement date,
 * less what was transferred into the card since. A card without an opening balance or cycle days gets
 * the list of what to set instead of a guess.
 */
export function cardStatementDue(card: FinancialAccount, expenses: Expense[], incomes: Income[], transfers: AccountTransfer[], today: string): CardStatementDue {
  const missing: Extract<CardStatementDue, { status: "needs_setup" }>["missing"] = [];
  if (card.openingBalance == null || !card.openingBalanceDate) missing.push("opening_balance");
  if (!card.statementDay) missing.push("statement_day");
  if (!card.dueDay) missing.push("due_day");
  if (missing.length) return { status: "needs_setup", missing };

  const [year, month] = today.split("-").map(Number);
  let statementDate = clampedDate(year, month, card.statementDay!);
  if (statementDate > today) { const previous = shiftMonth(year, month, -1); statementDate = clampedDate(previous.year, previous.month, card.statementDay!); }
  // The balance on the closing date is only known when the opening balance was stated on or before it.
  if (card.openingBalanceDate! > statementDate) return { status: "needs_setup", missing: ["opening_after_statement"] };

  const [statementYear, statementMonth] = statementDate.split("-").map(Number);
  let dueDate = clampedDate(statementYear, statementMonth, card.dueDay!);
  if (dueDate <= statementDate) { const next = shiftMonth(statementYear, statementMonth, 1); dueDate = clampedDate(next.year, next.month, card.dueDay!); }

  const balance = accountBalance(card, expenses, incomes, transfers, statementDate) ?? 0;
  const statementAmount = Math.max(0, -Math.round(balance * 100)) / 100;
  const paid = transfers.filter(t => t.toAccountId === card.id && t.date > statementDate && t.date <= today).reduce((sum, t) => sum + Math.round(t.amount * 100), 0) / 100;
  const outstanding = Math.max(0, Math.round(statementAmount * 100) - Math.round(paid * 100)) / 100;
  return { status: "ready", statementDate, dueDate, statementAmount, paid, outstanding };
}

/** What a card still needs set up, in words for the user. */
export const cardSetupHint = (missing: Extract<CardStatementDue, { status: "needs_setup" }>["missing"]): string => {
  if (missing.includes("opening_after_statement")) return "Set the card’s opening balance on or before the latest statement day to work out each cycle";
  const parts = [missing.includes("opening_balance") ? "Opening balance" : "", missing.includes("statement_day") ? "Statement day" : "", missing.includes("due_day") ? "Payment due day" : ""].filter(Boolean);
  return `Set the card’s ${parts.join(" and ")} to see what you owe`;
};

export type CardDueRow = { id: string; name: string; dueDate: string; amount: number; daysUntil: number };

/**
 * One row per credit card that still owes something this cycle, for the home page's bills card.
 * A card with its own bill is left out: that bill is already listed (one row per card, not two).
 */
export function cardDueRows(accounts: FinancialAccount[], bills: { cardAccountId?: string | null; isActive: boolean }[], expenses: Expense[], incomes: Income[], transfers: AccountTransfer[], today: string): CardDueRow[] {
  const withBill = new Set(bills.filter(bill => bill.isActive && bill.cardAccountId).map(bill => bill.cardAccountId));
  return accounts
    .filter(account => account.kind === "credit_card" && !account.archivedAt && !withBill.has(account.id))
    .flatMap(account => {
      const due = cardStatementDue(account, expenses, incomes, transfers, today);
      if (due.status !== "ready" || due.outstanding <= 0) return [];
      const daysUntil = Math.round((Date.parse(`${due.dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
      return [{ id: account.id, name: account.name, dueDate: due.dueDate, amount: due.outstanding, daysUntil }];
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name));
}

const dayNumber = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;

export type StatementPayState = {
  /** Share of the closing amount already paid, 0 to 100. */
  percent: number;
  /** Whole days from today to the due date (negative once overdue). */
  daysLeft: number;
  tone: "success" | "warning" | "danger" | "brand";
  /** The state in words, so the bar's tone is never the only signal. */
  label: string;
};

/** How far along paying a ready statement is; null when nothing was owed at closing (no bar to draw). */
export function statementPayState(statement: Extract<CardStatementDue, { status: "ready" }>, todayISO: string): StatementPayState | null {
  if (statement.statementAmount <= 0) return null;
  const percent = Math.min(100, Math.round((statement.paid / statement.statementAmount) * 100));
  const daysLeft = dayNumber(statement.dueDate) - dayNumber(todayISO);
  const paidInFull = statement.outstanding <= 0;
  const tone = paidInFull ? "success" : daysLeft < 0 ? "danger" : daysLeft <= 3 ? "warning" : "brand";
  const label = paidInFull ? "Fully paid" : daysLeft < 0 ? `${plural(-daysLeft, "day")} overdue` : daysLeft === 0 ? "Due today" : `Due in ${plural(daysLeft, "day")}`;
  return { percent, daysLeft, tone, label };
}
