// Shared machinery for the five scheduled notification jobs
// (src/jobs/*-summary|-reminder|-warning.ts). One job run scans the
// users who (a) turned that notification ON in notification_settings
// and (b) have a linked LINE account (profiles.line_user_id) — one
// PostgREST query — then sends through this module's runner.
//
// Idempotency contract (identical to the old LINE digest jobs, now on
// the notification_logs table):
//   • the runner INSERTS a notification_logs row with status
//     'pending' BEFORE pushing — the UNIQUE (user_id, notification_
//     type, period_key) makes that insert the send reservation,
//   • a unique violation (23505) = somebody already owns the slot →
//     skip silently (never notify twice),
//   • a failed push is recorded status='failed' + error_code and is
//     NOT retried within the same period — a blocked user is never
//     spammed; the next period starts a fresh key.
//
// Jobs never re-implement finance math: every number comes from
// dashboard-core / finance-calc, exactly what the web dashboard shows.
//
// No secrets are logged — events carry ids, kinds and durations only.

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  loadFinanceSnapshot,
  type FinanceSnapshot,
} from "@/lib/data/dashboard-core";
import type { LineMessage } from "@/lib/line/messages";
import { isLineApiError } from "@/lib/line/client";
import { captureException } from "@/lib/monitoring";

// ---------- Types ----------

export type NotificationType =
  | "daily_summary"
  | "monthly_summary"
  | "bill_reminder"
  | "budget_warning"
  | "pending_receipt_reminder";

/** The five toggles, keyed by their notification_logs type. */
export type NotificationToggleColumn = {
  daily_summary: "daily_summary_enabled";
  monthly_summary: "monthly_summary_enabled";
  bill_reminder: "bill_reminder_enabled";
  budget_warning: "budget_warning_enabled";
  pending_receipt_reminder: "pending_receipt_reminder_enabled";
};

export const TOGGLE_COLUMN: NotificationToggleColumn = {
  daily_summary: "daily_summary_enabled",
  monthly_summary: "monthly_summary_enabled",
  bill_reminder: "bill_reminder_enabled",
  budget_warning: "budget_warning_enabled",
  pending_receipt_reminder: "pending_receipt_reminder_enabled",
};

export type NotificationJobDeps = {
  supabase: SupabaseClient;
  /** Push API wrapper (LINE_CLIENT). */
  push: (toUserId: string, messages: LineMessage[]) => Promise<void>;
  now: () => Date;
  /** Dashboard base URL for the pushed links. */
  appUrl: string;
  /**
   * Bypass the jobs' own calendar gates (daily ≥20:00, monthly on the
   * 1st) — manual testing only; scheduled runs never set it.
   */
  force?: boolean;
  /**
   * Snapshots keyed "<userId>:<monthStart>", shared by the jobs of one
   * scheduled run so a user's data is read once, not once per job.
   */
  snapshots?: Map<string, Promise<FinanceSnapshot>>;
};

/** A user's finance snapshot for `monthStart`, through the run's cache
 *  when there is one. A failed load is dropped so the next job retries. */
export function loadSnapshot(
  deps: NotificationJobDeps,
  userId: string,
  monthStart: string
): Promise<FinanceSnapshot> {
  const key = `${userId}:${monthStart}`;
  const cached = deps.snapshots?.get(key);
  if (cached) return cached;
  const loading = loadFinanceSnapshot(deps.supabase, userId, monthStart, deps.now());
  if (deps.snapshots) {
    deps.snapshots.set(key, loading);
    loading.catch(() => deps.snapshots?.delete(key));
  }
  return loading;
}

/** Counters shared by every job's result object. */
export type JobRunResult = {
  sent: number;
  skippedDuplicate: number;
  failed: number;
  /** Linked users with this notification enabled (the worklist size). */
  usersConsidered: number;
};

export function emptyJobResult(): JobRunResult {
  return {
    sent: 0,
    skippedDuplicate: 0,
    failed: 0,
    usersConsidered: 0,
  };
}

/** A user who enabled the notification AND linked LINE. */
export type EligibleAccount = {
  userId: string;
  lineUserId: string;
};

/** Structured JSON log — ids/kinds/durations only, never secrets. */
export function logEvent(event: string, fields: Record<string, unknown> = {}): void {
  console.info(
    JSON.stringify({
      scope: "notifications",
      event,
      timestamp: new Date().toISOString(),
      ...fields,
    })
  );
}

// ---------- Worklist ----------

/**
 * Every linked account that turned this notification type on. One
 * query: inner-join notification_settings filtered to the toggle
 * column, profiles filtered to line_user_id not null. A missing
 * settings row (or an OFF switch) keeps the user out of the list —
 * the job then never touches their data.
 */
export async function listEligibleAccounts(
  supabase: SupabaseClient,
  type: NotificationType
): Promise<EligibleAccount[]> {
  const column = TOGGLE_COLUMN[type];
  const { data, error } = await supabase
    .from("profiles")
    .select(`id, line_user_id, notification_settings!inner(${column})`)
    .not("line_user_id", "is", null)
    .eq(`notification_settings.${column}`, true);
  if (error) {
    throw new Error(`eligible accounts lookup failed: ${error.message}`);
  }
  return (
    (data as { id: string; line_user_id: string }[]).map((row) => ({
      userId: row.id,
      lineUserId: row.line_user_id,
    }))
  );
}

