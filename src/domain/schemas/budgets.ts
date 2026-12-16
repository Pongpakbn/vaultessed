import { z } from "zod";

import { transactionAmountSchema } from "./transactions";

const firstOfMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "monthStart must be the first day of a month (YYYY-MM-01)");

export const budgetSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  category: z.string(),
  monthStart: z.string(),
  amount: z.number(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});
export const budgetInputSchema = z.object({
  category: z.string().refine((v) => v.trim().length > 0, "category is required"),
  monthStart: firstOfMonth,
  amount: transactionAmountSchema,
});
export const budgetPatchSchema = budgetInputSchema.partial();
export const budgetMonthQuerySchema = z.object({ month: firstOfMonth });
export const copyBudgetsSchema = z.object({ month: firstOfMonth });

export type BudgetCreate = z.infer<typeof budgetInputSchema>;
export type BudgetChange = z.infer<typeof budgetPatchSchema>;
