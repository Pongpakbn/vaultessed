// Unit tests for the shared finance snapshot — the one implementation
// behind both the dashboard page and the LINE summary. Stubbed
// Supabase client, no network.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import { loadFinanceSnapshot } from "./dashboard-core";

// ---------- Supabase stub ----------

type TableData = Record<string, Record<string, unknown>[]>;

type Calls = { filters: { table: string; column: string; value: unknown }[] };

function makeSupabaseStub(
  tables: TableData,
  calls: Calls = { filters: [] }
): SupabaseClient {
  const stub = {
    from(table: string) {
      const rows = tables[table] ?? [];
      let filtered = rows;
      const result = async () => ({ data: filtered, error: null });
      // One builder shape serves every chain: lists end in .order(),
      // the single-row settings fetch ends in .maybeSingle().
      const query: {
        eq: (column: string, value: unknown) => typeof query;
        order: () => Promise<{ data: unknown; error: unknown }>;
        maybeSingle: () => Promise<{ data: unknown; error: unknown }>;
      } = {
        eq: (column, value) => {
          calls.filters.push({ table, column, value });
          filtered = rows.filter((r) => r[column] === value);
          return query;
        },
        order: result,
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
        source: "line_text", status: "confirmed", note: null,
        ai_confidence: null, created_at: "2026-10-02T10:00:00.000Z",
        updated_at: "2026-10-02T10:00:00.000Z",
      },
      {
        id: "e2", user_id: USER_ID, amount: "500.00", merchant_name: null,
        expense_date: "2026-10-03", category: "บิล", payment_method: null,
        source: "line_receipt", status: "pending", note: "สร้างจากสลิป รอการยืนยัน",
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
        due_day: 28, category: "บิล", is_active: true,
        created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "b2", user_id: USER_ID, name: "เน็ตเก่า", amount: "599",
        due_day: 5, category: "บิล", is_active: false,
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
    const calls: Calls = { filters: [] };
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
    const calls: Calls = { filters: [] };
    const supabase = makeSupabaseStub(tables(), calls);

    await loadFinanceSnapshot(supabase, null, "2026-10-01", NOW);

    expect(calls.filters).toHaveLength(0);
  });

  it("computes upcoming bills (active only) and safe-to-spend", async () => {
    const supabase = makeSupabaseStub(tables());

    const snap = await loadFinanceSnapshot(
      supabase, USER_ID, "2026-10-01", NOW
    );

    expect(snap.upcomingBills.map((b) => b.name)).toEqual(["ค่าไฟ"]);
    expect(snap.upcomingBills[0].nextDueDate).toBe("2026-10-28");
    expect(snap.safeToSpend).not.toBeNull();
    // No balance_as_of in the fixture → updated_at (1 Jan) stands in, so
    // every later transaction adjusts the stated 10000:
    //   − 120 − 80 (confirmed) + 45000 + 3000 (incomes) = live 57800
    //   + 45000 (income ahead) − 800 (bill in window) − 2000 (buffer)
    expect(snap.safeToSpend?.liveBalance).toBe(57800);
    expect(snap.safeToSpend?.safeToSpend).toBe(100000);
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
  });

  it("rejects a malformed monthStart", async () => {
    const supabase = makeSupabaseStub(tables());
    await expect(
      loadFinanceSnapshot(supabase, USER_ID, "oktober", NOW)
    ).rejects.toThrow(/YYYY-MM/);
  });
});
