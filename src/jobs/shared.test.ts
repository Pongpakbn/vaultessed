// Shared job-runner tests — the reserve→push→record idempotency
// dance, with a stubbed Supabase client and a fake push (no network).

import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";

import {
  emptyJobResult,
  listEligibleAccounts,
  sendNotification,
  type NotificationJobDeps,
} from "./shared";
import { LineApiError } from "@/lib/line/client";
import { genericErrorMessage } from "@/lib/line/messages";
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


// ---------- Supabase stub ----------

type LogRow = {
  id: string;
  user_id: string;
  notification_type: string;
  period_key: string;
  status: string;
  error_code?: string | null;
  sent_at?: string | null;
};

type StubConfig = {
  /** Force every log insert to fail with a non-duplicate error. */
  logInsertBroken?: boolean;
  /** Linked accounts with the toggle on (profiles query result). */
  eligible?: { id: string; line_user_id: string }[];
  /** LINE user ids whose push must fail. */
  pushFailsFor?: Record<string, boolean>;
};

type StubState = {
  pushes: { to: string; text: string }[];
  log: LogRow[];
  logUpdates: { rowId: string; changes: Record<string, unknown> }[];
  /** The eq() filter the eligible-accounts query ended with. */
  eligibleFilter: { column: string; value: unknown } | null;
};

