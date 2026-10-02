// Scheduled LINE notifications — the bills-due digest and the
// pending-receipt reminder. One run scans every LINKED account
// (profiles.line_user_id) and pushes at most ONE digest per user per
// kind per day:
//
//   • per-user switches: line_notification_prefs (missing row = on),
//   • idempotency: a row in line_notification_log with a unique
//     (user_id, dedup_key) — the insert IS the send reservation, so a
//     redelivered/double-run cron can never notify twice,
//   • a failed push (blocked user, LINE error) is recorded as
//     status='failed' and NOT retried within the same day — a blocked
//     or unlinking user is never spammed; the next day starts a new
//     dedup key.
//
// Unlinked users simply never appear in the scan list. No financial
// data is ever sent anywhere public — pushes go 1:1 to the user's
// own LINE chat.

import type { SupabaseClient } from "@supabase/supabase-js";

import type { LineTextMessage } from "./messages";
import { billReminderMessage, pendingReminderMessage } from "./messages";
import {
  getLineNotificationPrefs,
  listLinkedLineAccounts,
} from "@/services/line-finance-adapter";
import { loadFinanceSnapshot } from "@/lib/data/dashboard-core";
import { todayInBangkok } from "@/lib/dates";
import { isLineApiError } from "./client";

// ---------- Tuning ----------

/** Notify when a bill is due within this many days (inclusive). */
export const BILL_LEAD_DAYS = 3;

/** Remind when a pending receipt has waited at least this long. */
export const PENDING_MIN_AGE_HOURS = 24;

// ---------- Types ----------

export type NotificationDeps = {
  supabase: SupabaseClient;
  /** Push API wrapper (LINE_CLIENT). */
  push: (toUserId: string, messages: LineTextMessage[]) => Promise<void>;
  now: () => Date;
};

export type NotificationRunResult = {
  sent: number;
  skippedDuplicate: number;
  skippedDisabled: number;
  failed: number;
  usersConsidered: number;
};

function emptyResult(): NotificationRunResult {
  return {
    sent: 0,
    skippedDuplicate: 0,
    skippedDisabled: 0,
    failed: 0,
    usersConsidered: 0,
  };
}

function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  console.info(
    JSON.stringify({
      scope: "line_notifications",
      event,
      timestamp: new Date().toISOString(),
      ...fields,
    })
  );
}

// ---------- Idempotency log ----------

/**
 * Reserves the (userId, dedupKey) slot. Returns the inserted row id,
 * or null when the key already exists (already handled — never send).
 */
async function reserveNotificationSlot(
  supabase: SupabaseClient,
  userId: string,
  kind: "bills" | "pending",
  dedupKey: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from("line_notification_log")
    .insert({ user_id: userId, kind, dedup_key: dedupKey, status: "sent" })
    .select("id")
    .single();

  const code = (error as { code?: string } | null)?.code;
  if (code === "23505") return null; // unique violation — already sent
  if (error) throw new Error(`notification log insert failed: ${error.message}`);
  return (data as { id: string }).id;
}

/** Marks a reserved slot as failed (push error) — no same-day retry. */
async function markNotificationFailed(
  supabase: SupabaseClient,
  logRowId: string
): Promise<void> {
  await supabase
    .from("line_notification_log")
    .update({ status: "failed" })
    .eq("id", logRowId);
}

/** Push digest with the reserve-then-send idempotency dance. */
async function pushDigest(
  deps: NotificationDeps,
  userId: string,
  lineUserId: string,
  kind: "bills" | "pending",
  dedupKey: string,
  message: LineTextMessage,
  result: NotificationRunResult
): Promise<void> {
  const logRowId = await reserveNotificationSlot(
    deps.supabase,
    userId,
    kind,
    dedupKey
  );
  if (!logRowId) {
    result.skippedDuplicate += 1;
    return;
  }
  try {
    await deps.push(lineUserId, [message]);
    result.sent += 1;
    logEvent("notification_sent", { kind });
  } catch (error) {
    result.failed += 1;
    const reason = isLineApiError(error) ? error.kind : "unknown";
    logEvent("notification_push_failed", { kind, pushErrorKind: reason });
    await markNotificationFailed(deps.supabase, logRowId).catch(() => {
      // The unique key already guards re-sends; a failed status write
      // only costs observability, never correctness.
    });
  }
}

// ---------- Bills ----------

/**
 * Bills-due digest: one push per user per day when any active bill is
 * due within BILL_LEAD_DAYS (today included).
 */
export async function runBillNotifications(
  deps: NotificationDeps
): Promise<NotificationRunResult> {
  const result = emptyResult();
  const accounts = await listLinkedLineAccounts(deps.supabase);
  result.usersConsidered = accounts.length;
  const today = todayInBangkok(deps.now());

  for (const account of accounts) {
    const prefs = await getLineNotificationPrefs(deps.supabase, account.lineUserId);
    if (!prefs?.billsEnabled) {
      result.skippedDisabled += 1;
      continue;
    }

    const snapshot = await loadFinanceSnapshot(
      deps.supabase,
      account.userId,
      `${today.slice(0, 7)}-01`,
      deps.now()
    );
    const dueSoon = snapshot.upcomingBills.filter(
      (bill) => bill.daysUntil >= 0 && bill.daysUntil <= BILL_LEAD_DAYS
    );
    if (dueSoon.length === 0) continue;

    await pushDigest(
      deps,
      account.userId,
      account.lineUserId,
      "bills",
      `bills:${today}`,
      billReminderMessage(dueSoon),
      result
    );
  }
  return result;
}

// ---------- Pending receipts ----------

/** True when the expense has been pending for >= PENDING_MIN_AGE_HOURS. */
function hasWaitedLongEnough(createdAt: string, now: Date): boolean {
  return now.getTime() - Date.parse(createdAt) >= PENDING_MIN_AGE_HOURS * 3_600_000;
}

/**
 * Pending-receipt reminder: one push per user per day when any
 * pending receipt has waited at least PENDING_MIN_AGE_HOURS.
 */
export async function runPendingReminders(
  deps: NotificationDeps
): Promise<NotificationRunResult> {
  const result = emptyResult();
  const accounts = await listLinkedLineAccounts(deps.supabase);
  result.usersConsidered = accounts.length;
  const today = todayInBangkok(deps.now());

  for (const account of accounts) {
    const prefs = await getLineNotificationPrefs(deps.supabase, account.lineUserId);
    if (!prefs?.pendingEnabled) {
      result.skippedDisabled += 1;
      continue;
    }

    const snapshot = await loadFinanceSnapshot(
      deps.supabase,
      account.userId,
      `${today.slice(0, 7)}-01`,
      deps.now()
    );
    const stale = snapshot.pendingExpenses.filter((expense) =>
      hasWaitedLongEnough(expense.createdAt, deps.now())
    );
    if (stale.length === 0) continue;

    await pushDigest(
      deps,
      account.userId,
      account.lineUserId,
      "pending",
      `pending:${today}`,
      pendingReminderMessage(stale),
      result
    );
  }
  return result;
}
