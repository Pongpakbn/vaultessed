import { z } from "zod";

import { ERROR_CODES } from "../errors";

/**
 * Whether a baht amount has at most 2 decimals (satang). Compares in integer satang with a tolerance, because
 * 19.99 * 100 is 1998.9999999999998 and an exact check would reject a valid price.
 */
export function isSatangSafe(value: number): boolean {
  const satang = value * 100;
  return Number.isFinite(value) && Math.abs(satang - Math.round(satang)) < 1e-6;
}

export const MAX_MONEY = 100_000_000;

/** Baht with at most 2 decimals, 0 to 100,000,000. Use `.refine` for stricter bounds (e.g. positive). */
export const moneySchema = z
  .number({ error: "Must be a number" })
  .refine(isSatangSafe, "Use up to 2 decimal places")
  .min(0, "Cannot be negative")
  .max(MAX_MONEY, "Cannot be more than 100,000,000 baht");

/** Calendar day, `YYYY-MM-DD`, and a real date (rejects 2027-02-31). */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "The date is not valid")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "The date is not valid");

export const uuidParamSchema = z.object({
  id: z.uuid({ error: "The ID is not valid" }),
});

export const errorSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string(),
    pgCode: z.string().optional(),
    issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  }),
});

export type ErrorBody = z.infer<typeof errorSchema>;
