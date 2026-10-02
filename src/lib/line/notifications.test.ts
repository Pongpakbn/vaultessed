// Scheduled-notification tests — idempotency, prefs, blocked-user
// handling. Stubbed Supabase + fake push, no network.

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  runBillNotifications,
  runPendingReminders,
  type NotificationDeps,
} from "./notifications";
import { LineApiError } from "./client";

// ---------- Stub ----------

type Row = Record<string, unknown>;

type StubConfig = {
  /** Linked accounts (profiles.line_user_id not null). */
  accounts: { userId: string; lineUserId: string }[];
  /** Effective switches per LINE user (missing = enabled). */
  prefs?: Record<string, { bills?: boolean; pending?: boolean }>;
  bills: { id: string; name: string; amount: number; dueDay: number; isActive: boolean }[];
  pendingExpenses: { id: string; amount: number; createdAt: string }[];
  /** Simulate LINE push failures per user. */
  pushFailsFor?: Record<string, boolean>;
};

type LogEntry = { user_id: string; kind: string; dedup_key: string; status: string };

type StubState = {
  pushes: { to: string; text: string }[];
  log: LogEntry[];
  logUpdates: { rowId: string; status: string }[];
};

function makeDeps(config: StubConfig, state: StubState): NotificationDeps {
  const now = new Date("2026-10-26T03:00:00.000Z"); // 10:00 Bangkok, Oct 26

  const supabase = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => {
            const query: Record<string, unknown> = {
              not: () => query,
              eq: (_c: string, lineUserId: string) => ({
                maybeSingle: async () => {
                  const account = config.accounts.find(
                    (a) => a.lineUserId === lineUserId
                  );
                  return {
                    data: account
                      ? { id: account.userId, display_name: "ผู้ใช้" }
                      : null,
                    error: null,
                  };
                },
              }),
              then: (resolve: (value: unknown) => unknown) =>
                Promise.resolve().then(() =>
                  resolve({
                    data: config.accounts.map((a) => ({
                      id: a.userId,
                      line_user_id: a.lineUserId,
                    })),
                    error: null,
                  })
                ),
            };
            return query;
          },
        };
      }
      if (table === "line_notification_prefs") {
        return {
          select: () => ({
            eq: (_c: string, userId: string) => ({
              maybeSingle: async () => {
                const prefs = config.prefs?.[userId];
                if (!prefs) return { data: null, error: null };
                return {
                  data: {
                    bills_enabled: prefs.bills ?? true,
                    pending_enabled: prefs.pending ?? true,
                  },
                  error: null,
                };
              },
            }),
          }),
        };
      }
      if (table === "line_notification_log") {
        return {
          insert: (payload: Row) => {
            const key = `${payload.user_id}|${payload.dedup_key}`;
            const existing = state.log.find(
              (entry) => `${entry.user_id}|${entry.dedup_key}` === key
            );
            const single = async () =>
              existing
                ? { data: null, error: { code: "23505", message: "duplicate" } }
                : (() => {
                    state.log.push(payload as LogEntry);
                    return { data: { id: `log-${state.log.length}` }, error: null };
                  })();
            return { select: () => ({ single }) };
          },
          update: (changes: Row) => ({
            eq: (_c: string, rowId: string) => {
              state.logUpdates.push({ rowId, status: String(changes.status) });
              return { then: (resolve: (value: unknown) => unknown) =>
                Promise.resolve().then(() => resolve({ data: null, error: null })) };
            },
          }),
        };
      }
      if (table === "expenses") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: config.pendingExpenses.map((e) => ({
                  id: e.id,
                  user_id: "any",
                  amount: String(e.amount),
                  merchant_name: null,
                  expense_date: "2026-10-25",
                  category: "อาหาร",
                  payment_method: null,
                  source: "line_receipt",
                  status: "pending",
                  note: null,
                  ai_confidence: null,
                  created_at: e.createdAt,
                  updated_at: e.createdAt,
                })),
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "recurring_bills") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: config.bills.map((b) => ({
                  id: b.id,
                  user_id: "any",
                  name: b.name,
                  amount: String(b.amount),
                  due_day: b.dueDay,
                  category: "บิล",
                  is_active: b.isActive,
                  created_at: "2026-01-01T00:00:00.000Z",
                  updated_at: "2026-01-01T00:00:00.000Z",
                })),
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "incomes" || table === "financial_settings") {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [], error: null }),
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
      state.pushes.push({
        to: toUserId,
        text: (messages[0] as { text: string }).text,
      });
    },
    now: () => now,
  };
}

const USER = { userId: "u-1", lineUserId: "U1" };

function freshState(): StubState {
  return { pushes: [], log: [], logUpdates: [] };
}

// Bills: Oct 26 → due day 27 is within 3 days; day 5 already passed
// (next month, far away); day 26 is today.
const DUE_SOON = { id: "b-soon", name: "ค่าไฟ", amount: 800, dueDay: 27, isActive: true };
const DUE_TODAY = { id: "b-today", name: "ค่าน้ำ", amount: 300, dueDay: 26, isActive: true };
const DUE_FAR = { id: "b-far", name: "ค่าเน็ต", amount: 599, dueDay: 5, isActive: true };
const INACTIVE = { id: "b-off", name: "เน็ตเก่า", amount: 99, dueDay: 27, isActive: false };

