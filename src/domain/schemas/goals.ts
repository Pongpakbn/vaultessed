import { z } from "zod";

import { isoDateSchema, isSatangSafe, MAX_MONEY } from "./common";

// Savings goals. Same rules as the table's checks in supabase/migrations/037, with the messages the UI shows.

export const goalNameSchema = z
  .string({ error: "ชื่อเป้าหมายต้องยาว 1–60 ตัวอักษร" })
  .trim()
  .min(1, "ชื่อเป้าหมายต้องยาว 1–60 ตัวอักษร")
  .max(60, "ชื่อเป้าหมายต้องยาว 1–60 ตัวอักษร");

const targetAmountSchema = z
  .number({ error: "เป้าหมายต้องมากกว่า 0 และไม่เกิน 100,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง" })
  .refine(isSatangSafe, "เป้าหมายต้องมากกว่า 0 และไม่เกิน 100,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง")
  .gt(0, "เป้าหมายต้องมากกว่า 0 และไม่เกิน 100,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง")
  .max(MAX_MONEY, "เป้าหมายต้องมากกว่า 0 และไม่เกิน 100,000,000 บาท ทศนิยมไม่เกิน 2 ตำแหน่ง");

const SAVED_MESSAGE = "เงินที่เก็บแล้วต้องไม่ติดลบ และไม่เกิน 100,000,000 บาท";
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

export const goalPatchSchema = goalInputSchema.partial().extend({ isArchived: z.boolean().optional() });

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
