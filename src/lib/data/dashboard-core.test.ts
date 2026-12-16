// Unit tests for the shared finance snapshot — the one implementation
// behind the dashboard page. Stubbed
// Supabase client, no network.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { loadFinanceSnapshot, summarizeMonth } from "./dashboard-core";
import type { Expense, Income } from "../../types/finance";

// ---------- Supabase stub ----------

type TableData = Record<string, Record<string, unknown>[]>;

type Calls = {
  filters: { table: string; column: string; value: unknown }[];
  /** Date-window filters: "gte <column> <value>" or "or <expression>". */
  windows: { table: string; filter: string }[];
};

function makeSupabaseStub(
  tables: TableData,
  calls: Calls = { filters: [], windows: [] }
): SupabaseClient {
  const stub = {
    from(table: string) {
      const rows = tables[table] ?? [];
      let filtered = rows;
      // One builder shape serves every chain: lists end in .order(),
      // the single-row settings fetch ends in .maybeSingle().
      // Supports the two shapes the snapshot sends: "col.gte.value" and
      // "col.eq.value", comma-joined for .or().
      const matches = (row: Record<string, unknown>, term: string) => {
        const [column, op, value] = term.split(".");
        return op === "gte" ? String(row[column]) >= value : String(row[column]) === value;
      };
      const query: {
        eq: (column: string, value: unknown) => typeof query;
        gte: (column: string, value: string) => typeof query;
        or: (expression: string) => typeof query;
        in: (column: string, values: unknown[]) => typeof query;
        /** Lets `await query` end a chain with no .order()/.range(), as the analysis lookup by id does. */
        then: (resolve: (result: { data: unknown; error: unknown }) => void) => void;
        order: () => typeof query;
        range: (from: number, to: number) => Promise<{ data: unknown; error: unknown }>;
        maybeSingle: () => Promise<{ data: unknown; error: unknown }>;
      } = {
        eq: (column, value) => {
          calls.filters.push({ table, column, value });
          filtered = filtered.filter((r) => r[column] === value);
          return query;
        },
        gte: (column, value) => {
          calls.windows.push({ table, filter: `gte ${column} ${value}` });
          filtered = filtered.filter((r) => matches(r, `${column}.gte.${value}`));
          return query;
        },
        or: (expression) => {
          calls.windows.push({ table, filter: `or ${expression}` });
          const terms = expression.split(",");
          filtered = filtered.filter((r) => terms.some((t) => matches(r, t)));
          return query;
        },
        in: (column, values) => {
          filtered = filtered.filter((r) => values.includes(r[column]));
          return query;
        },
        then: (resolve) => resolve({ data: filtered, error: null }),
        order: () => query,
        range: async (from, to) => ({ data: filtered.slice(from, to + 1), error: null }),
        maybeSingle: async () => ({
          data: filtered[0] ?? null,
          error: null,
        }),
      };
      return { select: () => query };
    },
  };
  return stub as unknown as SupabaseClient;
}

const USER_ID = "11111111-1111-1111-1111-111111111111";

