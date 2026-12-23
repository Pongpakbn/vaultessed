// Financial-settings data-access layer — the ONLY module allowed to
// query the financial_settings table. One row per user (user_id
// UNIQUE); upsert writes the signed-in user's own row only.
//
// Error taxonomy mirrors the other data layers.

import { api, ApiError, toApiError } from "@/lib/api-client";
import { MAX_SETTINGS_AMOUNT } from "@/lib/constants";
import type { BalanceSource, FinancialSettings } from "@/types/finance";

// ---------- Errors ----------

export type FinancialSettingsErrorKind =
  | "not_configured"
  | "not_authenticated"
  | "invalid_input"
  | "database";

export class FinancialSettingsError extends Error {
  readonly kind: FinancialSettingsErrorKind;

  constructor(kind: FinancialSettingsErrorKind, message: string) {
    super(message);
    this.name = "FinancialSettingsError";
    this.kind = kind;
  }
}

/** Narrows an unknown thrown value to FinancialSettingsError. */
export function isFinancialSettingsError(
  error: unknown
): error is FinancialSettingsError {
  return error instanceof FinancialSettingsError;
}

// ---------- Validation ----------

export type FinancialSettingsInput = {
  currentBalance: number;
  /** Time the user checked the balance; defaults to the instant of saving. */
  balanceAsOf?: string;
  safetyBuffer: number;
  plannedSavings: number;
  /** Monthly payday (1–31); when set, nextIncomeDate is not stored. */
  incomeDay?: number | null;
  nextIncomeDate?: string | null;
  nextIncomeAmount?: number | null;
};

function checkedBalanceTime(value?: string): string {
  if (value === undefined) return new Date().toISOString();
  const time = Date.parse(value);
  const day = value.slice(0, 10);
  const calendarTime = Date.parse(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(value) || !Number.isFinite(time) || !Number.isFinite(calendarTime) || new Date(calendarTime).toISOString().slice(0, 10) !== day || time > Date.now()) {
    throw new FinancialSettingsError("invalid_input", "The time checked must be a valid date and time, and not in the future");
  }
  return new Date(time).toISOString();
}

/** Mirrors the DB CHECK constraints for clearer client-side errors. */
function assertValid(input: FinancialSettingsInput): void {
  if (
    typeof input.currentBalance !== "number" ||
    !Number.isFinite(input.currentBalance)
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "The current balance must be a number"
    );
  }
  if (Math.abs(input.currentBalance) > MAX_SETTINGS_AMOUNT) {
    // numeric(12,2) caps at 9,999,999,999.99 — over that, Postgres
    // rejects the row and the failure used to masquerade as a
    // connection error.
    throw new FinancialSettingsError(
      "invalid_input",
      "The current balance must be less than 1,000,000,000 baht"
    );
  }
  if (
    typeof input.safetyBuffer !== "number" ||
    !Number.isFinite(input.safetyBuffer) ||
    input.safetyBuffer < 0
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "The minimum reserve must be a number, 0 or more"
    );
  }
  if (input.safetyBuffer > MAX_SETTINGS_AMOUNT) {
    throw new FinancialSettingsError(
      "invalid_input",
      "The minimum reserve must be less than 1,000,000,000 baht"
    );
  }
  if (
    typeof input.plannedSavings !== "number" ||
    !Number.isFinite(input.plannedSavings) ||
    input.plannedSavings < 0
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "Planned savings must be a number, 0 or more"
    );
  }
  if (input.plannedSavings > MAX_SETTINGS_AMOUNT) {
    throw new FinancialSettingsError(
      "invalid_input",
      "Planned savings must be less than 1,000,000,000 baht"
    );
  }
  if (
    input.incomeDay != null &&
    (!Number.isInteger(input.incomeDay) || input.incomeDay < 1 || input.incomeDay > 31)
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "The monthly payday must be from 1 to 31"
    );
  }
  const { nextIncomeDate, nextIncomeAmount } = input;
  if (
    nextIncomeAmount != null &&
    (typeof nextIncomeAmount !== "number" ||
      !Number.isFinite(nextIncomeAmount) ||
      nextIncomeAmount <= 0)
  ) {
    throw new FinancialSettingsError(
      "invalid_input",
      "The next income must be above 0 (or leave it empty)"
    );
  }
  if (nextIncomeAmount != null && nextIncomeAmount > MAX_SETTINGS_AMOUNT) {
    throw new FinancialSettingsError(
      "invalid_input",
      "The next income must be less than 1,000,000,000 baht"
    );
  }
  if (nextIncomeDate != null && !/^\d{4}-\d{2}-\d{2}$/.test(nextIncomeDate)) {
    throw new FinancialSettingsError(
      "invalid_input",
      "The next income date is not valid (YYYY-MM-DD)"
    );
  }
}