function makeDeps(config: StubConfig, state: StubState): NotificationJobDeps {
  const now = new Date("2026-10-03T13:00:00.000Z"); // 20:00 Bangkok

  const supabase = {
    from(table: string) {
      if (table === "profiles") {
        return {
          select: () => {
            const builder: Record<string, unknown> = {
              not: () => builder,
              eq: (column: string, value: unknown) => {
                state.eligibleFilter = { column, value };
                return {
                  then: (resolve: (value: unknown) => unknown) =>
                    Promise.resolve().then(() =>
                      resolve({ data: config.eligible ?? [], error: null })
                    ),
                };
              },
            };
            return builder;
          },
        };
      }
      if (table === "notification_logs") {
        return {
          insert: (payload: Record<string, unknown>) => {
            const single = async () => {
              if (config.logInsertBroken) {
                return {
                  data: null,
                  error: Object.assign(new Error("db down"), {
                    code: "XX000",
                  }),
                };
              }
              const dup = state.log.some(
                (row) =>
                  row.user_id === payload.user_id &&
                  row.notification_type === payload.notification_type &&
                  row.period_key === payload.period_key
              );
              if (dup) {
                return {
                  data: null,
                  error: Object.assign(
                    new Error("duplicate key value violates unique constraint"),
                    { code: "23505" }
                  ),
                };
              }
              const row: LogRow = {
                id: `log-${state.log.length + 1}`,
                user_id: String(payload.user_id),
                notification_type: String(payload.notification_type),
                period_key: String(payload.period_key),
                status: String(payload.status ?? "pending"),
                error_code: null,
                sent_at: null,
              };
              state.log.push(row);
              return { data: { id: row.id }, error: null };
            };
            return { select: () => ({ single }) };
          },
          update: (changes: Record<string, unknown>) => ({
            eq: (_column: string, rowId: string) => {
              state.logUpdates.push({ rowId, changes });
              return {
                then: (resolve: (value: unknown) => unknown) =>
                  Promise.resolve().then(() => resolve({ data: null, error: null })),
              };
            },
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
  };
}

function freshState(): StubState {
  return { pushes: [], log: [], logUpdates: [], eligibleFilter: null };
}

const MESSAGE = genericErrorMessage();

// ---------- listEligibleAccounts ----------

describe("listEligibleAccounts", () => {
  it("queries profiles filtered to the toggle column being true", async () => {
    const state = freshState();
    const deps = makeDeps(
      { eligible: [{ id: "u-1", line_user_id: "U1" }] },
      state
    );

    const accounts = await listEligibleAccounts(deps.supabase, "daily_summary");

    expect(accounts).toEqual([{ userId: "u-1", lineUserId: "U1" }]);
    expect(state.eligibleFilter).toEqual({
      column: "notification_settings.daily_summary_enabled",
      value: true,
    });
  });

  it("returns an empty worklist when nobody qualifies", async () => {
    const state = freshState();
    const deps = makeDeps({}, state);

    const accounts = await listEligibleAccounts(
      deps.supabase,
      "pending_receipt_reminder"
    );

    expect(accounts).toEqual([]);
    expect(state.eligibleFilter).toEqual({
      column: "notification_settings.pending_receipt_reminder_enabled",
      value: true,
    });
  });
});

// ---------- sendNotification (reserve → push → record) ----------

describe("sendNotification", () => {
  it("inserts a pending log, pushes, then records sent + sent_at", async () => {
    const state = freshState();
    const deps = makeDeps({}, state);
    const result = emptyJobResult();

    const outcome = await sendNotification(
      deps,
      {
        userId: "u-1",
        lineUserId: "U1",
        type: "daily_summary",
        periodKey: "2026-10-03",
        message: MESSAGE,
      },
      result
    );

    expect(outcome).toBe("sent");
    expect(result).toMatchObject({ sent: 1, failed: 0, skippedDuplicate: 0 });
    expect(state.pushes).toHaveLength(1);
    expect(state.log[0]).toMatchObject({
      user_id: "u-1",
      notification_type: "daily_summary",
      period_key: "2026-10-03",
      status: "pending",
    });
    expect(state.logUpdates).toEqual([
      {
        rowId: "log-1",
        changes: { status: "sent", sent_at: deps.now().toISOString() },
      },
    ]);
  });

  it("treats a duplicate reservation as skip — never re-sends", async () => {
    const state = freshState();
    const deps = makeDeps({}, state);
    // A previous run already owns the (user, type, period) slot.
    state.log.push({
      id: "log-0",
      user_id: "u-1",
      notification_type: "daily_summary",
      period_key: "2026-10-03",
      status: "sent",
    });
    const result = emptyJobResult();

    const outcome = await sendNotification(
      deps,
      {
        userId: "u-1",
        lineUserId: "U1",
        type: "daily_summary",
        periodKey: "2026-10-03",
        message: MESSAGE,
      },
      result
    );

    expect(outcome).toBe("duplicate");
    expect(result.skippedDuplicate).toBe(1);
    expect(state.pushes).toHaveLength(0);
    expect(state.logUpdates).toHaveLength(0);
  });

  it("records a failed push with error_code and does not retry in-period", async () => {
    const state = freshState();
    const deps = makeDeps({ pushFailsFor: { U1: true } }, state);

    const first = emptyJobResult();
    const outcome = await sendNotification(
      deps,
      {
        userId: "u-1",
        lineUserId: "U1",
        type: "bill_reminder",
        periodKey: "b-1:2026-10-06",
        message: MESSAGE,
      },
      first
    );
    // Same period again → the failed slot still blocks a re-send.
    const second = emptyJobResult();
    const retry = await sendNotification(
      deps,
      {
        userId: "u-1",
        lineUserId: "U1",
        type: "bill_reminder",
        periodKey: "b-1:2026-10-06",
        message: MESSAGE,
      },
      second
    );

    expect(outcome).toBe("failed");
    expect(first.failed).toBe(1);
    expect(retry).toBe("duplicate");
    expect(second.skippedDuplicate).toBe(1);
    expect(state.pushes).toHaveLength(0);
    expect(state.logUpdates).toEqual([
      {
        rowId: "log-1",
        changes: { status: "failed", error_code: "http_error" },
      },
    ]);
  });

  it("counts a broken log insert as failed without pushing", async () => {
    const state = freshState();
    const deps = makeDeps({ logInsertBroken: true }, state);
    const result = emptyJobResult();

    const outcome = await sendNotification(
      deps,
      {
        userId: "u-1",
        lineUserId: "U1",
        type: "budget_warning",
        periodKey: "2026-10:อาหาร",
        message: MESSAGE,
      },
      result
    );

    expect(outcome).toBe("failed");
    expect(result.failed).toBe(1);
    expect(state.pushes).toHaveLength(0);
  });
});
