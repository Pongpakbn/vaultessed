import { z } from "zod";

import { formatCurrency } from "../../lib/format";
import { isoDateSchema, isSatangSafe, MAX_MONEY } from "./common";

// Savings goals. Same rules as the table's checks in supabase/migrations/037, with the messages the UI shows.

export const goalNameSchema = z
  .string({ error: "The goal name must be 1–60 characters" })
  .trim()
  .min(1, "The goal name must be 1–60 characters")
  .max(60, "The goal name must be 1–60 characters");

const targetAmountSchema = z
  .number({ error: "The target must be above 0 and up to 100,000,000 baht, with up to 2 decimal places" })
  .refine(isSatangSafe, "The target must be above 0 and up to 100,000,000 baht, with up to 2 decimal places")
  .gt(0, "The target must be above 0 and up to 100,000,000 baht, with up to 2 decimal places")
  .max(MAX_MONEY, "The target must be above 0 and up to 100,000,000 baht, with up to 2 decimal places");

const SAVED_MESSAGE = "The amount saved cannot be negative or more than 100,000,000 baht";
const savedAmountSchema = z
  .number({ error: SAVED_MESSAGE })
  .refine(isSatangSafe, SAVED_MESSAGE)
  .min(0, SAVED_MESSAGE)
  .max(MAX_MONEY, SAVED_MESSAGE);

export const goalInputSchema = z.object({
  name: goalNameSchema,
  targetAmount: targetAmountSchema,
  savedAmount: savedAmountSchema,
  targetDate: isoDateSchema.nullable(),
});

export const goalPatchSchema = goalInputSchema.partial().extend({
  isArchived: z.boolean().optional(),
  /** The saved amount the form started from. When sent, the change is refused if another device has moved money since. */
  expectedSavedAmount: savedAmountSchema.optional(),
});

const MOVE_MESSAGE = "Enter an amount above 0 and up to 100,000,000 baht, with up to 2 decimal places";
/** Money moved into a goal (positive) or taken out of it (negative). */
export const goalMoneySchema = z.object({
  amount: z
    .number({ error: MOVE_MESSAGE })
    .refine(isSatangSafe, MOVE_MESSAGE)
    .refine((value) => value !== 0, MOVE_MESSAGE)
    .min(-MAX_MONEY, MOVE_MESSAGE)
    .max(MAX_MONEY, MOVE_MESSAGE),
});

/** Why `amount` cannot be moved in or out of a goal that holds `savedAmount`. */
export const moneyMoveRefusal = (savedAmount: number, amount: number) =>
  amount < 0 ? `You can take out up to ${formatCurrency(savedAmount)}` : SAVED_MESSAGE;

export const goalSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  targetAmount: z.number(),
  savedAmount: z.number(),
  targetDate: z.string().nullable(),
  isArchived: z.boolean(),
});

export type GoalInput = z.infer<typeof goalInputSchema>;
export type GoalPatch = z.infer<typeof goalPatchSchema>;
export type Goal = z.infer<typeof goalSchema>;