// ---------- Per-user loop ----------

/**
 * Runs `work` for every eligible account of one notification type.
 * `work` receives the shared result object so its sendNotification
 * calls land in the run's counters. A worklist lookup failure
 * propagates (the cron answers 500); one user's failure is logged
 * and counted, never aborting the run.
 */
export async function runForEligibleUsers(
  deps: NotificationJobDeps,
  type: NotificationType,
  work: (account: EligibleAccount, result: JobRunResult) => Promise<void>
): Promise<JobRunResult> {
  const result = emptyJobResult();
  const accounts = await listEligibleAccounts(deps.supabase, type);
  result.usersConsidered = accounts.length;

  for (const account of accounts) {
    try {
      await work(account, result);
    } catch (error) {
      result.failed += 1;
      logEvent("job_user_failed", {
        type,
        userId: account.userId,
        error: error instanceof Error ? error.message : String(error),
      });
      // One user's failure must not mute the rest — but it should
      // still reach monitoring, not just the function logs.
      await captureException(error, { path: "notification_job", type });
    }
  }
  return result;
}

// ---------- Send runner (reserve → push → record) ----------

/** Values written onto a notification_logs row after the attempt. */
type LogUpdate = {
  status: "sent" | "failed" | "skipped";
  sent_at?: string;
  error_code?: string;
};

async function updateLog(
  supabase: SupabaseClient,
  logRowId: string,
  changes: LogUpdate
): Promise<void> {
  const { error } = await supabase
    .from("notification_logs")
    .update(changes)
    .eq("id", logRowId);
  if (error) {
    // The unique key still guards re-sends; a failed status write
    // only costs observability, never correctness.
    logEvent("notification_log_update_failed", {
      logRowId,
      status: changes.status,
    });
  }
}

/**
 * Reserves a log slot WITHOUT sending — returns the row id (caller
 * then pushes via sendReservedNotification) or null on duplicate.
 */
export async function reserveNotificationSlot(
  deps: NotificationJobDeps,
  params: {
    userId: string;
    type: NotificationType;
    periodKey: string;
  }
): Promise<string | null> {
  const { data, error } = await deps.supabase
    .from("notification_logs")
    .insert({
      user_id: params.userId,
      notification_type: params.type,
      period_key: params.periodKey,
      status: "pending",
    })
    .select("id")
    .single();
  const code = (error as { code?: string } | null)?.code;
  if (code === "23505") return null;
  if (error) throw new Error(`notification log insert failed: ${error.message}`);
  return (data as { id: string }).id;
}

/**
 * Reserves the (user, type, periodKey) slot by inserting a 'pending'
 * log row, pushes the message, then records 'sent' or 'failed'.
 * Duplicate reservations count as skippedDuplicate — never a re-send.
 */
export async function sendNotification(
  deps: NotificationJobDeps,
  params: {
    userId: string;
    lineUserId: string;
    type: NotificationType;
    periodKey: string;
    message: LineMessage;
  },
  result: JobRunResult
): Promise<"sent" | "duplicate" | "failed"> {
  let logRowId: string | null;
  try {
    logRowId = await reserveNotificationSlot(deps, {
      userId: params.userId,
      type: params.type,
      periodKey: params.periodKey,
    });
  } catch {
    result.failed += 1;
    logEvent("notification_reserve_failed", { type: params.type });
    return "failed";
  }
  if (!logRowId) {
    result.skippedDuplicate += 1;
    return "duplicate";
  }
  return sendReservedNotification(deps, {
    logRowId,
    lineUserId: params.lineUserId,
    type: params.type,
    message: params.message,
  }, result);
}

/**
 * Marks an already-reserved slot as skipped (decided not to send —
 * e.g. a monthly recap of a month with zero activity).
 */
export async function markNotificationSkipped(
  deps: NotificationJobDeps,
  logRowId: string
): Promise<void> {
  await updateLog(deps.supabase, logRowId, { status: "skipped" });
}

/**
 * Pushes a message for an ALREADY-reserved slot and records the
 * outcome (sent/failed). Pair with reserveNotificationSlot when the
 * skip decision happens between reserving and sending.
 */
export async function sendReservedNotification(
  deps: NotificationJobDeps,
  params: {
    logRowId: string;
    lineUserId: string;
    type: NotificationType;
    message: LineMessage;
  },
  result: JobRunResult
): Promise<"sent" | "failed"> {
  try {
    await deps.push(params.lineUserId, [params.message]);
  } catch (pushError) {
    const errorCode = isLineApiError(pushError) ? pushError.kind : "unknown";
    result.failed += 1;
    logEvent("notification_push_failed", {
      type: params.type,
      pushErrorKind: errorCode,
    });
    await updateLog(deps.supabase, params.logRowId, {
      status: "failed",
      error_code: errorCode,
    });
    return "failed";
  }
  result.sent += 1;
  logEvent("notification_sent", { type: params.type });
  await updateLog(deps.supabase, params.logRowId, {
    status: "sent",
    sent_at: deps.now().toISOString(),
  });
  return "sent";
}