// ---------- API errors ----------

/** Converts a failed API call into FinancialSettingsError. */
async function call<T>(fn: () => Promise<T>, describe?: (error: ApiError) => string | null): Promise<T> {
  try { return await fn(); } catch (error) {
    if (!(error instanceof ApiError)) throw new FinancialSettingsError("database", error instanceof Error ? error.message : "request failed");
    if (error.status === 401) throw new FinancialSettingsError("not_authenticated", "Financial settings require a signed-in user (auth session missing)");
    throw new FinancialSettingsError("database", describe?.(error) ?? error.message);
  }
}
async function ok<R extends Response>(res: R): Promise<R> { if (!res.ok) throw await toApiError(res); return res; }

// ---------- Public API ----------

/** The signed-in user's settings row, or null before they save one. */
export async function getFinancialSettings(): Promise<FinancialSettings | null> {
  return call(async () => (await (await ok(await api.settings.$get())).json()) as FinancialSettings | null);
}

/**
 * Creates or updates the signed-in user's single settings row. Saving restates the balance at the supplied
 * checked time (now by default). Transactions are compared by occurrence time rather than recording time.
 */
export async function upsertFinancialSettings(input: FinancialSettingsInput): Promise<FinancialSettings> {
  assertValid(input);
  const balanceAsOf = checkedBalanceTime(input.balanceAsOf);
  return call(async () => (await (await ok(await api.settings.$put({ json: { currentBalance: input.currentBalance, balanceAsOf, safetyBuffer: input.safetyBuffer, plannedSavings: input.plannedSavings, incomeDay: input.incomeDay ?? null, nextIncomeDate: input.nextIncomeDate ?? null, nextIncomeAmount: input.nextIncomeAmount ?? null } }))).json()) as FinancialSettings);
}

/** Saving preferences must never silently restate the user's balance. */
export async function updateFinancialPreferences(input: Omit<FinancialSettingsInput, "currentBalance" | "balanceAsOf">): Promise<FinancialSettings> {
  assertValid({ ...input, currentBalance: 0 });
  return call(async () => (await (await ok(await api.settings.preferences.$patch({ json: { safetyBuffer: input.safetyBuffer, plannedSavings: input.plannedSavings, incomeDay: input.incomeDay ?? null, nextIncomeDate: input.nextIncomeDate ?? null, nextIncomeAmount: input.nextIncomeAmount ?? null } }))).json()) as FinancialSettings);
}

/** Explicit balance reconciliation; leaves all preferences untouched. */
export async function updateActualBalance(currentBalance: number, balanceAsOf?: string): Promise<FinancialSettings> {
  assertValid({ currentBalance, safetyBuffer: 0, plannedSavings: 0 });
  const checkedAt = checkedBalanceTime(balanceAsOf);
  return call(async () => (await (await ok(await api.settings.balance.$patch({ json: { currentBalance, balanceAsOf: checkedAt } }))).json()) as FinancialSettings);
}

/** Chooses where Safe-to-Spend takes the balance from. The typed balance is kept, so switching back is lossless. Needs migration 045. */
export async function updateBalanceSource(source: BalanceSource): Promise<FinancialSettings> {
  return call(async () => (await (await ok(await api.settings["balance-source"].$put({ json: { source } }))).json()) as FinancialSettings,
    (error) => error.pgCode === "42703" || /balance_source/.test(error.message) ? "The balance source cannot be changed yet. Migration 045 must be installed first" : null);
}

/** Where Safe-to-Spend takes its balance from. Manual when there is no row or migration 045 has not run. */
export async function getBalanceSource(): Promise<BalanceSource> {
  try { return (await getFinancialSettings())?.balanceSource === "accounts" ? "accounts" : "manual"; } catch { return "manual"; }
}
