import { sql } from "drizzle-orm";

import { AppError } from "../../domain/errors";
import type { BalanceIn, PreferencesIn, SettingsIn } from "../../domain/schemas/settings";
import type { BalanceSource, FinancialSettings, Profile } from "../../types/finance";
import type { Db } from "../db/client";
import { rows } from "../db/user-scope";

type SettingsRow = {
  id: string; user_id: string; current_balance: number | string; balance_as_of?: string | null; safety_buffer: number | string; planned_savings: number | string;
  income_day: number | null; next_income_date: string | null; next_income_amount: number | string | null; balance_source?: BalanceSource | null; created_at: string; updated_at: string;
};
const mapSettings = (r: SettingsRow): FinancialSettings => ({
  id: r.id, userId: r.user_id, currentBalance: Number(r.current_balance), balanceAsOf: r.balance_as_of ?? r.updated_at /* rows from before migration 017 have none */, safetyBuffer: Number(r.safety_buffer), plannedSavings: Number(r.planned_savings ?? 0),
  incomeDay: r.income_day ?? null, nextIncomeDate: r.next_income_date, nextIncomeAmount: r.next_income_amount == null ? null : Number(r.next_income_amount),
  balanceSource: r.balance_source === "accounts" ? "accounts" : "manual", createdAt: r.created_at, updatedAt: r.updated_at,
});
const noRow = () => AppError.notFound("No financial settings yet. Please save your settings first");

/** The user's single settings row, or null before they save one. A column from a later migration is absent from an older database's row. */
export async function getSettings(tx: Db, userId: string): Promise<FinancialSettings | null> {
  const [row] = await rows<{ r: SettingsRow }>(tx, sql`select to_jsonb(s) as r from public.financial_settings s where user_id = ${userId}`);
  return row ? mapSettings(row.r) : null;
}

export async function upsertSettings(tx: Db, userId: string, input: SettingsIn): Promise<FinancialSettings> {
  const incomeDay = input.incomeDay ?? null;
  const [row] = await rows<{ r: SettingsRow }>(tx, sql`
    with up as (
      insert into public.financial_settings (user_id, current_balance, balance_as_of, safety_buffer, planned_savings, income_day, next_income_date, next_income_amount)
      values (${userId}, ${input.currentBalance}, ${input.balanceAsOf}::timestamptz, ${input.safetyBuffer}, ${input.plannedSavings}, ${incomeDay}, ${incomeDay != null ? null : input.nextIncomeDate ?? null}::date, ${input.nextIncomeAmount ?? null})
      on conflict (user_id) do update set current_balance = excluded.current_balance, balance_as_of = excluded.balance_as_of, safety_buffer = excluded.safety_buffer,
        planned_savings = excluded.planned_savings, income_day = excluded.income_day, next_income_date = excluded.next_income_date, next_income_amount = excluded.next_income_amount
      returning *)
    select to_jsonb(up) as r from up`);
  return mapSettings(row.r);
}

/** Preferences never restate the balance. */
export async function updatePreferences(tx: Db, userId: string, input: PreferencesIn): Promise<FinancialSettings> {
  const incomeDay = input.incomeDay ?? null;
  const [row] = await rows<{ r: SettingsRow }>(tx, sql`
    with up as (update public.financial_settings set safety_buffer = ${input.safetyBuffer}, planned_savings = ${input.plannedSavings}, income_day = ${incomeDay},
      next_income_date = ${incomeDay != null ? null : input.nextIncomeDate ?? null}::date, next_income_amount = ${input.nextIncomeAmount ?? null} where user_id = ${userId} returning *)
    select to_jsonb(up) as r from up`);
  if (!row) throw noRow();
  return mapSettings(row.r);
}

/** Explicit balance reconciliation; leaves every preference untouched. */
export async function updateBalance(tx: Db, userId: string, input: BalanceIn): Promise<FinancialSettings> {
  const [row] = await rows<{ r: SettingsRow }>(tx, sql`with up as (update public.financial_settings set current_balance = ${input.currentBalance}, balance_as_of = ${input.balanceAsOf}::timestamptz where user_id = ${userId} returning *) select to_jsonb(up) as r from up`);
  if (!row) throw noRow();
  return mapSettings(row.r);
}

/** Where Safe-to-Spend takes the balance from (migration 045 adds the column; before it the update fails with 42703). */
export async function updateBalanceSource(tx: Db, userId: string, source: BalanceSource): Promise<FinancialSettings> {
  const [row] = await rows<{ r: SettingsRow }>(tx, sql`with up as (update public.financial_settings set balance_source = ${source} where user_id = ${userId} returning *) select to_jsonb(up) as r from up`);
  if (!row) throw noRow();
  return mapSettings(row.r);
}

// ---------- profile ----------

type ProfileRow = { id: string; display_name: string; username?: string | null };
const mapProfile = (r: ProfileRow): Profile => ({ id: r.id, displayName: r.display_name, username: r.username ?? null });

export async function getProfile(tx: Db, userId: string): Promise<Profile | null> {
  const [row] = await rows<{ r: ProfileRow }>(tx, sql`select to_jsonb(p) as r from public.profiles p where id = ${userId}::uuid`);
  return row ? mapProfile(row.r) : null;
}
/** Creates the profile when the signup trigger has not; never overwrites an existing row. */
export async function ensureProfile(tx: Db, userId: string, displayName: string): Promise<Profile> {
  await rows(tx, sql`insert into public.profiles (id, display_name) values (${userId}::uuid, ${displayName}) on conflict (id) do nothing`);
  const profile = await getProfile(tx, userId);
  if (!profile) throw new AppError("INTERNAL", 500, "Profile row is missing and could not be created");
  return profile;
}
export async function updateProfile(tx: Db, userId: string, displayName: string): Promise<Profile> {
  const [row] = await rows<{ r: ProfileRow }>(tx, sql`with up as (update public.profiles set display_name = ${displayName} where id = ${userId}::uuid returning *) select to_jsonb(up) as r from up`);
  if (!row) throw AppError.notFound("Profile not found");
  return mapProfile(row.r);
}
