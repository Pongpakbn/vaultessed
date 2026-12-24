// Domain types for the personal finance dashboard (frontend + mock data stage).

export type ExpenseStatus = "pending" | "confirmed" | "cancelled";

export type TransactionAnalysis = {
  category: string | null;
  kind: "normal" | "transfer" | "refund";
  accountId: string | null;
  accountName: string | null;
  transferId: string | null;
  refundExpenseId: string | null;
  refundCategory: string | null;
  balanceTreatment: "auto" | "included" | "after";
  balanceAnchor: string | null;
};
export type FinancialAccount = {
  id: string;
  name: string;
  /** Balance at the end of openingBalanceDate (migration 037). Null when not set or before 037. */
  openingBalance?: number | null;
  openingBalanceDate?: string | null;
  /** Details from migration 041. Missing before it runs. */
  kind?: AccountKind;
  statementDay?: number | null;
  dueDay?: number | null;
  institution?: string | null;
  /** Last 4 digits of the account or card number; never the full number. */
  numberLast4?: string | null;
  /** Set when the account was removed but still has history, so it is hidden instead of deleted. */
  archivedAt?: string | null;
  /** The account new entries are tagged with by default (migration 042). At most one per user. */
  isDefault?: boolean;
};
export type AccountKind = "bank" | "cash" | "credit_card" | "ewallet" | "savings" | "investment" | "other";
export type AccountDetails = { name: string; kind: AccountKind; institution: string | null; numberLast4: string | null; /** Credit cards only (migration 047): day of month the statement closes and the payment is due. */ statementDay?: number | null; dueDay?: number | null };
export type SavingsGoal = {
  id: string;
  name: string;
  targetAmount: number;
  /** Money already put aside, kept by the user. May exceed the target. */
  savedAmount: number;
  targetDate: string | null;
  isArchived: boolean;
};
export type AccountTransfer = { id: string; fromAccountId: string; toAccountId: string; amount: number; date: string; expenseId: string | null; incomeId: string | null };

export type ExpenseSource =
  | "web"
  | "discord_text"
  | "discord_receipt"
  /** Recorded through the chat bots that have since been removed (kept for history). */
  | "chat_text"
  | "chat_receipt"
  | "import_csv"
  | "import_scb";

/** Original row retained with the transaction; no PDF bytes or password. */
/** Banks whose statements the importer can read. A new bank adds its code here and a parser in lib/statements. */
export type BankCode = "SCB";

export type StatementOrigin = {
  version: 1;
  bank: BankCode;
  fingerprint?: string;
  row_key?: string;
  page?: number;
  date: string;
  description: string;
  amount: number;
  direction: "income" | "expense";
  balance?: number | null;
  raw_text?: string;
  occurred_at?: string;
  legacy?: boolean;
};

export type Expense = {
  analysis?: TransactionAnalysis;
  occurredAt?: string | null;
  id: string;
  userId: string;
  amount: number;
  merchantName: string | null;
  /** ISO date (YYYY-MM-DD) */
  expenseDate: string;
  category: string;
  paymentMethod: string | null;
  source: ExpenseSource;
  statementOrigin?: StatementOrigin | null;
  status: ExpenseStatus;
  note: string | null;
  /** OCR/vision extraction confidence 0–1; null for non-receipt rows. */
  aiConfidence?: number | null;
  /** ISO datetime */
  createdAt: string;
  /** ISO datetime — set by the DB trigger on every update (DB rows only). */
  updatedAt?: string;
};

export type Income = {
  analysis?: TransactionAnalysis;
  occurredAt?: string | null;
  id: string;
  userId: string;
  amount: number;
  /** ISO date (YYYY-MM-DD) */
  incomeDate: string;
  incomeType: string;
  source: string;
  statementOrigin?: StatementOrigin | null;
  note: string | null;
  /** ISO datetime */
  createdAt: string;
  /** ISO datetime — set by the DB trigger on every update (DB rows only). */
  updatedAt?: string;
};

/** How often a recurring bill falls due. */
export type BillFrequency = "monthly" | "weekly" | "yearly";

/** One recorded payment of a bill and the period it settles. */
export type BillPaidPeriod = {
  /** Due date that was paid (YYYY-MM-DD). */
  dueDate: string;
  /** First and last day settled by it: the due date's week, month or year under the schedule at that time. */
  from: string;
  to: string;
  /** What was actually paid; bills vary, so it can differ from the bill's amount. */
  amount: number;
};

export type RecurringBill = {
  id: string;
  userId: string;
  name: string;
  amount: number;
  frequency: BillFrequency;
  /** monthly / yearly: day of month 1–31 (clamped to short months);
   *  weekly: weekday 1 (Monday) … 7 (Sunday). */
  dueDay: number;
  /** yearly only: month 1–12; null otherwise. */
  dueMonth: number | null;
  category: string;
  isActive: boolean;
  /** Due date (YYYY-MM-DD) of the newest occurrence marked paid. Only when
   *  paidPeriods is missing does it also mean every earlier one is paid. */
  lastPaidDueDate?: string | null;
  /** Recorded payments (migration 053). Missing on an older database and in demo data. */
  paidPeriods?: BillPaidPeriod[];
  /** Due dates up to this day are settled without a recorded payment (migration 053). */
  settledThrough?: string | null;
  /** Account the bill is paid from (migration 047). */
  accountId?: string | null;
  /** Set when this bill is the payment of a credit card: paying it is a transfer into that card (migration 047). */
  cardAccountId?: string | null;
  /** ISO datetime — set by the DB (DB rows only; mock rows omit it). */
  createdAt?: string;
  /** ISO datetime — set by the DB trigger on every update (DB rows only). */
  updatedAt?: string;
};