function tables(): TableData {
  return {
    expenses: [
      {
        id: "e1", user_id: USER_ID, amount: "120.00", merchant_name: "ร้านกาแฟ",
        expense_date: "2026-10-02", category: "อาหาร", payment_method: null,
        source: "chat_text", status: "confirmed", note: null,
        ai_confidence: null, created_at: "2026-10-02T10:00:00.000Z",
        updated_at: "2026-10-02T10:00:00.000Z",
      },
      {
        id: "e2", user_id: USER_ID, amount: "500.00", merchant_name: null,
        expense_date: "2026-10-03", category: "สาธารณูปโภค", payment_method: null,
        source: "chat_receipt", status: "pending", note: "สร้างจากสลิป รอการยืนยัน",
        ai_confidence: "0.900", created_at: "2026-10-03T10:00:00.000Z",
        updated_at: "2026-10-03T10:00:00.000Z",
      },
      {
        id: "e3", user_id: USER_ID, amount: "999.00", merchant_name: null,
        expense_date: "2026-10-03", category: "ช้อปปิ้ง", payment_method: null,
        source: "web", status: "cancelled", note: null,
        ai_confidence: null, created_at: "2026-10-03T11:00:00.000Z",
        updated_at: "2026-10-03T11:00:00.000Z",
      },
      {
        id: "e4", user_id: USER_ID, amount: "80.00", merchant_name: null,
        expense_date: "2026-09-15", category: "อาหาร", payment_method: null,
        source: "web", status: "confirmed", note: null,
        ai_confidence: null, created_at: "2026-09-15T10:00:00.000Z",
        updated_at: "2026-09-15T10:00:00.000Z",
      },
    ],
    incomes: [
      {
        id: "i1", user_id: USER_ID, amount: "45000", income_date: "2026-10-01",
        income_type: "เงินเดือน", source: "web", note: null,
        created_at: "2026-10-01T10:00:00.000Z",
        updated_at: "2026-10-01T10:00:00.000Z",
      },
      {
        id: "i2", user_id: USER_ID, amount: "3000", income_date: "2026-09-20",
        income_type: "ฟรีแลนซ์", source: "web", note: null,
        created_at: "2026-09-20T10:00:00.000Z",
        updated_at: "2026-09-20T10:00:00.000Z",
      },
    ],
    recurring_bills: [
      {
        id: "b1", user_id: USER_ID, name: "ค่าไฟ", amount: "800",
        due_day: 28, category: "สาธารณูปโภค", is_active: true,
        created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "b2", user_id: USER_ID, name: "เน็ตเก่า", amount: "599",
        due_day: 5, category: "สาธารณูปโภค", is_active: false,
        created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z",
      },
    ],
    financial_settings: [
      {
        id: "f1", user_id: USER_ID, current_balance: "10000",
        safety_buffer: "2000", next_income_date: "2026-11-01",
        next_income_amount: "45000",
        created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z",
      },
    ],
  };
}

const NOW = new Date("2026-10-03T03:00:00.000Z"); // 10:00 Bangkok

