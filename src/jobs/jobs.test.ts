// End-to-end job tests (stubbed Supabase + fake push, no network):
// every job's send-once idempotency, its conditions (disabled /
// unlinked / no data / thresholds), the Bangkok timezone gates, and
// the per-bill / per-category / per-day period keys.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { runDailySummary } from "./daily-summary";
import { runMonthlySummary } from "./monthly-summary";
import { runBillReminder } from "./bill-reminder";
import { runBudgetWarning } from "./budget-warning";
import { runPendingReceiptReminder } from "./pending-receipt-reminder";
import type { NotificationJobDeps } from "./shared";
import { LineApiError } from "@/lib/line/client";
/** Flattens a push message (text or flex card) to one string. */
function flattenPush(message: { type: string; text?: string; altText?: string; contents?: unknown }): string {
  if (message.type === "text") return message.text ?? "";
  const parts: string[] = [message.altText ?? ""];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node !== "object" || node === null) return;
    const obj = node as Record<string, unknown>;
    if (obj.type === "text" && typeof obj.text === "string") parts.push(obj.text);
    if (obj.type === "button" && obj.action && typeof obj.action === "object") {
      const action = obj.action as { label?: string; uri?: string; text?: string };
      parts.push(String(action.label ?? ""), action.uri ?? "", action.text ?? "");
    }
    for (const key of ["contents", "header", "body", "footer"]) {
      if (obj[key] !== undefined) walk(obj[key]);
    }
  };
  walk(message.contents);
  return parts.join(" ");
}


// ---------- Fixtures ----------

const USER = { userId: "u-1", lineUserId: "U1" };

type ExpenseFixture = {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  category: string;
  status: "confirmed" | "pending" | "cancelled";
  createdAt: string;
};

type BillFixture = {
  id: string;
  name: string;
  amount: number;
  dueDay: number;
  isActive: boolean;
};

type BudgetFixture = {
  id: string;
  category: string;
  monthStart: string;
  amount: number;
};

type IncomeFixture = { id: string; amount: number; date: string };

type StubConfig = {
  expenses: ExpenseFixture[];
  incomes: IncomeFixture[];
  bills: BillFixture[];
  budgets: BudgetFixture[];
  /** LINE user ids whose push fails. */
  pushFailsFor?: Record<string, boolean>;
  /** Extra rows already in notification_logs (previous runs). */
  existingLogs?: {
    user_id: string;
    notification_type: string;
    period_key: string;
    status: string;
  }[];
};

type StubState = {
  pushes: { to: string; text: string }[];
  log: Record<string, unknown>[];
  logUpdates: { rowId: string; changes: Record<string, unknown> }[];
};

