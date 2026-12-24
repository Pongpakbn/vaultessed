import { z } from "zod";

import { CATEGORIES, INCOME_TYPES, MAX_MERCHANT_LENGTH, MAX_NOTE_LENGTH, MAX_TRANSACTION_AMOUNT } from "../../lib/constants";
import { isoDateSchema, isSatangSafe } from "./common";

// Expenses, incomes and statement import. Messages match the ones the forms already show.

export const AMOUNT_TOO_HIGH = "The amount is too high (up to 10,000,000 baht)";
export const AMOUNT_DECIMALS = "Amounts can have up to 2 decimal places";

/** A transaction amount: more than 0, at most 10,000,000, whole satang. */
export const transactionAmountSchema = z
  .number({ error: "amount must be greater than 0" })
  .gt(0, "amount must be greater than 0")
  .max(MAX_TRANSACTION_AMOUNT, AMOUNT_TOO_HIGH)
  .refine(isSatangSafe, AMOUNT_DECIMALS);

export const EXPENSE_STATUSES = ["pending", "confirmed", "cancelled"] as const;
export const EXPENSE_SOURCES = ["web", "discord_text", "discord_receipt", "chat_text", "chat_receipt", "import_csv", "import_scb"] as const;

const nullableText = (max: number, message: string) => z.string().max(max, message).nullable();
const occurredAtSchema = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "The time is not valid").nullable();
const idSchema = z.uuid();

export const transactionAnalysisSchema = z.object({
  category: z.string().nullable(),
  kind: z.enum(["normal", "transfer", "refund"]),
  accountId: z.string().nullable(),
  accountName: z.string().nullable(),
  transferId: z.string().nullable(),
  refundExpenseId: z.string().nullable(),
  refundCategory: z.string().nullable(),
  balanceTreatment: z.enum(["auto", "included", "after"]),
  balanceAnchor: z.string().nullable(),
});

/** The original statement row kept with an imported entry. Loose on purpose: the database guard owns its shape. */
const statementOriginSchema = z.looseObject({ version: z.number(), bank: z.string() });

export const expenseSchema = z.object({
  id: idSchema,
  userId: idSchema,
  amount: z.number(),
  merchantName: z.string().nullable(),
  expenseDate: z.string(),
  category: z.string(),
  paymentMethod: z.string().nullable(),
  source: z.enum(EXPENSE_SOURCES),
  statementOrigin: statementOriginSchema.nullable().optional(),
  status: z.enum(EXPENSE_STATUSES),
  note: z.string().nullable(),
  aiConfidence: z.number().nullable().optional(),
  occurredAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
  analysis: transactionAnalysisSchema.optional(),
});

export const incomeSchema = z.object({
  id: idSchema,
  userId: idSchema,
  amount: z.number(),
  incomeDate: z.string(),
  incomeType: z.string(),
  source: z.string(),
  statementOrigin: statementOriginSchema.nullable().optional(),
  note: z.string().nullable(),
  occurredAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string().optional(),
  analysis: transactionAnalysisSchema.optional(),
});

export const expenseInputSchema = z.object({
  amount: transactionAmountSchema,
  merchantName: nullableText(MAX_MERCHANT_LENGTH, `The payee is too long (up to ${MAX_MERCHANT_LENGTH} characters)`),
  expenseDate: isoDateSchema,
  category: z.string().trim().min(1, "category is required"),
  paymentMethod: z.string().nullable(),
  source: z.enum(EXPENSE_SOURCES),
  status: z.enum(EXPENSE_STATUSES),
  note: nullableText(MAX_NOTE_LENGTH, `The note is too long (up to ${MAX_NOTE_LENGTH} characters)`),
  aiConfidence: z.number().min(0).max(1).nullable().optional(),
  occurredAt: occurredAtSchema.optional(),
  /** Tag the new expense with this account in the same write. */
  accountId: idSchema.nullable().optional(),
  /** Whether the new expense is already in the typed balance. */
  balanceTreatment: transactionAnalysisSchema.shape.balanceTreatment.optional(),
});

/** An update never moves an entry to another account or sets the AI confidence. */
export const expensePatchSchema = expenseInputSchema.omit({ accountId: true, aiConfidence: true, balanceTreatment: true }).partial();

