// Notification-settings data-access layer — the ONLY module allowed
// to query the notification_settings table. One row per user
// (user_id UNIQUE); a MISSING row means every switch is OFF (opt-in).
//
// Core functions take an explicit (supabase, userId) pair so tests
// (and the server-side jobs) can call them without an auth session;
// the requireAuthContext-bound wrappers are what the settings UI
// uses. Error taxonomy mirrors the other data layers.

import type { SupabaseClient } from "@supabase/supabase-js";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  describeError,
  SUPABASE_NOT_CONFIGURED_MESSAGE,
} from "@/lib/supabase/env";

// ---------- Errors ----------

export type NotificationSettingsErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "invalid_input"
  | "database";

export class NotificationSettingsError extends Error {
  readonly kind: NotificationSettingsErrorKind;

  constructor(kind: NotificationSettingsErrorKind, message: string) {
    super(message);
    this.name = "NotificationSettingsError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to NotificationSettingsError. */
export function isNotificationSettingsError(
  error: unknown
): error is NotificationSettingsError {
  return error instanceof NotificationSettingsError;
}

// ---------- Domain types ----------

/** The five MVP switches, camelCase like every other domain type. */
export type NotificationToggles = {
  dailySummaryEnabled: boolean;
  monthlySummaryEnabled: boolean;
  billReminderEnabled: boolean;
  budgetWarningEnabled: boolean;
  pendingReceiptReminderEnabled: boolean;
};

/** Toggles plus row metadata (null when no row exists yet). */
export type NotificationSettings = NotificationToggles & {
  id: string | null;
  userId: string;
  createdAt: string | null;
  updatedAt: string | null;
};

export type NotificationToggleKey = keyof NotificationToggles;

export const NOTIFICATION_TOGGLE_KEYS: readonly NotificationToggleKey[] = [
  "dailySummaryEnabled",
  "monthlySummaryEnabled",
  "billReminderEnabled",
  "budgetWarningEnabled",
  "pendingReceiptReminderEnabled",
];

/** Every switch OFF — the effective state without a row. */
export function defaultNotificationToggles(userId: string): NotificationSettings {
  return {
    id: null,
    userId,
    createdAt: null,
    updatedAt: null,
    dailySummaryEnabled: false,
    monthlySummaryEnabled: false,
    billReminderEnabled: false,
    budgetWarningEnabled: false,
    pendingReceiptReminderEnabled: false,
  };
}

// ---------- Row mapping (snake_case DB ↔ camelCase domain) ----------

type NotificationSettingsRow = {
  id: string;
  user_id: string;
  daily_summary_enabled: boolean;
  monthly_summary_enabled: boolean;
  bill_reminder_enabled: boolean;
  budget_warning_enabled: boolean;
  pending_receipt_reminder_enabled: boolean;
  created_at: string;
  updated_at: string;
};

const TOGGLE_COLUMNS: Record<NotificationToggleKey, string> = {
  dailySummaryEnabled: "daily_summary_enabled",
  monthlySummaryEnabled: "monthly_summary_enabled",
  billReminderEnabled: "bill_reminder_enabled",
  budgetWarningEnabled: "budget_warning_enabled",
  pendingReceiptReminderEnabled: "pending_receipt_reminder_enabled",
};

function mapRow(row: NotificationSettingsRow): NotificationSettings {
  return {
    id: row.id,
    userId: row.user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    dailySummaryEnabled: row.daily_summary_enabled,
    monthlySummaryEnabled: row.monthly_summary_enabled,
    billReminderEnabled: row.bill_reminder_enabled,
    budgetWarningEnabled: row.budget_warning_enabled,
    pendingReceiptReminderEnabled: row.pending_receipt_reminder_enabled,
  };
}

/** camelCase key → snake_case column (for upsert payloads). */
function toColumnPayload(
  changes: Partial<NotificationToggles>
): Record<string, boolean> {
  const payload: Record<string, boolean> = {};
  for (const key of NOTIFICATION_TOGGLE_KEYS) {
    if (changes[key] !== undefined) payload[TOGGLE_COLUMNS[key]] = changes[key];
  }
  return payload;
}

// ---------- Core (explicit client + user — testable, job-safe) ----------

/**
 * The user's effective switches. No row yet → all OFF (never fake
 * "enabled" state — the model is opt-in).
 */
export async function fetchNotificationSettings(
  supabase: SupabaseClient,
  userId: string
): Promise<NotificationSettings> {
  const { data, error } = await supabase
    .from("notification_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    throw new NotificationSettingsError(
      "database",
      `notification settings lookup failed: ${describeError(error)}`
    );
  }
  return data
    ? mapRow(data as NotificationSettingsRow)
    : defaultNotificationToggles(userId);
}

/**
 * Creates/updates the user's row with ONLY the provided switches
 * (partial upsert on user_id). The first toggle-on INSERTs the row —
 * RLS allows inserting/updating your own row only.
 */
export async function saveNotificationSettings(
  supabase: SupabaseClient,
  userId: string,
  changes: Partial<NotificationToggles>
): Promise<NotificationSettings> {
  const payload = toColumnPayload(changes);
  if (Object.keys(payload).length === 0) {
    throw new NotificationSettingsError(
      "invalid_input",
      "At least one toggle must be provided"
    );
  }

  const { data, error } = await supabase
    .from("notification_settings")
    .upsert({ user_id: userId, ...payload }, { onConflict: "user_id" })
    .select("*")
    .single();
  if (error) {
    throw new NotificationSettingsError(
      "database",
      `notification settings write failed: ${describeError(error)}`
    );
  }
  return mapRow(data as NotificationSettingsRow);
}

// ---------- Auth-bound wrappers (settings UI, browser client) ----------

async function requireAuthContext(): Promise<{
  supabase: SupabaseClient;
  userId: string;
}> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) {
    throw new NotificationSettingsError(
      "not_configured",
      SUPABASE_NOT_CONFIGURED_MESSAGE
    );
  }

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    throw new NotificationSettingsError(
      "not_authenticated",
      "Notification settings require a signed-in user (auth session missing)"
    );
  }

  return { supabase, userId: data.user.id };
}

/** The signed-in user's effective switches (defaults when unset). */
export async function getNotificationSettings(): Promise<NotificationSettings> {
  const { supabase, userId } = await requireAuthContext();
  return fetchNotificationSettings(supabase, userId);
}

/** Saves the signed-in user's changed switches immediately. */
export async function updateNotificationSettings(
  changes: Partial<NotificationToggles>
): Promise<NotificationSettings> {
  const { supabase, userId } = await requireAuthContext();
  return saveNotificationSettings(supabase, userId, changes);
}