export type Budget = {
  id: string;
  userId: string;
  category: string;
  /** First day of the budget month (YYYY-MM-01) */
  monthStart: string;
  amount: number;
  /** ISO datetime — set by the DB (DB rows only; mock rows omit it). */
  createdAt?: string;
  /** ISO datetime — set by the DB trigger on every update (DB rows only). */
  updatedAt?: string;
};

/** Per-category budget health for a month, computed from confirmed
 *  expenses of the signed-in user. */
export type BudgetSummary = {
  category: string;
  budgetAmount: number;
  spentAmount: number;
  remainingAmount: number;
  /** used / budget × 100 (health: getBudgetStatus in finance-calc) */
  percentageUsed: number;
};

export type Profile = {
  id: string;
  displayName: string;
  /** Login name; null for the demo profile and the stand-in shown before the row loads. */
  username: string | null;
};

/** Manual safe-to-spend inputs, one row per user (no bank connection). */
export type FinancialSettings = {
  id: string;
  userId: string;
  /** The balance the user stated at balanceAsOf (may be negative). */
  currentBalance: number;
  /** ISO datetime the balance was stated; later transactions adjust it. */
  balanceAsOf: string;
  safetyBuffer: number;
  /** Amount the user means to set aside before the next income. */
  plannedSavings: number;
  /** Day of month (1–31) of a monthly income, or null. When set the
   *  next income date follows it and nextIncomeDate is ignored. */
  incomeDay: number | null;
  /** ISO date (YYYY-MM-DD) or null when not set. */
  nextIncomeDate: string | null;
  nextIncomeAmount: number | null;
  /** Where the current balance comes from (migration 045). Missing before it runs: manual. */
  balanceSource?: BalanceSource;
  createdAt: string;
  updatedAt: string;
};
export type BalanceSource = "manual" | "accounts";

/** Breakdown of the safe-to-spend computation (all in THB). */
export type SafeToSpendResult = {
  /** Where the balance came from. Missing in results built before migration 045: manual. */
  balanceSource?: BalanceSource;
  /** accounts source only: entries with no account that could not be placed against the opening balances. */
  unplacedEntries?: number;
  balanceReviewCount?: number;
  /** Forecast only; expected income is excluded from safeToSpend itself. */
  projectedAfterIncome?: number;
  overdueBills?: number;
  windowEnd?: string;
  /** Bills and installments due after windowEnd, up to and including `through`. Not taken off safeToSpend. */
  billsAfterWindow?: { amount: number; through: string };
  /** The stated balance and when it was stated. */
  currentBalance: number;
  balanceAsOf: string;
  /** Confirmed expenses / incomes recorded after balanceAsOf. */
  spentSinceBalance: number;
  receivedSinceBalance: number;
  /** Typed balance only: entries of the day it was checked, without a time, so they may already be in it. The expenses are
   *  taken off liveBalance and the incomes are not added, so the amount is never too high. */
  unclearExpenses?: number;
  unclearIncomes?: number;
  /** currentBalance − spentSinceBalance − unclearExpenses + receivedSinceBalance. */
  liveBalance: number;
  expectedIncome: number;
  upcomingBills: number;
  safetyBuffer: number;
  plannedSavings: number;
  /** The next income date used (the monthly payday when set), or null. */
  nextIncomeDate: string | null;
  /** May be negative — the shortfall explains itself (status at_risk). */
  safeToSpend: number;
  status: "safe" | "caution" | "at_risk";
  /** Unconfirmed expenses dated on or before today (not deducted from liveBalance yet). */
  pendingExpenseCount?: number;
  pendingExpenseTotal?: number;
  /** Typed balance only: cards whose full bill is set aside although charges in it may already be deducted, for lack of a statement day. */
  cardsNeedingStatementDay?: string[];
};

/** Payload for creating/updating an expense — id/userId/createdAt are generated. */
export type ExpenseInput = Omit<Expense, "id" | "userId" | "createdAt" | "statementOrigin" | "analysis"> & {
  /** Tag the new expense with this account in the same write (needs migration 043). */
  accountId?: string | null;
  /** The user's answer to "is this already in the balance you set?"; left out when it was not asked or not changed. */
  balanceTreatment?: TransactionAnalysis["balanceTreatment"];
};

/** Payload for creating/updating an income. `source` (recording
 *  channel) is set by the data layer — forms never supply it. */
export type IncomeInput = Omit<
  Income,
  "id" | "userId" | "createdAt" | "source" | "statementOrigin" | "analysis"
> & { source?: string; accountId?: string | null };

/** Payload for creating/updating a recurring bill. */
export type BillInput = Omit<RecurringBill, "id" | "userId">;

/** Payload for creating/updating a budget. */
export type BudgetInput = Omit<Budget, "id" | "userId">;