export const incomeInputSchema = z.object({
  amount: transactionAmountSchema,
  incomeDate: isoDateSchema,
  incomeType: z.string().trim().min(1, "incomeType is required"),
  source: z.string().min(1).max(40).optional(),
  note: nullableText(MAX_NOTE_LENGTH, `The note is too long (up to ${MAX_NOTE_LENGTH} characters)`),
  occurredAt: occurredAtSchema.optional(),
  accountId: idSchema.nullable().optional(),
});
export const incomePatchSchema = incomeInputSchema.omit({ accountId: true }).partial();

/** `YYYY-MM-01` (one month), `pending` or `all`. */
export const expenseScopeSchema = z.union([z.literal("all"), z.literal("pending"), z.string().regex(/^\d{4}-\d{2}-01$/, "The month is not valid")]);

// ---------- Statement import ----------

export const BANK_CODES = ["SCB"] as const;

export const statementRowSchema = z.object({
  key: z.string().regex(/^\d+:\d+$/, "The date or entry details are not valid"),
  page: z.number().int().min(1).max(100),
  date: isoDateSchema,
  description: z.string().max(10000).refine((v) => v.trim().length > 0, "The original entry data is incomplete"),
  amount: z.number(),
  direction: z.enum(["income", "expense", "unknown"]),
  balance: z.number().nullable(),
  rawText: z.string().max(20000).refine((v) => v.trim().length > 0, "The original entry data is incomplete"),
  occurredAt: z.string().optional(),
  category: z.string(),
});

export const statementImportSchema = z
  .object({
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/, "The import data is not valid"),
    bank: z.enum(BANK_CODES).default("SCB"),
    /** Tag each newly saved row with this account (rows skipped as already imported keep their tag). */
    accountId: idSchema.nullable().default(null),
    rows: z.array(statementRowSchema).min(1, "The import data is not valid").max(2000, "The import data is not valid"),
  })
  .superRefine((value, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message, path: ["rows"] });
    if (new Set(value.rows.map((r) => r.key)).size !== value.rows.length) return issue("The import contains duplicate entries");
    for (const row of value.rows) {
      if (row.key.split(":")[0] !== String(row.page)) return issue("The original entry data is incomplete");
      if (row.direction === "expense") {
        if (!(CATEGORIES as readonly string[]).includes(row.category)) return issue("Choose an expense category");
      } else if (row.direction === "income") {
        if (!(INCOME_TYPES as readonly string[]).includes(row.category)) return issue("Choose an income type");
      } else return issue("Set the direction (in or out) before saving");
      const amount = transactionAmountSchema.safeParse(row.amount);
      if (!amount.success) return issue(amount.error.issues[0].message);
    }
  });

export const statementImportResultSchema = z.object({
  results: z.array(z.object({ key: z.string(), outcome: z.enum(["saved", "duplicate"]) })),
});

export const statementDuplicatesQuerySchema = z.object({
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  bank: z.enum(BANK_CODES).default("SCB"),
  rows: z.array(z.object({ key: z.string(), date: isoDateSchema, amount: z.number(), direction: z.enum(["income", "expense", "unknown"]), occurredAt: z.string().max(40).optional() })).min(1).max(2000),
});
/** `sameFile`: this very statement row, saved by an earlier import of the file. Otherwise the entry only looks the same.
 * `cash`: recorded as paid in cash. `pending`: still waiting for review. */
export const duplicateCandidateSchema = z.object({ id: z.string(), date: z.string(), amount: z.number(), description: z.string(), source: z.string(), sameFile: z.boolean(), cash: z.boolean(), pending: z.boolean() });
export const statementDuplicatesSchema = z.record(z.string(), z.array(duplicateCandidateSchema));

export type ExpenseCreate = z.infer<typeof expenseInputSchema>;
export type ExpenseChange = z.infer<typeof expensePatchSchema>;
export type IncomeCreate = z.infer<typeof incomeInputSchema>;
export type IncomeChange = z.infer<typeof incomePatchSchema>;
export type StatementImport = z.infer<typeof statementImportSchema>;