describe("loadFinanceSnapshot", () => {
  it("computes the month metrics with the dashboard's status rules", async () => {
    const supabase = makeSupabaseStub(tables());

    const snap = await loadFinanceSnapshot(
      supabase, USER_ID, "2026-10-01", NOW
    );

    expect(snap.monthlyIncome).toBe(45000); // October only
    expect(snap.monthlyExpense).toBe(120); // confirmed only — pending/cancelled/Sept excluded
    expect(snap.monthlyBalance).toBe(44880);
    expect(snap.categoryExpense).toEqual([{ category: "อาหาร", total: 120 }]);
    expect(snap.pendingExpenses.map((e) => e.id)).toEqual(["e2"]);
  });

  it("filters every table by user_id when a service-side caller passes one", async () => {
    const calls: Calls = { filters: [], windows: [] };
    const supabase = makeSupabaseStub(tables(), calls);

    await loadFinanceSnapshot(supabase, USER_ID, "2026-10-01", NOW);

    for (const table of [
      "expenses",
      "incomes",
      "recurring_bills",
      "financial_settings",
    ]) {
      expect(calls.filters).toContainEqual({
        table,
        column: "user_id",
        value: USER_ID,
      });
    }
  });

  it("never sends a user_id filter for the RLS-scoped browser path", async () => {
    const calls: Calls = { filters: [], windows: [] };
    const supabase = makeSupabaseStub(tables(), calls);

    await loadFinanceSnapshot(supabase, null, "2026-10-01", NOW);

    expect(calls.filters).toHaveLength(0);
  });

  it("reads 12 months of history plus pending rows of any date", async () => {
    const data = tables();
    data.expenses.push(
      { ...data.expenses[0], id: "old-confirmed", expense_date: "2025-10-31" },
      { ...data.expenses[1], id: "old-pending", expense_date: "2024-05-01" }
    );
    data.incomes.push({ ...data.incomes[0], id: "old-income", income_date: "2025-10-31" });
    const calls: Calls = { filters: [], windows: [] };
    const supabase = makeSupabaseStub(data, calls);

    const snap = await loadFinanceSnapshot(supabase, USER_ID, "2026-10-01", NOW);

    expect([...new Map(calls.windows.map(w => [w.table + w.filter, w])).values()]).toEqual([
      { table: "expenses", filter: "or expense_date.gte.2025-11-01,status.eq.pending" },
      { table: "incomes", filter: "gte income_date 2025-11-01" },
    ]);
    expect(snap.expenses.map((e) => e.id)).not.toContain("old-confirmed");
    expect(snap.incomes.map((i) => i.id)).not.toContain("old-income");
    expect(snap.pendingExpenses.map((e) => e.id)).toContain("old-pending");
  });

  it("reaches back to the stated balance day so live balance stays exact", async () => {
    const data = tables();
    data.financial_settings[0].balance_as_of = "2025-03-10T05:00:00.000Z";
    data.expenses.push({
      ...data.expenses[0], id: "after-statement", expense_date: "2025-04-01",
      amount: "300.00", created_at: "2025-04-01T10:00:00.000Z",
    });
    const calls: Calls = { filters: [], windows: [] };
    const supabase = makeSupabaseStub(data, calls);

    const snap = await loadFinanceSnapshot(supabase, USER_ID, "2026-10-01", NOW);

    expect(calls.windows[0].filter).toBe("or expense_date.gte.2025-03-10,status.eq.pending");
    // 10000 − 120 − 80 − 300 + 45000 + 3000
    expect(snap.safeToSpend?.liveBalance).toBe(57500);
  });

  it("computes upcoming bills (active only) and safe-to-spend", async () => {
    const supabase = makeSupabaseStub(tables());

    const snap = await loadFinanceSnapshot(
      supabase, USER_ID, "2026-10-01", NOW
    );

    expect(snap.upcomingBills.map((b) => b.name)).toEqual(["ค่าไฟ"]);
    // Created 1 Jan, never marked paid: 28 Sep (5 days back) is overdue.
    expect(snap.upcomingBills[0].nextDueDate).toBe("2026-01-28");
    expect(snap.upcomingBills[0].daysUntil).toBe(-248);
    expect(snap.safeToSpend).not.toBeNull();
    // No balance_as_of in the fixture → updated_at (1 Jan) stands in, so
    // every later transaction adjusts the stated 10000:
    //   − 120 − 80 (confirmed) + 45000 + 3000 (incomes) = live 57800
    //   + 45000 (income ahead) − 800 (bill in window) − 2000 (buffer)
    expect(snap.safeToSpend?.liveBalance).toBe(57800);
    expect(snap.safeToSpend?.safeToSpend).toBe(47800);
  });

  it("reserves finite installment terms until linked, without counting their Statement expense twice", async () => {
    const data = tables();
    const baseline = await loadFinanceSnapshot(makeSupabaseStub(data), USER_ID, "2026-10-01", NOW);
    data.installment_plans = [{ id: "plan", user_id: USER_ID, name: "SPayLater", is_active: true, terms: [{ dueDate: "2026-10-05", amount: 120 }, { dueDate: "2026-11-05", amount: 500 }] }];
    const reserved = await loadFinanceSnapshot(makeSupabaseStub(data), USER_ID, "2026-10-01", NOW);
    expect(reserved.safeToSpend!.safeToSpend).toBe(baseline.safeToSpend!.safeToSpend - 120);
    data.installment_payments = [{ id: "payment", user_id: USER_ID, plan_id: "plan", due_date: "2026-10-05", expense_id: "e1" }];
    const paid = await loadFinanceSnapshot(makeSupabaseStub(data), USER_ID, "2026-10-01", NOW);
    expect(paid.safeToSpend!.safeToSpend).toBe(baseline.safeToSpend!.safeToSpend);
    expect(paid.monthlyExpense).toBe(baseline.monthlyExpense);
    expect(paid.safeToSpend!.liveBalance).toBe(baseline.safeToSpend!.liveBalance);
    expect(paid.installmentDues!.map(term => term.dueDate)).toEqual(["2026-11-05"]);
  });

  it("returns null safe-to-spend when settings are not set up (empty state, no fake numbers)", async () => {
    const data = tables();
    data.financial_settings = [];
    const supabase = makeSupabaseStub(data);

    const snap = await loadFinanceSnapshot(
      supabase, USER_ID, "2026-10-01", NOW
    );

    expect(snap.financialSettings).toBeNull();
    expect(snap.safeToSpend).toBeNull();
    expect(snap.monthlyIncome).toBe(45000);
  });

  it("reports zero totals for an empty month without inventing numbers", async () => {
    const supabase = makeSupabaseStub({
      expenses: [], incomes: [], recurring_bills: [], financial_settings: [],
    });

    const snap = await loadFinanceSnapshot(
      supabase, USER_ID, "2026-10-01", NOW
    );

    expect(snap.monthlyIncome).toBe(0);
    expect(snap.monthlyExpense).toBe(0);
    expect(snap.monthlyBalance).toBe(0);
    expect(snap.pendingExpenses).toEqual([]);
    expect(snap.categoryExpense).toEqual([]);
    expect(snap.incomeFlow).toEqual({ entryCount: 0, previousTotal: 0, changeRatio: null });
    expect(snap.expenseFlow).toEqual({ entryCount: 0, previousTotal: 0, changeRatio: null });
  });

  it("counts the month's entries and compares each total with the month before", async () => {
    const supabase = makeSupabaseStub(tables());

    const snap = await loadFinanceSnapshot(supabase, USER_ID, "2026-10-01", NOW);

    // October: income 45000 (1 row) vs September 3000.
    expect(snap.incomeFlow).toEqual({ entryCount: 1, previousTotal: 3000, changeRatio: 14 });
    // October confirmed: 120 (1 row; pending e2 and cancelled e3 excluded) vs September 80.
    expect(snap.expenseFlow).toEqual({ entryCount: 1, previousTotal: 80, changeRatio: 0.5 });
  });

  it("reads the month before the oldest selectable month so its comparison is real", async () => {
    const data = tables();
    data.expenses.push({
      ...data.expenses[0], id: "before-window", expense_date: "2025-10-20",
      amount: "200.00", created_at: "2025-10-20T10:00:00.000Z",
    });
    data.expenses.push({
      ...data.expenses[0], id: "oldest-month", expense_date: "2025-11-05",
      amount: "100.00", created_at: "2025-11-05T10:00:00.000Z",
    });
    data.financial_settings = [];
    const supabase = makeSupabaseStub(data);

    const snap = await loadFinanceSnapshot(supabase, USER_ID, "2025-11-01", NOW);

    expect(snap.monthlyExpense).toBe(100);
    expect(snap.expenseFlow).toEqual({ entryCount: 1, previousTotal: 200, changeRatio: -0.5 });
  });

  it("rejects a malformed monthStart", async () => {
    const supabase = makeSupabaseStub(tables());
    await expect(
      loadFinanceSnapshot(supabase, USER_ID, "oktober", NOW)
    ).rejects.toThrow(/YYYY-MM/);
  });
});

describe("summarizeMonth", () => {
  const expense = (expenseDate: string, amount: number): Expense => ({
    id: expenseDate, userId: USER_ID, amount, merchantName: null, expenseDate,
    category: "อาหาร", paymentMethod: null, source: "web", status: "confirmed",
    note: null, createdAt: `${expenseDate}T00:00:00.000Z`,
  });
  const income = (incomeDate: string, amount: number): Income => ({
    id: incomeDate, userId: USER_ID, amount, incomeDate, incomeType: "เงินเดือน",
    source: "web", note: null, createdAt: `${incomeDate}T00:00:00.000Z`,
  });

  it("compares January with December of the year before", () => {
    const summary = summarizeMonth(
      [expense("2025-12-31", 400), expense("2026-01-02", 100), expense("2026-01-20", 200)],
      [income("2025-12-25", 1000), income("2026-01-25", 1000)],
      "2026-01-01"
    );

    expect(summary.expenseFlow).toEqual({ entryCount: 2, previousTotal: 400, changeRatio: -0.25 });
    expect(summary.incomeFlow).toEqual({ entryCount: 1, previousTotal: 1000, changeRatio: 0 });
  });
});
