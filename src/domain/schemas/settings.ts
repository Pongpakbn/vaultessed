import { z } from "zod";

import { isoDateSchema } from "./common";

/** numeric(12,2) holds 9,999,999,999.99; the app stops well below at 999,999,999. */
export const MAX_SETTINGS = 999_999_999;
const big = (what: string) => `${what} must be less than 1,000,000,000 baht`;
const money = (what: string, floor: number) => z.number({ error: `${what} must be a number` }).refine((v) => Number.isFinite(v) && v >= floor, `${what} must be a number, 0 or more`).refine((v) => v <= MAX_SETTINGS, big(what));

export const balanceSourceSchema = z.enum(["manual", "accounts"]);
const balanceNumber = z.number({ error: "The current balance must be a number" }).refine((v) => Number.isFinite(v), "The current balance must be a number").refine((v) => Math.abs(v) <= MAX_SETTINGS, big("Current balance"));
/** A moment the balance was checked: a real instant, allowing a few minutes of clock difference between browser and server. */
const checkedAt = z.string().refine((v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(Date.parse(`${v.slice(0, 10)}T00:00:00Z`)).toISOString().slice(0, 10) === v.slice(0, 10) && Date.parse(v) <= Date.now() + 5 * 60_000, "The time checked must be a valid date and time, and not in the future");

const preferences = {
  safetyBuffer: money("Minimum reserve", 0),
  plannedSavings: money("Planned savings", 0),
  incomeDay: z.number().int().min(1, "The monthly payday must be from 1 to 31").max(31, "The monthly payday must be from 1 to 31").nullable().optional(),
  nextIncomeDate: isoDateSchema.nullable().optional(),
  nextIncomeAmount: z.number().refine((v) => Number.isFinite(v) && v > 0, "The next income must be above 0 (or leave it empty)").refine((v) => v <= MAX_SETTINGS, big("Next income amount")).nullable().optional(),
};

export const settingsSchema = z.object({
  id: z.string(), userId: z.string(), currentBalance: z.number(), balanceAsOf: z.string(), safetyBuffer: z.number(), plannedSavings: z.number(),
  incomeDay: z.number().nullable(), nextIncomeDate: z.string().nullable(), nextIncomeAmount: z.number().nullable(), balanceSource: balanceSourceSchema.optional(),
  createdAt: z.string().optional(), updatedAt: z.string().optional(),
});
export const settingsInputSchema = z.object({ currentBalance: balanceNumber, balanceAsOf: checkedAt, ...preferences });
export const preferencesInputSchema = z.object(preferences);
export const balanceInputSchema = z.object({ currentBalance: balanceNumber, balanceAsOf: checkedAt });
export const balanceSourceInputSchema = z.object({ source: balanceSourceSchema });

export const profileSchema = z.object({ id: z.string(), displayName: z.string(), username: z.string().nullable() });
export const profilePatchSchema = z.object({ displayName: z.string().trim().min(1, "The display name must be 1–100 characters").max(100, "The display name must be 1–100 characters") });

export type SettingsIn = z.infer<typeof settingsInputSchema>;
export type PreferencesIn = z.infer<typeof preferencesInputSchema>;
export type BalanceIn = z.infer<typeof balanceInputSchema>;