describe("runBillNotifications", () => {
  it("pushes one digest when a bill is due within 3 days, and logs the dedup key", async () => {
    const state = freshState();
    const deps = makeDeps(
      { accounts: [USER], bills: [DUE_SOON, DUE_FAR, INACTIVE], pendingExpenses: [] },
      state
    );

    const result = await runBillNotifications(deps);

    expect(result.sent).toBe(1);
    expect(state.pushes).toHaveLength(1);
    expect(state.pushes[0].text).toContain("ค่าไฟ");
    expect(state.pushes[0].text).toContain("อีก 1 วัน");
    expect(state.pushes[0].text).not.toContain("ค่าเน็ต"); // far/inactive excluded
    expect(state.log).toEqual([
      { user_id: "u-1", kind: "bills", dedup_key: "bills:2026-10-26", status: "sent" },
    ]);
  });

  it("skips a second run on the same day (idempotent) without pushing", async () => {
    const state = freshState();
    const deps = makeDeps({ accounts: [USER], bills: [DUE_TODAY], pendingExpenses: [] }, state);

    await runBillNotifications(deps);
    const second = await runBillNotifications(deps);

    expect(state.pushes).toHaveLength(1);
    expect(second.sent).toBe(0);
    expect(second.skippedDuplicate).toBe(1);
  });

  it("never pushes when the user disabled bills notifications", async () => {
    const state = freshState();
    const deps = makeDeps(
      {
        accounts: [USER],
        prefs: { "u-1": { bills: false } },
        bills: [DUE_SOON],
        pendingExpenses: [],
      },
      state
    );

    const result = await runBillNotifications(deps);

    expect(result.skippedDisabled).toBe(1);
    expect(state.pushes).toHaveLength(0);
    expect(state.log).toHaveLength(0);
  });

  it("records a failed push and does not spam a blocked user the same day", async () => {
    const state = freshState();
    const deps = makeDeps(
      {
        accounts: [USER],
        bills: [DUE_SOON],
        pendingExpenses: [],
        pushFailsFor: { U1: true },
      },
      state
    );

    const first = await runBillNotifications(deps);
    const second = await runBillNotifications(deps);

    expect(first.failed).toBe(1);
    expect(second.sent).toBe(0);
    expect(state.pushes).toHaveLength(0);
    expect(state.logUpdates).toEqual([{ rowId: "log-1", status: "failed" }]);
  });

  it("sends nothing when no bill is due soon", async () => {
    const state = freshState();
    const deps = makeDeps({ accounts: [USER], bills: [DUE_FAR], pendingExpenses: [] }, state);

    const result = await runBillNotifications(deps);

    expect(result.sent).toBe(0);
    expect(state.pushes).toHaveLength(0);
    expect(state.log).toHaveLength(0);
  });
});

describe("runPendingReminders", () => {
  const OLD_PENDING = {
    id: "e-old",
    amount: 185,
    createdAt: "2026-10-24T10:00:00.000Z", // ~41h before NOW — stale
  };
  const FRESH_PENDING = {
    id: "e-new",
    amount: 99,
    createdAt: "2026-10-26T02:00:00.000Z", // 1h before NOW — too fresh
  };

  it("reminds about stale pending receipts only", async () => {
    const state = freshState();
    const deps = makeDeps(
      { accounts: [USER], bills: [], pendingExpenses: [OLD_PENDING, FRESH_PENDING] },
      state
    );

    const result = await runPendingReminders(deps);

    expect(result.sent).toBe(1);
    expect(state.pushes[0].text).toContain("185.00");
    expect(state.pushes[0].text).not.toContain("99.00");
  });

  it("is idempotent within the day", async () => {
    const state = freshState();
    const deps = makeDeps({ accounts: [USER], bills: [], pendingExpenses: [OLD_PENDING] }, state);

    await runPendingReminders(deps);
    const second = await runPendingReminders(deps);

    expect(state.pushes).toHaveLength(1);
    expect(second.skippedDuplicate).toBe(1);
  });

  it("respects the pending switch", async () => {
    const state = freshState();
    const deps = makeDeps(
      {
        accounts: [USER],
        prefs: { "u-1": { pending: false } },
        bills: [],
        pendingExpenses: [OLD_PENDING],
      },
      state
    );

    const result = await runPendingReminders(deps);

    expect(result.skippedDisabled).toBe(1);
    expect(state.pushes).toHaveLength(0);
  });

  it("sends nothing with no pending receipts", async () => {
    const state = freshState();
    const deps = makeDeps({ accounts: [USER], bills: [], pendingExpenses: [] }, state);

    const result = await runPendingReminders(deps);

    expect(result.sent).toBe(0);
    expect(state.log).toHaveLength(0);
  });
});
