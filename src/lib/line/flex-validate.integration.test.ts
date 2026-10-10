// Every reply builder, checked by LINE itself: the Messaging API's
// validate endpoint rejects a malformed Flex card the same way a real
// reply would, but sends nothing and costs no message quota. Unit tests
// only see our own types; this catches schema mistakes LINE refuses.
//
// Opt-in because it needs the network and the channel token:
//   LINE_VALIDATE=1 npx vitest run src/lib/line/flex-validate
// Reads LINE_CHANNEL_ACCESS_TOKEN from the environment or .env.local.

import { existsSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { FinanceSnapshot } from "@/lib/data/dashboard-core";
import type { UpcomingBill } from "@/lib/finance-calc";
import type { Expense, Income } from "@/types/finance";

import * as messages from "./messages";
import type { LineMessage } from "./messages";

const enabled = process.env.LINE_VALIDATE === "1";
if (enabled && existsSync(".env.local")) process.loadEnvFile(".env.local");

const APP = "https://vaultessed.vercel.app";

const EXPENSE: Expense = {
  id: "22222222-2222-2222-2222-222222222222",
  userId: "11111111-1111-1111-1111-111111111111",
  amount: 185,
  merchantName: "ร้านกาแฟ",
  expenseDate: "2026-10-02",
  category: "อาหาร",
  paymentMethod: "เงินสด",
  source: "line_receipt",
  status: "pending",
  note: null,
  aiConfidence: 0.9,
  createdAt: "2026-10-02T10:00:00.000Z",
};

const INCOME: Income = {
  id: "33333333-3333-3333-3333-333333333333",
  userId: EXPENSE.userId,
  amount: 45000,
  incomeDate: "2026-10-01",
  incomeType: "เงินเดือน",
  source: "line",
  note: null,
  createdAt: "2026-10-01T10:00:00.000Z",
};

const BILL: UpcomingBill = {
  id: "b-1",
  userId: EXPENSE.userId,
  name: "ค่าไฟ",
  amount: 800,
  frequency: "monthly",
  dueDay: 6,
  dueMonth: null,
  category: "บิล",
  isActive: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  nextDueDate: "2026-10-06",
  daysUntil: 3,
};

const SNAPSHOT = {
  monthStart: "2026-10-01",
  monthlyIncome: 45000,
  monthlyExpense: 12000,
  monthlyBalance: 33000,
  pendingExpenses: [EXPENSE],
  safeToSpend: { status: "safe", safeToSpend: 9000 },
} as unknown as FinanceSnapshot;

const PREFS = { billsEnabled: true, pendingEnabled: false };

const CASES: Record<string, LineMessage> = {
  usage: messages.usageMessage(),
  accountNotLinked: messages.accountNotLinkedMessage(APP),
  linkSuccess: messages.linkSuccessMessage(),
  linkInvalidCode: messages.linkInvalidCodeMessage(APP),
  linkInvalidCodeNoUrl: messages.linkInvalidCodeMessage(""),
  linkAlreadyLinked: messages.linkAlreadyLinkedMessage(),
  linkLineTaken: messages.linkLineTakenMessage(),
  linkRateLimited: messages.linkRateLimitedMessage(APP),
  linkUsage: messages.linkUsageMessage(APP),
  genericError: messages.genericErrorMessage(),
  invalidInput: messages.invalidInputMessage("ยอดเงินต้องมากกว่า 0"),
  expenseSaved: messages.expenseSavedMessage({ ...EXPENSE, status: "confirmed" }, APP),
  pendingReview: messages.pendingReviewMessage(EXPENSE),
  resentPending: messages.resentReceiptMessage(EXPENSE),
  resentRecorded: messages.resentReceiptMessage({ ...EXPENSE, status: "confirmed" }),
  amountUnreadable: messages.amountUnreadableMessage(),
  ocrFailed: messages.ocrFailedMessage(),
  invalidImageType: messages.invalidImageTypeMessage(),
  slipLimit: messages.slipLimitMessage(),
  expenseConfirmed: messages.expenseConfirmedMessage(EXPENSE),
  expenseCancelled: messages.expenseCancelledMessage(EXPENSE),
  expenseEdited: messages.expenseEditedMessage(EXPENSE),
  pendingListEmpty: messages.pendingListMessage([]),
  pendingList: messages.pendingListMessage([EXPENSE, { ...EXPENSE, id: "44444444-4444-4444-4444-444444444444" }]),
  editPrompt: messages.editPromptMessage(EXPENSE),
  invalidEditUsage: messages.invalidEditUsageMessage(),
  expenseNotFound: messages.expenseNotFoundMessage(),
  expenseAlreadyActioned: messages.expenseAlreadyActionedMessage(),
  help: messages.helpMessage(APP),
  addExpensePrompt: messages.addExpensePromptMessage(),
  addIncomePrompt: messages.addIncomePromptMessage(),
  summary: messages.summaryMessage(SNAPSHOT, APP),
  summaryEmpty: messages.summaryMessage({ ...SNAPSHOT, monthlyIncome: 0, monthlyExpense: 0, pendingExpenses: [] }),
  billsEmpty: messages.billsMessage([]),
  bills: messages.billsMessage([BILL]),
  incomeSaved: messages.incomeSavedMessage(INCOME, APP),
  incomeUsage: messages.incomeUsageMessage(),
  notifyStatus: messages.notifyStatusMessage(PREFS),
  notifyUpdated: messages.notifyUpdatedMessage(PREFS),
  notifyUsage: messages.notifyUsageMessage(),
  billPaid: messages.billPaidMessage({ ...EXPENSE, status: "confirmed" }, "2026-10-06"),
  billAlreadyPaid: messages.billAlreadyPaidMessage(),
  billNotFound: messages.billNotFoundMessage(),
  billReminder: messages.billReminderMessage(BILL, APP),
  pendingReminder: messages.pendingReminderMessage(2, APP),
};

describe.skipIf(!enabled)("LINE accepts every reply card (validate endpoint)", () => {
  it.each(Object.entries(CASES))("%s", async (_name, message) => {
    const response = await fetch("https://api.line.me/v2/bot/message/validate/reply", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`,
      },
      body: JSON.stringify({ messages: [message] }),
    });
    expect(response.status, await response.text()).toBe(200);
  });
});
