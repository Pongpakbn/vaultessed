import { z } from "zod";

import { isoDateSchema } from "./common";
import { expenseSchema, transactionAmountSchema } from "./transactions";

const idSchema = z.uuid();
export const BILL_FREQUENCIES = ["monthly", "weekly", "yearly"] as const;

export const billSchema = z.object({
  id: idSchema,
  userId: idSchema,
  name: z.string(),
  amount: z.number(),
  frequency: z.enum(BILL_FREQUENCIES),
  dueDay: z.number(),
  dueMonth: z.number().nullable(),
  category: z.string(),
  isActive: z.boolean(),
  lastPaidDueDate: z.string().nullable().optional(),
  paidPeriods: z.array(z.object({ dueDate: z.string(), from: z.string(), to: z.string(), amount: z.number() })).optional(),
  settledThrough: z.string().nullable().optional(),
  accountId: z.string().nullable().optional(),
  cardAccountId: z.string().nullable().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
});

const billFields = z.object({
  name: z.string().refine((v) => v.trim().length > 0, "name is required"),
  amount: transactionAmountSchema,
  frequency: z.enum(BILL_FREQUENCIES),
  dueDay: z.number(),
  dueMonth: z.number().nullable().optional(),
  category: z.string().refine((v) => v.trim().length > 0, "category is required"),
  isActive: z.boolean(),
  /** Account the bill is paid from (migration 047). */
  accountId: idSchema.nullable().optional(),
  /** Set when this bill is the payment of a credit card (migration 047). */
  cardAccountId: idSchema.nullable().optional(),
});

/** Day and month ranges depend on the frequency, so they are checked together. */
const checkSchedule = (v: { frequency?: string; dueDay?: number; dueMonth?: number | null }, ctx: z.RefinementCtx) => {
  if (v.dueDay !== undefined) {
    const weekly = (v.frequency ?? "monthly") === "weekly";
    if (!Number.isInteger(v.dueDay) || v.dueDay < 1 || v.dueDay > (weekly ? 7 : 31)) {
      ctx.addIssue({ code: "custom", path: ["dueDay"], message: weekly ? "The day of the week must be from 1 (Monday) to 7 (Sunday)" : "The due day must be from 1 to 31" });
    }
  }
  if (v.frequency === "yearly" && !(Number.isInteger(v.dueMonth) && (v.dueMonth as number) >= 1 && (v.dueMonth as number) <= 12)) {
    ctx.addIssue({ code: "custom", path: ["dueMonth"], message: "A yearly bill needs a month from 1 to 12" });
  }
};

export const billInputSchema = billFields.superRefine(checkSchedule);
export const billPatchSchema = billFields.partial().superRefine(checkSchedule);

export const billPaymentInputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("existing"), dueDate: isoDateSchema, expenseId: idSchema }),
  z.object({ kind: z.literal("new"), dueDate: isoDateSchema, amount: transactionAmountSchema, paidOn: isoDateSchema, accountId: idSchema.nullable().optional() }),
]);

export const billPaymentSchema = z.object({
  expenseId: z.string(),
  paidOn: z.string(),
  dueDate: z.string().nullable(),
  amount: z.number(),
  source: z.string(),
  status: z.string(),
});

export const paymentCandidatesQuerySchema = z.object({ dueDate: isoDateSchema, accountId: idSchema.optional(), cardAccountId: idSchema.optional() });
export { expenseSchema };

// ---------- installments ----------

const termSchema = z.object({ dueDate: isoDateSchema, amount: transactionAmountSchema });
export const installmentStateSchema = z.object({
  plans: z.array(z.object({ id: z.string(), name: z.string(), isActive: z.boolean(), terms: z.array(z.object({ dueDate: z.string(), amount: z.number() })), accountId: z.string().nullable().optional() })),
  payments: z.array(z.object({ id: z.string(), planId: z.string(), dueDate: z.string(), expenseId: z.string() })),
});
export const installmentPlanInputSchema = z.object({
  id: idSchema.nullable(),
  name: z.string().trim().min(1, "Enter a plan name of up to 100 characters").max(100, "Enter a plan name of up to 100 characters"),
  terms: z.array(termSchema).min(1, "The plan details are not valid"),
  isActive: z.boolean(),
  accountId: idSchema.nullable(),
});
export const installmentLinkSchema = z.object({ planId: idSchema, dueDate: isoDateSchema, expenseId: idSchema });
export const installmentReconcileSchema = installmentLinkSchema.extend({ expectedAmount: z.number(), actualAmount: z.number() });

export type BillCreate = z.infer<typeof billInputSchema>;
export type BillChange = z.infer<typeof billPatchSchema>;
export type BillPaymentIn = z.infer<typeof billPaymentInputSchema>;
export type InstallmentPlanIn = z.infer<typeof installmentPlanInputSchema>;