function makeDeps(
  config: StubConfig,
  state: StubState,
  now: Date,
  force = false
): NotificationJobDeps {
  const expenseRow = (e: ExpenseFixture) => ({
    id: e.id,
    user_id: USER.userId,
    amount: String(e.amount),
    merchant_name: null,
    expense_date: e.date,
    category: e.category,
    payment_method: null,
    source: "line_text",
    status: e.status,
    note: null,
    ai_confidence: null,
    created_at: e.createdAt,
    updated_at: e.createdAt,
  });
  const incomeRow = (i: IncomeFixture) => ({
    id: i.id,
    user_id: USER.userId,
    amount: String(i.amount),
    income_type: "เงินเดือน",
    note: null,
    income_date: i.date,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  });
  const billRow = (b: BillFixture) => ({
    id: b.id,
    user_id: USER.userId,
    name: b.name,
    amount: String(b.amount),
    due_day: b.dueDay,
    category: "บิล",
    is_active: b.isActive,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  });
  const budgetRow = (b: BudgetFixture) => ({
    id: b.id,
    user_id: USER.userId,
    category: b.category,
    month_start: b.monthStart,
    amount: String(b.amount),
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
  });

  const supabase = {
    from(table: string) {
      // listEligibleAccounts: select().not().eq().then
      if (table === "profiles") {
        return {
          select: () => {
            const builder: Record<string, unknown> = {
              not: () => builder,
              eq: () => ({
                then: (resolve: (value: unknown) => unknown) =>
                  Promise.resolve().then(() =>
                    resolve({
                      data: [{ id: USER.userId, line_user_id: USER.lineUserId }],
                      error: null,
                    })
                  ),
              }),
            };
            return builder;
          },
        };
      }
      if (table === "notification_logs") {
        return {
          insert: (payload: Record<string, unknown>) => {
            const single = async () => {
              const dup = state.log.some(
                (row) =>
                  row.user_id === payload.user_id &&
                  row.notification_type === payload.notification_type &&
                  row.period_key === payload.period_key
              );
              if (dup) {
                return {
                  data: null,
                  error: Object.assign(new Error("dup"), { code: "23505" }),
                };
              }
              const row = { id: `log-${state.log.length + 1}`, ...payload };
              state.log.push(row);
              return { data: { id: row.id }, error: null };
            };
            return { select: () => ({ single }) };
          },
          update: (changes: Record<string, unknown>) => ({
            eq: (_c: string, rowId: string) => {
              state.logUpdates.push({ rowId, changes });
              return {
                then: (resolve: (value: unknown) => unknown) =>
                  Promise.resolve().then(() => resolve({ data: null, error: null })),
              };
            },
          }),
        };
      }
      // Snapshot reads add a date window (.or / .gte); every fixture is
      // inside it, so the stub ignores it.
      if (table === "expenses") {
        const order = async () => ({
          data: config.expenses.map(expenseRow),
          error: null,
        });
        return {
          select: () => ({ eq: () => ({ or: () => ({ order }) }) }),
        };
      }
      if (table === "incomes") {
        const order = async () => ({
          data: config.incomes.map(incomeRow),
          error: null,
        });
        return {
          select: () => ({ eq: () => ({ gte: () => ({ order }) }) }),
        };
      }
      if (table === "recurring_bills") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: config.bills.map(billRow),
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "budgets") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: async () => ({
                  data: config.budgets.map(budgetRow),
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      if (table === "financial_settings") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table: ${table}`);
    },
  };

  return {
    supabase: supabase as unknown as SupabaseClient,
    push: async (toUserId, messages) => {
      if (config.pushFailsFor?.[toUserId]) {
        throw new LineApiError("http_error", "LINE push failed (HTTP 403)");
      }
      state.pushes.push({ to: toUserId, text: messages[0] ? flattenPush(messages[0]) : "" });
    },
    now: () => now,
    appUrl: "https://fin.example.com",
    force,
  };
}

function freshState(
  existing: StubConfig["existingLogs"] = []
): StubState {
  return {
    pushes: [],
    log: existing.map((row, index) => ({ id: `log-old-${index}`, ...row })),
    logUpdates: [],
  };
}

// Morning of Oct 3, 2026 — 09:05 Bangkok (02:05 UTC).
const MORNING = new Date("2026-10-03T02:05:00.000Z");
// Evening of Oct 3, 2026 — 20:05 Bangkok (13:05 UTC).
const EVENING = new Date("2026-10-03T13:05:00.000Z");
// Just before 20:00 Bangkok.
const BEFORE_EIGHT = new Date("2026-10-03T12:59:59.000Z");

// October fixtures: today ฿425 (1 entry), month อาหาร ฿4,300 (86% of
// a ฿5,000 budget — warning), เดินทาง ฿11,915 (60% — no warning).
const OCTOBER: StubConfig = {
  expenses: [
    { id: "e1", amount: 425, date: "2026-10-03", category: "อาหาร", status: "confirmed", createdAt: "2026-10-03T01:00:00.000Z" },
    { id: "e2", amount: 3875, date: "2026-10-01", category: "อาหาร", status: "confirmed", createdAt: "2026-10-01T01:00:00.000Z" },
    { id: "e3", amount: 11915, date: "2026-10-02", category: "เดินทาง", status: "confirmed", createdAt: "2026-10-02T01:00:00.000Z" },
    { id: "p1", amount: 185, date: "2026-10-02", category: "อาหาร", status: "pending", createdAt: "2026-10-01T02:00:00.000Z" },
    { id: "p2", amount: 99, date: "2026-10-03", category: "อาหาร", status: "pending", createdAt: "2026-10-03T01:30:00.000Z" },
  ],
  incomes: [{ id: "i1", amount: 45000, date: "2026-10-05" }],
  bills: [
    { id: "b-soon", name: "ค่าไฟ", amount: 800, dueDay: 5, isActive: true },
    { id: "b-far", name: "ค่าเน็ต", amount: 599, dueDay: 28, isActive: true },
    { id: "b-off", name: "เน็ตเก่า", amount: 99, dueDay: 5, isActive: false },
  ],
  budgets: [
    { id: "bud-1", category: "อาหาร", monthStart: "2026-10-01", amount: 5000 },
    { id: "bud-2", category: "เดินทาง", monthStart: "2026-10-01", amount: 20000 },
  ],
};

// ---------- Daily summary ----------

describe("runDailySummary", () => {
  it("pushes the day's numbers once per Bangkok day", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, EVENING);

    const result = await runDailySummary(deps);

    expect(result).toMatchObject({ sent: 1, usersConsidered: 1 });
    expect(state.pushes).toHaveLength(1);
    expect(state.pushes[0].text).toContain("฿425.00");
    expect(state.pushes[0].text).toContain("฿16,215.00");
    expect(state.pushes[0].text).toContain("รอตรวจสอบ");
    expect(state.log[0]).toMatchObject({
      notification_type: "daily_summary",
      period_key: "2026-10-03",
      status: "pending",
    });
  });

  it("is idempotent — a duplicate run never re-sends", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, EVENING);

    await runDailySummary(deps);
    const second = await runDailySummary(deps);

    expect(state.pushes).toHaveLength(1);
    expect(second.skippedDuplicate).toBe(1);
    expect(second.sent).toBe(0);
  });

  it("does nothing before 20:00 Bangkok (timezone gate)", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, BEFORE_EIGHT);

    const result = await runDailySummary(deps);

    expect(result.sent).toBe(0);
    expect(state.pushes).toHaveLength(0);
    expect(state.log).toHaveLength(0);
  });

  it("force bypasses the time gate (manual testing)", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, BEFORE_EIGHT, true);

    const result = await runDailySummary(deps);

    expect(result.sent).toBe(1);
  });

  it("still sends zeros for a user with no data", async () => {
    const state = freshState();
    const deps = makeDeps(
      { expenses: [], incomes: [], bills: [], budgets: [] },
      state,
      EVENING
    );

    const result = await runDailySummary(deps);

    expect(result.sent).toBe(1);
    expect(state.pushes[0].text).toContain("0 รายการ");
  });

  it("records a LINE failure and does not retry the same day", async () => {
    const state = freshState();
    const deps = makeDeps(
      { ...OCTOBER, pushFailsFor: { U1: true } },
      state,
      EVENING
    );

    const first = await runDailySummary(deps);
    const second = await runDailySummary(deps);

    expect(first.failed).toBe(1);
    expect(second.skippedDuplicate).toBe(1);
    expect(state.pushes).toHaveLength(0);
    expect(state.logUpdates).toEqual([
      { rowId: "log-1", changes: { status: "failed", error_code: "http_error" } },
    ]);
  });
});

// ---------- Monthly summary ----------

describe("runMonthlySummary", () => {
  // 09:05 Bangkok on Oct 1 — summarize September.
  const FIRST = new Date("2026-10-01T02:05:00.000Z");
  const SEPTEMBER: StubConfig = {
    expenses: [
      { id: "s1", amount: 8200, date: "2026-09-05", category: "อาหาร", status: "confirmed", createdAt: "2026-09-05T01:00:00.000Z" },
      { id: "s2", amount: 200, date: "2026-09-20", category: "อาหาร", status: "confirmed", createdAt: "2026-09-20T01:00:00.000Z" },
      { id: "s3", amount: 15000, date: "2026-09-12", category: "เดินทาง", status: "confirmed", createdAt: "2026-09-12T01:00:00.000Z" },
    ],
    incomes: [{ id: "si1", amount: 45000, date: "2026-09-05" }],
    bills: [],
    budgets: [],
  };

  it("summarizes the previous month on the 1st, keyed by that month", async () => {
    const state = freshState();
    const deps = makeDeps(SEPTEMBER, state, FIRST);

    const result = await runMonthlySummary(deps);

    expect(result.sent).toBe(1);
    expect(state.pushes[0].text).toContain("สรุปเดือนก.ย. 2569");
    expect(state.pushes[0].text).toContain("+฿45,000.00");
    expect(state.pushes[0].text).toContain("−฿23,400.00");
    expect(state.pushes[0].text).toContain("฿21,600.00");
    expect(state.pushes[0].text).toContain("เดินทาง (฿15,000.00)");
    expect(state.pushes[0].text).toContain("3 รายการ");
    expect(state.log[0]).toMatchObject({
      notification_type: "monthly_summary",
      period_key: "2026-09",
    });
  });

  it("is idempotent for the summarized month", async () => {
    const state = freshState();
    const deps = makeDeps(SEPTEMBER, state, FIRST);

    await runMonthlySummary(deps);
    const second = await runMonthlySummary(deps);

    expect(state.pushes).toHaveLength(1);
    expect(second.sent).toBe(0);
    expect(second.skippedDuplicate).toBe(1);
  });

  it("retries through the 3rd when the 1st was missed, then no-ops", async () => {
    // Oct 3, 09:05 Bangkok — still inside the retry window: the
    // September recap goes out (a missed cron on the 1st self-heals).
    const state = freshState();
    const retryDeps = makeDeps(SEPTEMBER, state, MORNING);
    const retried = await runMonthlySummary(retryDeps);
    expect(retried.sent).toBe(1);
    expect(state.log[0]).toMatchObject({ period_key: "2026-09" });

    // Oct 4, 09:05 Bangkok — past the window: nothing.
    const lateState = freshState();
    const lateDeps = makeDeps(SEPTEMBER, lateState, new Date("2026-10-04T02:05:00.000Z"));
    const late = await runMonthlySummary(lateDeps);
    expect(late.sent).toBe(0);
    expect(lateState.log).toHaveLength(0);
  });

  it("marks a zero-activity month skipped instead of pushing", async () => {
    const state = freshState();
    const deps = makeDeps(
      { expenses: [], incomes: [], bills: [], budgets: [] },
      state,
      FIRST
    );

    const result = await runMonthlySummary(deps);

    expect(result.sent).toBe(0);
    expect(state.pushes).toHaveLength(0);
    expect(state.logUpdates).toEqual([
      { rowId: "log-1", changes: { status: "skipped" } },
    ]);
  });
});

// ---------- Bill reminder ----------

describe("runBillReminder", () => {
  it("pushes one reminder per bill due within 3 days, keyed by due cycle", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, MORNING);

    const result = await runBillReminder(deps);

    expect(result.sent).toBe(1); // only ค่าไฟ (Oct 5); เน็ตเก่า inactive
    expect(state.pushes[0].text).toContain("ค่าไฟ");
    expect(state.pushes[0].text).toContain("เหลืออีก 2 วัน");
    expect(state.log[0]).toMatchObject({
      notification_type: "bill_reminder",
      period_key: "b-soon:2026-10-05",
    });
  });

  it("does not remind twice for the same due cycle", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, MORNING);

    await runBillReminder(deps);
    const second = await runBillReminder(deps);

    expect(state.pushes).toHaveLength(1);
    expect(second.skippedDuplicate).toBe(1);
  });

  it("sends nothing when no bill is due soon", async () => {
    const state = freshState();
    const deps = makeDeps(
      {
        ...OCTOBER,
        bills: [{ id: "b-far", name: "ค่าเน็ต", amount: 599, dueDay: 28, isActive: true }],
      },
      state,
      MORNING
    );

    const result = await runBillReminder(deps);

    expect(result.sent).toBe(0);
    expect(state.log).toHaveLength(0);
  });
});

// ---------- Budget warning ----------

describe("runBudgetWarning", () => {
  it("warns once per category at ≥80%, with the over state past 100%", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, MORNING);

    const result = await runBudgetWarning(deps);

    // อาหาร 4300/5000 = 86% → warn; เดินทาง 11915/20000 = 60% → not.
    expect(result.sent).toBe(1);
    expect(state.pushes[0].text).toContain("งบประมาณหมวด อาหาร");
    expect(state.pushes[0].text).toContain("86%");
    expect(state.pushes[0].text).toContain("งบใกล้เต็ม");
    expect(state.log[0]).toMatchObject({
      notification_type: "budget_warning",
      period_key: "2026-10:อาหาร",
    });
  });

  it("reports the overrun when the budget is exceeded", async () => {
    const state = freshState();
    const deps = makeDeps(
      {
        ...OCTOBER,
        budgets: [
          { id: "bud-1", category: "อาหาร", monthStart: "2026-10-01", amount: 4000 },
        ],
      },
      state,
      MORNING
    );

    const result = await runBudgetWarning(deps);

    expect(result.sent).toBe(1); // 4300/4000 = 107%
    expect(state.pushes[0].text).toContain("฿300.00");
    expect(state.pushes[0].text).toContain("เกินงบประมาณ");
  });

  it("warns again when a category already warned at 80% goes over budget", async () => {
    const state = freshState();
    await runBudgetWarning(makeDeps(OCTOBER, state, MORNING)); // 4300/5000 = 86%

    const overBudget = {
      ...OCTOBER,
      budgets: [{ id: "bud-1", category: "อาหาร", monthStart: "2026-10-01", amount: 4000 }],
    };
    const second = await runBudgetWarning(makeDeps(overBudget, state, MORNING));
    const third = await runBudgetWarning(makeDeps(overBudget, state, MORNING));

    expect(second.sent).toBe(1); // 4300/4000 = 107%
    expect(state.pushes[1].text).toContain("เกินงบประมาณ");
    expect(state.log[1]).toMatchObject({ period_key: "2026-10:อาหาร:over" });
    expect(third.sent).toBe(0); // the over alert is sent once too
  });

  it("is idempotent per category per month", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, MORNING);

    await runBudgetWarning(deps);
    const second = await runBudgetWarning(deps);

    expect(state.pushes).toHaveLength(1);
    expect(second.skippedDuplicate).toBe(1);
  });

  it("sends nothing when every budget sits below the threshold", async () => {
    const state = freshState();
    const deps = makeDeps(
      {
        ...OCTOBER,
        budgets: [
          { id: "bud-2", category: "เดินทาง", monthStart: "2026-10-01", amount: 20000 },
        ],
      },
      state,
      MORNING
    );

    const result = await runBudgetWarning(deps);

    expect(result.sent).toBe(0);
    expect(state.log).toHaveLength(0);
  });
});

// ---------- Pending receipt reminder ----------

describe("runPendingReceiptReminder", () => {
  it("reminds once per day about receipts older than 24h — count only", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, MORNING);

    const result = await runPendingReceiptReminder(deps);

    // Only p1 (created Oct 1 02:00Z) is stale; p2 is 35 minutes old.
    expect(result.sent).toBe(1);
    expect(state.pushes[0].text).toContain("1 รายการ");
    expect(state.pushes[0].text).toContain("24 ชั่วโมง");
    expect(state.log[0]).toMatchObject({
      notification_type: "pending_receipt_reminder",
      period_key: "2026-10-03",
    });
  });

  it("is idempotent within the day", async () => {
    const state = freshState();
    const deps = makeDeps(OCTOBER, state, MORNING);

    await runPendingReceiptReminder(deps);
    const second = await runPendingReceiptReminder(deps);

    expect(state.pushes).toHaveLength(1);
    expect(second.skippedDuplicate).toBe(1);
  });

  it("sends nothing without stale receipts", async () => {
    const state = freshState();
    const deps = makeDeps(
      {
        ...OCTOBER,
        expenses: OCTOBER.expenses.filter((e) => e.status !== "pending"),
      },
      state,
      MORNING
    );

    const result = await runPendingReceiptReminder(deps);

    expect(result.sent).toBe(0);
    expect(state.log).toHaveLength(0);
  });
});
