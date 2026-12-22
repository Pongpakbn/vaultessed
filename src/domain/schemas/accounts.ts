import { z } from "zod";

import { isoDateSchema, isSatangSafe } from "./common";
import { transactionAmountSchema } from "./transactions";

export const ACCOUNT_KINDS = ["bank", "cash", "credit_card", "ewallet", "savings", "investment", "other"] as const;
const idSchema = z.uuid();
const day = (label: string) => z.number().int(`${label} must be a day from 1 to 31`).min(1, `${label} must be a day from 1 to 31`).max(31, `${label} must be a day from 1 to 31`).nullable().optional();

export const accountSchema = z.object({
  id: idSchema,
  name: z.string(),
  openingBalance: z.number().nullable().optional(),
  openingBalanceDate: z.string().nullable().optional(),
  kind: z.enum(ACCOUNT_KINDS).optional(),
  institution: z.string().nullable().optional(),
  numberLast4: z.string().nullable().optional(),
  archivedAt: z.string().nullable().optional(),
  isDefault: z.boolean().optional(),
  statementDay: z.number().nullable().optional(),
  dueDay: z.number().nullable().optional(),
});

export const accountDetailsSchema = z.object({
  name: z.string().trim().min(1, "The account name must be 1–60 characters").max(60, "The account name must be 1–60 characters"),
  kind: z.enum(ACCOUNT_KINDS),
  institution: z.string().trim().max(40, "The bank or provider name can be up to 40 characters").nullable(),
  numberLast4: z.string().trim().regex(/^(\d{4})?$/, "Enter only the last 4 digits of the account number").nullable(),
  /** Credit cards only (migration 047); any other kind clears them. */
  statementDay: day("Statement day"),
  dueDay: day("Payment due day"),
}).superRefine((v, ctx) => {
  // Bank and card accounts are matched to statements by their last 4 digits, so they cannot go without.
  if ((v.kind === "bank" || v.kind === "credit_card") && !/^\d{4}$/.test(v.numberLast4 ?? "")) {
    ctx.addIssue({ code: "custom", path: ["numberLast4"], message: "Bank accounts and cards need their last 4 digits" });
  }
});

export const openingBalanceSchema = z.object({
  balance: z.number().refine((v) => Math.abs(v) <= 10_000_000 && isSatangSafe(v), "The balance must be between −10,000,000 and 10,000,000 baht with up to 2 decimal places").nullable(),
  date: isoDateSchema.nullable(),
}).refine((v) => v.balance === null || v.date !== null, { message: "Choose the date of the balance", path: ["date"] });

export const removeAccountResultSchema = z.object({ result: z.enum(["deleted", "archived"]) });

// ---------- transfers ----------

export const transferSchema = z.object({ id: idSchema, fromAccountId: idSchema, toAccountId: idSchema, amount: z.number(), date: z.string(), expenseId: z.string().nullable(), incomeId: z.string().nullable() });
export const transferInputSchema = z.object({ from: idSchema, to: idSchema, amount: transactionAmountSchema, date: isoDateSchema, expenseId: idSchema.nullable().optional(), incomeId: idSchema.nullable().optional() });
export const transferLegSchema = z.object({ direction: z.enum(["expense", "income"]), recordId: idSchema });
export const transferPairsSchema = z.object({ pairs: z.array(transferInputSchema.extend({ expenseId: idSchema.nullable(), incomeId: idSchema.nullable() })).min(1, "Choose 1–200 pairs at a time").max(200, "Choose 1–200 pairs at a time") });
export const dismissSchema = z.object({ expenseId: idSchema.nullable(), incomeId: idSchema.nullable() });
export const matchDataSchema = z.object({ paidExpenseIds: z.array(z.string()), dismissals: z.array(dismissSchema), dismissalsAvailable: z.boolean() });
export const countSchema = z.object({ count: z.number() });

// ---------- analysis, refunds, rules ----------

export const directionSchema = z.enum(["expense", "income"]);
export const analysisInputSchema = z.object({ category: z.string().nullable(), accountId: idSchema.nullable(), balanceTreatment: z.enum(["auto", "included", "after"]).nullable().optional() });
export const bulkAccountSchema = z.object({ ids: z.array(idSchema).min(1, "Choose 1–500 entries").max(500, "Choose 1–500 entries"), accountId: idSchema.nullable() });
export const bulkCategorySchema = z.object({ ids: z.array(idSchema).min(1, "Choose 1–500 entries and a category").max(500, "Choose 1–500 entries and a category"), category: z.string().min(1), remember: z.boolean() });
export const refundSchema = z.object({ expenseId: idSchema, incomeId: idSchema.nullable().optional(), amount: z.number().nullable().optional(), date: isoDateSchema.nullable().optional() });
export const categoryRuleSchema = z.object({ id: idSchema, direction: directionSchema, match_text: z.string(), category: z.string() });

export type AccountDetailsIn = z.infer<typeof accountDetailsSchema>;
export type TransferIn = z.infer<typeof transferInputSchema>;
